-- The counterpart to top_this_week, counting the giver instead of the author.
create schema if not exists log_stats;
revoke all on schema log_stats from public, anon;
grant usage on schema log_stats to authenticated;

create function log_stats.top_reactors(top_n integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  monday timestamptz := date_trunc('week', now() at time zone 'Europe/London') at time zone 'Europe/London';
  answer jsonb;
begin
  if caller is null then raise exception 'Not signed in'; end if;
  with tally as (
    select r.user_id, count(*) as count, max(r.created_at) as reached
    from public.phrase_reactions r
    join public.phrase_submissions p on p.id = r.submission_id
    where r.created_at >= monday and r.user_id <> p.user_id
    group by r.user_id
  ), ranked as (
    select t.user_id, p.display_name, p.avatar, t.count,
      row_number() over (order by t.count desc, t.reached, t.user_id) as rank
    from tally t join public.public_profiles p on p.id = t.user_id
    where not public.is_blocked(caller,t.user_id)
  )
  select jsonb_build_object(
    'rows', coalesce(jsonb_agg(to_jsonb(r) order by rank)
      filter (where rank <= least(50,greatest(1,coalesce(top_n,25)))), '[]'::jsonb),
    'me', (select jsonb_build_object('rank',rank,'count',count) from ranked where user_id = caller)
  ) into answer from ranked r;
  return answer;
end;
$$;
create function public.top_reactors(top_n integer default 25)
returns jsonb language sql stable security invoker set search_path = ''
as $$ select log_stats.top_reactors(top_n) $$;
revoke all on function log_stats.top_reactors(integer), public.top_reactors(integer) from public,anon,authenticated;
grant execute on function log_stats.top_reactors(integer), public.top_reactors(integer) to authenticated;
notify pgrst,'reload schema';
