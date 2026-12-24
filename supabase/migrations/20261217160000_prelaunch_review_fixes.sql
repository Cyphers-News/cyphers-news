-- =====================================================================
-- Fixes from the review before the site opened (16 Dec 2026)
--
--   1. What members may write, update or delete in the public avatars bucket
--      is narrowed to one thing: the calculator's profile picture at the top
--      of their folder (<uid>/avatar-<time>.<ext>). Everything else goes
--      through the server, with its checks. The bucket lock (20261217090000)
--      then closes that as well.
--
--   2. (Medium) A reported member could wipe the evidence by deleting their
--      account (stories and their reports, held pictures, reported posts
--      and projects all cascade, and the nightly job then deletes the
--      files), or by withdrawing a reported Discover project. Now:
--        * just before an account is deleted, anything of theirs with a
--          report still waiting is copied into moderation_evidence (no
--          reporter ids), and its files are kept out of the nightly picture
--          clean-up for 90 days;
--        * withdrawing a project that has an open report hides it
--          (status 'removed') instead of deleting it.
--      The copy can never stop an account being deleted.
--
--   3. (Low) Message reactions ignored blocks and "Clear chat": they now
--      follow the same rule as the messages (chat_can_read_message).
--
--   4. (Low) Livestream invites could be sent without end (invite, uninvite,
--      invite again; the cap counted rows that uninvite deletes). Now every
--      invite is logged: 20 an hour per host, and 3 a day to the same guest.
--
--   5. (Low) Banned or suspended members' Discover projects and streams
--      stayed listed. project_list and stream_schedule now leave them out.
--
-- Privacy: moderation_evidence keeps a deleted member's reported content
-- for up to 90 days; the Privacy page says so.
--
-- Non-destructive: no row is deleted; three storage policies narrowed, two
-- reaction policies remade, two tables, two triggers and five functions
-- added or remade (bodies otherwise as live). Safe to run more than once.
-- Undo: see the end of this file.
-- =====================================================================


-- ---- 1. Storage: members write only the old calculator's avatar ----------
-- Each policy is only remade if it is there now, so running this after the
-- bucket lock does not bring back the insert or update policy.
do $pol$
begin
  if exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'avatars_insert_own_folder') then
    drop policy "avatars_insert_own_folder" on storage.objects;
    create policy "avatars_insert_own_folder"
      on storage.objects for insert
      to authenticated
      with check (
        bucket_id = 'avatars'
        and (storage.foldername(name))[1] = (select auth.uid())::text
        and array_length(storage.foldername(name), 1) = 1
        and storage.filename(name) like 'avatar-%'
        and public.avatars_room_for(name)
      );
  end if;

  if exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'avatars_update_own_folder') then
    drop policy "avatars_update_own_folder" on storage.objects;
    create policy "avatars_update_own_folder"
      on storage.objects for update
      to authenticated
      using (
        bucket_id = 'avatars'
        and (storage.foldername(name))[1] = (select auth.uid())::text
        and array_length(storage.foldername(name), 1) = 1
        and storage.filename(name) like 'avatar-%'
      )
      with check (
        bucket_id = 'avatars'
        and (storage.foldername(name))[1] = (select auth.uid())::text
        and array_length(storage.foldername(name), 1) = 1
        and storage.filename(name) like 'avatar-%'
      );
  end if;

  -- reported post photos, headers and covers can no longer be deleted by
  -- their owner before a moderator looks (the server still deletes them)
  if exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'avatars_delete_own_folder') then
    drop policy "avatars_delete_own_folder" on storage.objects;
    create policy "avatars_delete_own_folder"
      on storage.objects for delete
      to authenticated
      using (
        bucket_id = 'avatars'
        and (storage.foldername(name))[1] = (select auth.uid())::text
        and array_length(storage.foldername(name), 1) = 1
        and storage.filename(name) like 'avatar-%'
      );
  end if;
end
$pol$;


