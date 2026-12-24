-- =====================================================================
-- Deleting accounts works again, needs a fresh sign-in, and pictures go
-- through the Storage API.
--
-- Why: Supabase now has a statement trigger on storage.objects
-- (storage.protect_objects_delete) that refuses every "delete from
-- storage.objects" made outside its Storage API, even one that matches no
-- rows. Both delete functions did exactly that to clear the member's
-- pictures, so they failed for every account:
--   * delete_own_account (Settings, both calculators' Close your account)
--   * admin_delete_user (the admin page; broken since 20261215000000)
-- Found 17 Dec by the test run of this file's first version. Turning the
-- guard off (storage.allow_delete_query) was ruled out: it is Supabase's
-- own safety check, and the files themselves would stay stranded in
-- storage with no row pointing at them.
--
-- After this file:
--   1. delete_own_account deletes the caller's account only from a session
--      that began in the last 10 minutes (a sign-in with a password, an
--      emailed link, Discord or Google; a token refresh keeps the session,
--      so it never counts). Otherwise it stops, nothing deleted:
--        "To keep anyone else from closing your account, log in again
--         first, then delete it within 10 minutes."
--      The site's Settings > Delete account asks for the password or sends
--      a sign-in link first (components/account/DeleteAccount.tsx). Both
--      calculators call the same function from their own box, unchanged:
--      their members see the message above until they log in again.
--   2. admin_delete_user is the 15 Dec version without the storage delete.
--   3. Neither touches storage.objects. The pictures of an account that no
--      longer exists are removed by the nightly clean-up through the Storage
--      API (/api/cron/pictures, service key), which asks
--      pictures_orphan_list(): files in the avatars and picture-review
--      buckets whose first folder is the id of an account that is gone
--      (every upload path is <account id>/..., lib/uploads/sanitize.ts).
--      Server only: members and visitors cannot call it.
--
-- So a deleted member's pictures stay at their address until the next
-- nightly run (within a day). The first run also clears pictures left by
-- accounts an admin deleted before 15 Dec, which never had them removed.
--
-- Safety: the first block stops the whole file, before anything changes,
-- unless both live functions are the versions this replaces (or this
-- file's own, so running it twice is harmless).
-- Undo: run the create statements for delete_own_account in the calculator's
--   20260803020000_delete_own_account.sql
-- and for admin_delete_user in
--   supabase/migrations/20261215000000_audit_deletion_fixes.sql
--   drop function if exists public.pictures_orphan_list(integer);
-- =====================================================================

do $guard$
declare
  own text;
  adm text;
begin
  select md5(p.prosrc) into own
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'delete_own_account' and p.pronargs = 0;
  select md5(p.prosrc) into adm
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'admin_delete_user' and p.pronargs = 1;
  if own is null or own not in ('bc1e4c8b6a5592df3dd1fcab0b846758', 'd549696d54e0e010dcfad73265d6bf46') then
    raise exception 'delete_own_account is not the expected version (md5 %): stopping, nothing changed', own;
  end if;
  if adm is null or adm not in ('8e571707ede004049a37eee19567c6fb', 'dd97b50b36db0fe94dd815251984103b') then
    raise exception 'admin_delete_user is not the expected version (md5 %): stopping, nothing changed', adm;
  end if;
end;
$guard$;

-- 1. Deleting your own account: a fresh sign-in first, then the account row
create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  sid uuid;
begin
  if uid is null then
    raise exception 'Not signed in';
  end if;

  -- the session this call comes from began in the last 10 minutes
  -- (a token refresh keeps the session, so it never counts)
  begin
    sid := nullif((select auth.jwt()) ->> 'session_id', '')::uuid;
  exception when invalid_text_representation then
    sid := null;
  end;
  if sid is null or not exists (
    select 1
      from auth.sessions s
     where s.id = sid
       and s.user_id = uid
       and s.created_at > now() - interval '10 minutes'
  ) then
    raise exception 'To keep anyone else from closing your account, log in again first, then delete it within 10 minutes.'
      using errcode = '42501', hint = 'reauth';
  end if;

  -- every application table cascades from this row; the member's pictures
  -- are removed by the nightly clean-up (pictures_orphan_list), because
  -- Supabase refuses direct deletes from storage.objects
  delete from auth.users where id = uid;
end;
$$;

comment on function public.delete_own_account() is
  'Permanently deletes the calling user and all of their data, only from a session that began in the last 10 minutes. Takes no arguments: the id comes from the JWT, so it can only ever delete the caller. Pictures go in the nightly clean-up.';

revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;

-- 2. An admin deleting a member: as 20261215000000, without the storage delete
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

  -- everything else cascades; the member's pictures go in the nightly
  -- clean-up (pictures_orphan_list)
  delete from auth.users u where u.id = target;
end;
$$;
revoke all on function public.admin_delete_user(uuid) from public, anon, authenticated;
grant execute on function public.admin_delete_user(uuid) to authenticated;

-- 3. The files of accounts that no longer exist, for the nightly clean-up
create or replace function public.pictures_orphan_list(lim integer default 500)
returns table (bucket text, path text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.bucket_id::text, o.name::text
    from storage.objects o
    cross join lateral (select (storage.foldername(o.name))[1] as folder) f
   where o.bucket_id in ('avatars', 'picture-review')
     and f.folder ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     and not exists (
       select 1 from auth.users u
        where u.id = case when f.folder ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then f.folder::uuid end
     )
     and exists (select 1 from auth.users)   -- never everything: with no accounts readable, nothing is a leftover
   order by o.bucket_id, o.name
   limit greatest(1, least(coalesce(lim, 500), 1000));
$$;

comment on function public.pictures_orphan_list(integer) is
  'Files in the avatars and picture-review buckets whose first folder is the id of an account that no longer exists. For /api/cron/pictures, which removes them through the Storage API. Service key only.';

revoke all on function public.pictures_orphan_list(integer) from public, anon, authenticated;
grant execute on function public.pictures_orphan_list(integer) to service_role;
