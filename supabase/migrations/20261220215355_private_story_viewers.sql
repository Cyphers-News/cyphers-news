-- One receipt per member per story. Only the author can retrieve the list.
create schema story_activity;
revoke all on schema story_activity from public, anon;
grant usage on schema story_activity to authenticated;
create table story_activity.opens (
  story_id uuid references public.stories(id) on delete cascade,
  viewer_id uuid references auth.users(id) on delete cascade,
  primary key (story_id, viewer_id)
);
create index story_opens_viewer on story_activity.opens(viewer_id);
alter table story_activity.opens enable row level security;
revoke all on story_activity.opens from public, anon, authenticated;

create function story_activity.open_story(target uuid) returns void
language sql security definer set search_path = '' as $$
  insert into story_activity.opens(story_id,viewer_id)
  select s.id, auth.uid() from public.stories s
   where s.id = target and s.expires_at > now() and not s.withdrawn
     and auth.uid() is not null and public.account_active(auth.uid())
     and s.user_id <> auth.uid() and not public.story_held(s.id)
     and public.story_can_see(s.user_id,s.audience)
  on conflict do nothing;
$$;
create function story_activity.viewers(target uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'name',m.display_name,'avatar',m.avatar)
      order by m.display_name,m.id),'[]'::jsonb)
  from story_activity.opens o join public.stories s on s.id=o.story_id
    join public.member_cards m on m.id=o.viewer_id
  where s.id=target and s.user_id=auth.uid() and public.account_active(auth.uid())
    and s.expires_at>now() and not s.withdrawn and not public.story_held(s.id)
    and public.account_active(o.viewer_id) and not public.is_blocked(auth.uid(),o.viewer_id);
$$;
create function story_activity.live_until(author uuid) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select max(s.expires_at) from public.stories s
   where s.user_id=coalesce(author,auth.uid()) and s.expires_at>now()
     and auth.uid() is not null and public.account_active(auth.uid())
     and not s.withdrawn and not public.story_held(s.id)
     and public.story_can_see(s.user_id,s.audience);
$$;
create function public.story_open(target uuid) returns void language sql security invoker set search_path=''
as $$ select story_activity.open_story(target) $$;
create function public.story_viewers(target uuid) returns jsonb language sql stable security invoker set search_path=''
as $$ select story_activity.viewers(target) $$;
create function public.story_live_until(author uuid) returns timestamptz language sql stable security invoker set search_path=''
as $$ select story_activity.live_until(author) $$;
revoke all on all functions in schema story_activity from public, anon, authenticated;
grant execute on all functions in schema story_activity to authenticated;
revoke all on function public.story_open(uuid),public.story_viewers(uuid),public.story_live_until(uuid) from public,anon,authenticated;
grant execute on function public.story_open(uuid),public.story_viewers(uuid),public.story_live_until(uuid) to authenticated;

-- Reported stories may outlive the usual cleanup. Receipts never need to.
grant usage on schema story_activity to service_role;
create function story_activity.purge() returns void language sql security definer set search_path='' as $$
  delete from story_activity.opens o using public.stories s
  where s.id=o.story_id and (s.expires_at<=now() or s.withdrawn);
$$;
create function public.story_views_purge() returns void language sql security invoker set search_path=''
as $$ select story_activity.purge() $$;
revoke all on function public.story_views_purge(),story_activity.purge() from public,anon,authenticated;
grant execute on function public.story_views_purge(),story_activity.purge() to service_role;
notify pgrst,'reload schema';