-- ---- 2. Evidence survives the reported member deleting their account -----
create table if not exists public.moderation_evidence (
  id          uuid primary key default gen_random_uuid(),
  member_id   uuid,              -- the deleted account's id (the account is gone, so no link)
  member_name text,              -- their name at the time
  kind        text not null check (kind in ('story', 'picture', 'project', 'post')),
  item        jsonb not null,    -- the reported thing as it was
  reports     jsonb not null default '[]'::jsonb,   -- reason, detail and time of each open report
  photo_paths text[] not null default '{}',         -- 'bucket:path' kept out of the nightly clean-up
  kept_until  timestamptz not null default now() + interval '90 days',
  created_at  timestamptz not null default now()
);
comment on table public.moderation_evidence is
  'Reported content of members who deleted their account while a report waited (pre-launch review, 16 Dec 2026). Admins only, through the dashboard; files listed in photo_paths are kept until kept_until.';
create index if not exists moderation_evidence_kept on public.moderation_evidence (kept_until);
alter table public.moderation_evidence enable row level security;
revoke all on public.moderation_evidence from public, anon, authenticated;

-- 'avatars:<path>' for a public address in the avatars bucket, else null
create or replace function public.evidence_public_path(url text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when url ~ '/storage/v1/object/public/avatars/[0-9a-f-]{36}/'
      then 'avatars:' || regexp_replace(split_part(url, '/storage/v1/object/public/avatars/', 2), '[?#].*$', '')
  end;
$$;
revoke all on function public.evidence_public_path(text) from public, anon, authenticated;

create or replace function public.moderation_keep_evidence()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  nm text;
begin
  begin
    select coalesce(p.username, p.discord_username) into nm from public.profiles p where p.id = old.id;
  exception when others then
    nm := null;
  end;

  -- stories with a report still waiting (a story's held copy sits at the
  -- same path in picture-review)
  begin
    insert into public.moderation_evidence (member_id, member_name, kind, item, reports, photo_paths)
    select old.id, nm, 'story', to_jsonb(s), r.list,
           case when s.photo_path is not null
                then array['avatars:' || s.photo_path, 'picture-review:' || s.photo_path]
                else '{}'::text[] end
      from public.stories s
      cross join lateral (
        select jsonb_agg(jsonb_build_object('reason', sr.reason, 'detail', sr.detail, 'at', sr.created_at)
                         order by sr.created_at) as list
          from public.story_reports sr
         where sr.story_id = s.id and sr.status = 'pending') r
     where s.user_id = old.id and r.list is not null;
  exception when others then
    raise warning 'moderation_keep_evidence (stories): %', sqlerrm;
  end;

  -- pictures held for review or reported, still waiting
  begin
    insert into public.moderation_evidence (member_id, member_name, kind, item, reports, photo_paths)
    select old.id, nm, 'picture', to_jsonb(pr) - 'reporter_id' - 'decided_by',
           case when pr.reason is null then '[]'::jsonb
                else jsonb_build_array(jsonb_build_object('reason', pr.reason, 'detail', pr.detail, 'at', pr.created_at)) end,
           array_remove(array[
             case when pr.review_path is not null then 'picture-review:' || pr.review_path end,
             public.evidence_public_path(pr.picture_url)
           ], null)
      from public.picture_reviews pr
     where pr.user_id = old.id and pr.status = 'pending';
  exception when others then
    raise warning 'moderation_keep_evidence (pictures): %', sqlerrm;
  end;

  -- posts with a report still waiting (the words are already kept in
  -- content_reports.snapshot; this keeps the photo)
  begin
    insert into public.moderation_evidence (member_id, member_name, kind, item, reports, photo_paths)
    select old.id, nm, 'post', to_jsonb(po), r.list,
           array_remove(array[public.evidence_public_path(po.photo_url)], null)
      from public.posts po
      cross join lateral (
        select jsonb_agg(jsonb_build_object('reason', cr.reason, 'detail', cr.detail, 'at', cr.created_at)
                         order by cr.created_at) as list
          from public.content_reports cr
         where cr.kind = 'post' and cr.target_id = po.id and cr.status = 'pending') r
     where po.user_id = old.id and r.list is not null;
  exception when others then
    raise warning 'moderation_keep_evidence (posts): %', sqlerrm;
  end;

  -- Discover projects with a report still open
  begin
    insert into public.moderation_evidence (member_id, member_name, kind, item, reports, photo_paths)
    select old.id, nm, 'project', to_jsonb(p) - 'decided_by', r.list,
           array_remove(array[public.evidence_public_path(p.cover_url)], null)
      from public.projects p
      cross join lateral (
        select jsonb_agg(jsonb_build_object('reason', pj.reason, 'detail', pj.detail, 'at', pj.created_at)
                         order by pj.created_at) as list
          from public.project_reports pj
         where pj.project_id = p.id and pj.resolved_at is null) r
     where p.submitter_id = old.id and r.list is not null;
  exception when others then
    raise warning 'moderation_keep_evidence (projects): %', sqlerrm;
  end;

  return old;   -- the account is deleted whatever happened above
end;
$$;
revoke all on function public.moderation_keep_evidence() from public, anon, authenticated;

-- Created only if missing (as reports_keep_names in 20261217020000): the
-- SQL editor may create a trigger on auth.users but not drop one.
do $t$
begin
  if not exists (
    select 1 from pg_trigger
     where tgrelid = 'auth.users'::regclass and tgname = 'moderation_keep_evidence' and not tgisinternal
  ) then
    create trigger moderation_keep_evidence
      before delete on auth.users
      for each row execute function public.moderation_keep_evidence();
  end if;
end
$t$;

-- The nightly picture clean-up leaves kept evidence alone. Body as in
-- 20261217060000 plus the one "not exists" on moderation_evidence.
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
     and not exists (
       select 1 from public.moderation_evidence e
        where e.kept_until > now()
          and (o.bucket_id || ':' || o.name) = any (e.photo_paths)
     )
     and exists (select 1 from auth.users)   -- never everything: with no accounts readable, nothing is a leftover
   order by o.bucket_id, o.name
   limit greatest(1, least(coalesce(lim, 500), 1000));
$$;
revoke all on function public.pictures_orphan_list(integer) from public, anon, authenticated;
grant execute on function public.pictures_orphan_list(integer) to service_role;

-- Withdrawing a project with an open report hides it instead of deleting it.
create or replace function public.project_withdraw(project uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if (select auth.uid()) is null then raise exception 'Log in first'; end if;
  if exists (
    select 1 from public.project_reports r
      join public.projects p on p.id = r.project_id
     where r.project_id = project and p.submitter_id = (select auth.uid()) and r.resolved_at is null
  ) then
    update public.projects p
       set status = 'removed', reason = coalesce(p.reason, 'Withdrawn by you.')
     where p.id = project and p.submitter_id = (select auth.uid());
    return;
  end if;
  delete from public.projects p where p.id = project and p.submitter_id = (select auth.uid());
  if not found then raise exception 'That is not a project you shared'; end if;
end;
$$;
revoke all on function public.project_withdraw(uuid) from public, anon, authenticated;
grant execute on function public.project_withdraw(uuid) to authenticated;


-- ---- 3. Message reactions follow the messages' read rule -----------------
drop policy if exists "message_reactions_select_mine" on public.message_reactions;
create policy "message_reactions_select_mine"
  on public.message_reactions for select
  to authenticated
  using ( public.chat_can_read_message(message_reactions.message_id) );

drop policy if exists "message_reactions_insert_own" on public.message_reactions;
create policy "message_reactions_insert_own"
  on public.message_reactions for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and public.chat_can_read_message(message_reactions.message_id)
  );


-- ---- 4. Livestream invites: a log that uninvite does not empty -----------
create table if not exists public.stream_invite_log (
  host_id  uuid not null references auth.users (id) on delete cascade,
  guest_id uuid not null,
  at       timestamptz not null default now()
);
create index if not exists stream_invite_log_recent on public.stream_invite_log (host_id, at desc);
alter table public.stream_invite_log enable row level security;
revoke all on public.stream_invite_log from public, anon, authenticated;

create or replace function public.stream_invites_cap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  host uuid;
begin
  select s.host_id into host from public.streams s where s.id = new.stream_id;
  if host is null then return new; end if;
  delete from public.stream_invite_log l where l.host_id = host and l.at < now() - interval '1 day';
  if (select count(*) from public.stream_invite_log l
       where l.host_id = host and l.at > now() - interval '1 hour') >= 20 then
    raise exception 'That is a lot of invites for one hour. Try again later';
  end if;
  if (select count(*) from public.stream_invite_log l
       where l.host_id = host and l.guest_id = new.guest_id) >= 3 then
    raise exception 'You have invited that member a few times today. Try again tomorrow';
  end if;
  insert into public.stream_invite_log (host_id, guest_id) values (host, new.guest_id);
  return new;
end;
$$;
revoke all on function public.stream_invites_cap() from public, anon, authenticated;

drop trigger if exists stream_invites_cap on public.stream_invites;
create trigger stream_invites_cap
  before insert on public.stream_invites
  for each row execute function public.stream_invites_cap();


-- ---- 5. Banned or suspended members' projects and streams are not listed --
-- Bodies as in 20261215030000 and 20261216000000 plus one standing line each.
create or replace function public.project_list(cat text default null, lim integer default 60, older_than timestamptz default null)
returns table (
  id uuid, title text, url text, description text, category text, cover_url text,
  submitter_id uuid, submitter_name text, submitter_avatar text,
  developer_id uuid, developer_name text, developer_avatar text, developer_url text,
  credit_pending boolean, shown_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.title, p.url, p.description, p.category, p.cover_url,
         p.submitter_id, sc.display_name, sc.avatar,
         case when p.developer_confirmed then p.developer_member_id end,
         case when p.developer_confirmed and p.developer_member_id is not null then dc.display_name else p.developer_name end,
         case when p.developer_confirmed then dc.avatar end,
         p.developer_url,
         (p.developer_member_id is not null and not p.developer_confirmed),
         p.decided_at
    from public.projects p
    left join public.member_cards sc on sc.id = p.submitter_id
    left join public.member_cards dc on dc.id = p.developer_member_id
   where p.status = 'approved'
     and (cat is null or p.category = cat)
     and (older_than is null or p.decided_at < older_than)
     and public.member_content_visible(p.submitter_id)
     and public.member_in_good_standing(p.submitter_id)
   order by p.decided_at desc
   limit least(greatest(coalesce(lim, 60), 1), 100);
$$;
revoke all on function public.project_list(text, integer, timestamptz) from public, anon, authenticated;
grant execute on function public.project_list(text, integer, timestamptz) to anon, authenticated;

create or replace function public.stream_schedule()
returns table (
  id uuid, title text, pitch text, host_id uuid, host_name text, host_avatar text,
  starts_at timestamptz, ends_at timestamptz, status text, youtube_id text, guests jsonb)
language sql
stable
security definer
set search_path = public
as $$
  select s.id, s.title, s.pitch, s.host_id, hc.display_name, hc.avatar, l.starts_at, l.ends_at, s.status,
         case when s.status = 'live' then s.youtube_id end,
         coalesce((select jsonb_agg(jsonb_build_object('id', gc.id, 'name', gc.display_name, 'avatar', gc.avatar)
                                    order by i.answered_at)
                     from public.stream_invites i
                     join public.member_cards gc on gc.id = i.guest_id
                    where i.stream_id = s.id and i.status = 'accepted'), '[]'::jsonb)
    from public.streams s
    join public.stream_slots l on l.id = s.slot_id
    left join public.member_cards hc on hc.id = s.host_id
   where (select auth.uid()) is not null
     and (s.status = 'live' or (s.status = 'approved' and l.ends_at > now()))
     and public.member_content_visible(s.host_id)
     and public.member_in_good_standing(s.host_id)
   order by (s.status = 'live') desc, l.starts_at
   limit 30;
$$;
revoke all on function public.stream_schedule() from public, anon, authenticated;
grant execute on function public.stream_schedule() to authenticated;

notify pgrst, 'reload schema';


-- ---- Undo ------------------------------------------------------------------
-- 1. Storage: leave section 1 as it is. It only narrows what members may write.
-- 2. drop trigger if exists moderation_keep_evidence on auth.users;   -- may need the dashboard (Database > Triggers)
--    drop function if exists public.moderation_keep_evidence();
--    run pictures_orphan_list and project_withdraw from 20261217060000 and
--    20261215030000 again, then (destructive, back it up first):
--    drop table if exists public.moderation_evidence; drop function if exists public.evidence_public_path(text);
-- 3. run section 4 of the calculator's 20260820200000_fix_conversation_members_recursion.sql again.
-- 4. drop trigger if exists stream_invites_cap on public.stream_invites;
--    drop function if exists public.stream_invites_cap(); drop table if exists public.stream_invite_log;
-- 5. run project_list (20261215030000) and stream_schedule (20261216000000) again.
