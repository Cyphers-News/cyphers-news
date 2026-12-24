-- Top this week, for Legion.
--
-- The members whose published phrases got the most reactions since Monday
-- 00:00 UK time (Europe/London, so it follows the clocks through BST),
-- counted live from phrase_reactions when asked. No new table and nothing
-- stored, so there is nothing to reset: on Monday the count simply starts
-- from the new week.
--
-- What counts:
--   * every reaction kind, the eight of 20261213000000_more_reactions.sql and
--     any added later;
--   * only reactions from other members: one on your own phrase does not;
--   * only phrases still published: a withdrawn phrase takes its reactions
--     with it (phrase_reactions cascades on delete).
--
-- What it shows: the top few (5 unless asked for up to 50), each with their
-- public display name and avatar from public_profiles (already public), the
-- number of members on the board, the week's start, and the caller's own
-- place and count (null when they have none this week), so the strip can
-- pin "You" at the end. Members only: it refuses a caller who is not
-- signed in, and only the authenticated role may run it.
--
-- One index is added, on phrase_reactions.created_at, so the week's
-- reactions are found without reading the whole table.
--
-- Safe to run twice: create index if not exists and create or replace.

begin;

create index if not exists phrase_reactions_created_idx
  on public.phrase_reactions (created_at);

create or replace function public.top_this_week(top_n integer default 5)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  take_n integer := least(greatest(coalesce(top_n, 5), 1), 50);
  -- Monday 00:00 in London, as an instant
  week_start timestamptz := date_trunc('week', now() at time zone 'Europe/London') at time zone 'Europe/London';
  caller uuid := auth.uid();
  answer jsonb;
begin
  if caller is null then raise exception 'Not signed in'; end if;

  with tally as (
    select s.user_id,
           count(*)::integer as reactions,
           max(r.created_at) as last_reaction
    from public.phrase_reactions r
    join public.phrase_submissions s on s.id = r.submission_id
    where r.created_at >= week_start
      and r.user_id <> s.user_id
    group by s.user_id
  ), ranked as (
    -- a tie goes to whoever got there first
    select t.user_id, pp.display_name, pp.avatar, t.reactions,
           row_number() over (order by t.reactions desc, t.last_reaction asc, t.user_id asc)::integer as rank
    from tally t
    join public.public_profiles pp on pp.id = t.user_id
  )
  select jsonb_build_object(
    'week_start', week_start,
    'members', (select count(*)::integer from ranked),
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', x.user_id,
        'display_name', x.display_name,
        'avatar', x.avatar,
        'reactions', x.reactions,
        'rank', x.rank
      ) order by x.rank)
      from ranked x
      where x.rank <= take_n
    ), '[]'::jsonb),
    'me', (
      select jsonb_build_object('rank', x.rank, 'reactions', x.reactions)
      from ranked x
      where x.user_id = caller
    )
  ) into answer;
  return answer;
end;
$$;

comment on function public.top_this_week(integer) is
  'Legion''s Top this week: members ranked by reactions from others on their published phrases since Monday 00:00 Europe/London, with the caller''s own place. Counted live; nothing stored.';

-- functions are executable by public by default: members only
revoke all on function public.top_this_week(integer) from public, anon, authenticated;
grant execute on function public.top_this_week(integer) to authenticated;

commit;

-- the API sees the new function at once
notify pgrst, 'reload schema';
