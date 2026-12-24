-- Each viewer can leave one private heart. The receipt and heart expire together.
alter table story_activity.opens add column heart boolean not null default false;

create function story_activity.heart(target uuid, desired boolean) returns boolean
language plpgsql security definer set search_path='' as $$
declare viewer uuid := auth.uid();
begin
  if viewer is null or not exists (
    select 1 from public.stories s where s.id=target and s.user_id<>viewer
      and s.expires_at>now() and not s.withdrawn and not public.story_held(s.id)
      and public.account_active(viewer) and public.story_can_see(s.user_id,s.audience)
      and not public.is_blocked(viewer,s.user_id)
  ) then return null; end if;

  if desired is null then
    return exists(select 1 from story_activity.opens o
      where o.story_id=target and o.viewer_id=viewer and o.heart);
  end if;
  if desired then
    insert into story_activity.opens as o(story_id,viewer_id,heart)
      values(target,viewer,true)
      on conflict(story_id,viewer_id) do update set heart=true where not o.heart;
  else
    update story_activity.opens set heart=false where story_id=target and viewer_id=viewer and heart;
  end if;
  return desired;
end $$;

create function public.story_heart(target uuid, desired boolean) returns boolean
language sql security invoker set search_path=''
as $$ select story_activity.heart(target,desired) $$;
revoke all on function story_activity.heart(uuid,boolean),public.story_heart(uuid,boolean) from public,anon,authenticated;
grant execute on function story_activity.heart(uuid,boolean),public.story_heart(uuid,boolean) to authenticated;

create or replace function story_activity.viewers(target uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'name',m.display_name,'avatar',m.avatar,'heart',o.heart)
      order by o.heart desc,m.display_name,m.id),'[]'::jsonb)
  from story_activity.opens o join public.stories s on s.id=o.story_id
    join public.member_cards m on m.id=o.viewer_id
  where s.id=target and s.user_id=auth.uid() and public.account_active(auth.uid())
    and s.expires_at>now() and not s.withdrawn and not public.story_held(s.id)
    and public.account_active(o.viewer_id) and not public.is_blocked(auth.uid(),o.viewer_id);
$$;
notify pgrst,'reload schema';
