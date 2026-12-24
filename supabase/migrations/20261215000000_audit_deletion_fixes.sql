-- =====================================================================
-- Account deletion fixes.
--
-- Non-destructive: no table or column is dropped, no row is deleted by
-- running this file. Safe to run more than once.
--
--   1. M-1  An admin deleting a member also deletes that member's pictures
--           (avatar, profile header, post photos). Until now only
--           delete_own_account did, so pictures of accounts removed for
--           abuse stayed public by address forever.
--   2. M-2  Deleting an account that once reviewed the phrase queue no
--           longer fails: the reviewer link is cleared instead. The
--           reviewer's name is already copied as text on review.
--   3. L-1  planner_goals keeps only the four grants members need
--           (it was granted without a revoke, so TRUNCATE, REFERENCES and
--           TRIGGER were left over from the default privileges).
-- =====================================================================

-- 1. admin_delete_user: same as before, plus the member's storage folder
create or replace function public.admin_delete_user(target uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := public.admin_require();
  who text;
begin
  if target = me then
    raise exception 'Use your own account settings to delete your account';
  end if;
  if public.is_admin(target) then
    raise exception 'Remove their administrator rights first';
  end if;

  select coalesce(p.username, p.discord_username, 'Anonymous') into who
    from public.profiles p where p.id = target;
  -- logged before the delete: afterwards there is no name left to record
  perform public.admin_log('user:delete', target, jsonb_build_object('name', who));

  -- storage has no cascade back to auth.users: the folder named for the
  -- member goes by hand, as in delete_own_account
  delete from storage.objects
   where bucket_id = 'avatars'
     and (storage.foldername(name))[1] = target::text;

  delete from auth.users u where u.id = target; -- everything else cascades
end;
$$;
revoke all on function public.admin_delete_user(uuid) from public, anon, authenticated;
grant execute on function public.admin_delete_user(uuid) to authenticated;

-- 2. phrase_db_queue.reviewed_by: set null on delete instead of blocking it
do $$
declare
  c text;
begin
  for c in
    select con.conname
      from pg_constraint con
      join pg_attribute a on a.attrelid = con.conrelid and a.attnum = any (con.conkey)
     where con.conrelid = 'public.phrase_db_queue'::regclass
       and con.contype = 'f'
       and a.attname = 'reviewed_by'
  loop
    execute format('alter table public.phrase_db_queue drop constraint %I', c);
  end loop;
end;
$$;
alter table public.phrase_db_queue
  add constraint phrase_db_queue_reviewed_by_fkey
  foreign key (reviewed_by) references auth.users (id) on delete set null;

-- 3. planner_goals: exactly the grants members need
revoke all on public.planner_goals from public, anon, authenticated;
grant select, insert, update, delete on public.planner_goals to authenticated;
