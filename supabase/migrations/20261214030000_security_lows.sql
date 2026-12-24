-- =====================================================================
-- Low and Info fixes from the 14 December 2026 audit
--
-- The database half of the Low and Info findings, after
-- 20261214020000_security_fixes.sql:
--
--   1. Reports carry only the reported member's own words (DB-L1)
--   2. Member pictures come only from this project's storage, Discord or
--      Google, and profile links are web links (WEB-L1 / DB-L4a)
--   3. Posts and headline notes respect blocks; posts respect a private
--      profile (WEB-L2)
--   4. The avatars bucket can no longer be listed by anyone (DB-L2)
--   5. Reactions, likes and headline notes: the server's time, and no
--      writes from banned or suspended members (DB-L3, DB-L4d)
--   6. member_profile_extras explicitly closed to anon (DB-L4b)
--   7. The admin audit records the address the platform saw (DB-L4c)
--   8. "Clear chat" hides the cleared messages again (DB-I2)
--
-- Nothing here deletes data. Existing pictures, links, posts and notes are
-- left as they are: the new rules apply when a value is written or changed.
-- Tables that may not exist yet are only touched when they do. Safe to run
-- more than once.
--
-- Run once in the SQL editor of the shared Supabase project.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Reports carry only the reported member's own words (DB-L1)
--
-- member_report copied the body of any message the reporter could see
-- into the report, even one written by somebody else, so a report could
-- put a third person's words in the reported member's mouth. The quoted
-- message must now be one the reported member wrote.
-- ---------------------------------------------------------------------

create or replace function public.member_report(
  target uuid, reason text, detail text default null,
  message uuid default null, action text default 'review',
  forum_topic uuid default null, forum_message uuid default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me   uuid := auth.uid();
  msg  public.messages;
  fmsg public.forum_messages;
begin
  if me is null or target = me then raise exception 'Cannot report yourself'; end if;
  if exists (select 1 from public.reports r
              where r.reporter_id = me and r.reported_id = target
                and r.created_at > now() - interval '1 hour') then
    raise exception 'You have already reported this member recently';
  end if;

  if message is not null then
    select m.* into msg from public.messages m
     where m.id = message
       and exists (select 1 from public.conversation_members cm
                    where cm.conversation_id = m.conversation_id and cm.user_id = me);
    if not found then raise exception 'That message is not one you can see'; end if;
    if msg.sender_id is distinct from target then
      raise exception 'That message was not written by this member';
    end if;
  end if;

  if forum_message is not null then
    select fm.* into fmsg from public.forum_messages fm where fm.id = forum_message;
    if not found then raise exception 'That message no longer exists'; end if;
    if fmsg.user_id is distinct from target then
      raise exception 'That message was not written by this member';
    end if;
  elsif forum_topic is not null and not exists (select 1 from public.forum_topics ft where ft.id = forum_topic) then
    raise exception 'That topic no longer exists';
  end if;

  insert into public.reports (reporter_id, reported_id, reason, detail,
                              message_id, conversation_id, message_body, action_requested,
                              forum_topic_id, forum_message_id, forum_body)
  values (me, target, reason, detail, msg.id, msg.conversation_id, msg.body,
          coalesce(nullif(action, ''), 'review'),
          forum_topic, fmsg.id, fmsg.body);
end;
$$;

revoke all on function public.member_report(uuid, text, text, uuid, text, uuid, uuid) from public, anon;
grant execute on function public.member_report(uuid, text, text, uuid, text, uuid, uuid) to authenticated;


-- ---------------------------------------------------------------------
-- 2. Member pictures and links (WEB-L1 / DB-L4a)
--
-- avatar_url, banner_url and posts.photo_url took any https address, so a
-- member could point their picture at a server of their own and collect the
-- address of everyone who looked at it. Pictures a member sets must now be
-- files in their own folder of this project's avatars bucket, or come from
-- Discord or Google (the sign-in pictures). Profile links stay links to
-- anywhere, but only web links.
--
-- A trigger rather than a constraint: it looks only at a value that is
-- being changed, by a member, so an older picture never stops someone
-- saving the rest of their profile, and sign-up (run by the auth service,
-- not a member) is never refused. If the project moves to a custom domain,
-- add it to member_picture_ok.
-- ---------------------------------------------------------------------

create or replace function public.member_picture_ok(url text, owner uuid)
returns boolean
language sql
immutable
set search_path = public
as $$
  select url is null
      or btrim(url) = ''
      or (owner is not null and starts_with(url,
            'https://YOUR-PROJECT-REF.supabase.co/storage/v1/object/public/avatars/' || owner::text || '/'))
      or url ~ '^https://(cdn\.discordapp\.com|media\.discordapp\.net|lh[0-9]\.googleusercontent\.com)/';
$$;

revoke all on function public.member_picture_ok(text, uuid) from public, anon, authenticated;

create or replace function public.profiles_picture_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  l jsonb;
begin
  -- members only: the auth service and the SQL editor are not checked
  if coalesce(auth.role(), '') <> 'authenticated' then return new; end if;

  if new.avatar_url is distinct from (case when tg_op = 'UPDATE' then old.avatar_url end)
     and not public.member_picture_ok(new.avatar_url, new.id) then
    raise exception 'Upload the picture here instead of linking to it';
  end if;
  if new.banner_url is distinct from (case when tg_op = 'UPDATE' then old.banner_url end)
     and not public.member_picture_ok(new.banner_url, new.id) then
    raise exception 'Upload the banner here instead of linking to it';
  end if;
  if new.links is distinct from (case when tg_op = 'UPDATE' then old.links end)
     and new.links is not null and jsonb_typeof(new.links) = 'array' then
    for l in select * from jsonb_array_elements(new.links) loop
      if jsonb_typeof(l) <> 'object' or coalesce(l ->> 'url', '') !~* '^https?://[^\s<>"]+$' then
        raise exception 'Each link must be a web address starting with https://';
      end if;
    end loop;
  end if;
  return new;
end;
$$;

revoke all on function public.profiles_picture_guard() from public, anon, authenticated;

do $$
declare
  cols text := '';
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'profiles' and column_name = 'banner_url') then
    cols := ', banner_url';
  end if;
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'profiles' and column_name = 'links') then
    cols := cols || ', links';
  end if;
  execute 'drop trigger if exists profiles_picture_guard on public.profiles';
  execute format('create trigger profiles_picture_guard before insert or update of avatar_url%s on public.profiles
                  for each row execute function public.profiles_picture_guard()', cols);
end $$;

-- posts: the photo must be in the author's own folder (posts.ts puts it in
-- <uid>/posts/). Everything else is the guard from 20261214020000.
create or replace function public.posts_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  chk record;
  n   integer;
begin
  perform public.account_check(new.user_id);
  new.created_at := now();
  if new.photo_url is not null and char_length(new.photo_url) > 1024 then
    raise exception 'That photo link is too long';
  end if;
  if new.photo_url is not null and btrim(new.photo_url) <> ''
     and not starts_with(new.photo_url,
       'https://YOUR-PROJECT-REF.supabase.co/storage/v1/object/public/avatars/' || new.user_id::text || '/') then
    raise exception 'Upload the photo here instead of linking to it';
  end if;
  if char_length(btrim(new.body)) > 0 then
    select * into chk from public.mod_check(new.body);
    if not chk.ok then
      raise exception 'Not posted — %', coalesce(chk.note, 'it broke a chat rule');
    end if;
  end if;
  select count(*) into n from public.posts p
   where p.user_id = new.user_id and p.created_at > now() - interval '1 hour';
  if n >= 10 then
    raise exception 'That is a lot of posts in an hour — try again shortly';
  end if;
  return new;
end;
$$;

revoke all on function public.posts_guard() from public, anon, authenticated;


-- ---------------------------------------------------------------------
-- 3. Posts and headline notes respect blocks and private profiles (WEB-L2)
--
-- Both read policies were "using (true)": a member someone had blocked still
-- saw their updates and notes, and the updates of a member with a private
-- profile were readable by everyone signed in, although their profile was
-- not. Now a blocked pair (either way round) cannot see each other's posts
-- or notes, and a private profile's posts are for its owner only, as the
-- profile is. Notes are published to a headline on purpose, like a forum
-- post, so a private profile does not hide them; blocks do.
--
-- Members cannot read who has blocked them, so the check is a small
-- security definer function that answers only about the caller and one
-- author.
-- ---------------------------------------------------------------------

create or replace function public.member_content_visible(author uuid, private_hides boolean default false)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select author = auth.uid()
      or (
        (auth.uid() is null or not exists (
          select 1 from public.blocks b
           where (b.blocker_id = auth.uid() and b.blocked_id = author)
              or (b.blocker_id = author and b.blocked_id = auth.uid())))
        and (not private_hides or coalesce(
          (select p.public_profile from public.profiles p where p.id = author), true))
      );
$$;

revoke all on function public.member_content_visible(uuid, boolean) from public;
grant execute on function public.member_content_visible(uuid, boolean) to anon, authenticated;

do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'posts' and column_name = 'body') then
    drop policy if exists posts_read on public.posts;
    create policy posts_read on public.posts for select to authenticated
      using (public.member_content_visible(user_id, true));
  end if;
  if to_regclass('public.headline_notes') is not null then
    drop policy if exists headline_notes_read on public.headline_notes;
    create policy headline_notes_read on public.headline_notes for select to anon, authenticated
      using (public.member_content_visible(user_id, false));
  end if;
end $$;


-- ---------------------------------------------------------------------
-- 4. The avatars bucket can no longer be listed (DB-L2)
--
-- The bucket is public, so a picture's own address works for anyone with
-- or without this policy. What "avatars_public_read" added was the list
-- call: anyone could enumerate every member's folder, including photos
-- kept after a post was taken down. Members may now list and read only
-- their own folder, which is all the calculator and the platform ask for
-- (they tidy old pictures and upload with upsert).
-- ---------------------------------------------------------------------

drop policy if exists "avatars_public_read" on storage.objects;
drop policy if exists "avatars_read_own_folder" on storage.objects;
create policy "avatars_read_own_folder"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );


-- ---------------------------------------------------------------------
-- 5. Reactions, likes and headline notes (DB-L3, DB-L4d)
--
-- These tables are written by members directly, table-wide, so a member
-- could date a reaction or a note in the future (and keep it at the top of
-- a "latest" list), and a banned or suspended member could still react,
-- like and write notes. One guard for all of them: the server's time on
-- insert, the original time kept on update, and the account checked.
-- posts and phrase_submissions already have their own (20261214020000).
-- ---------------------------------------------------------------------

create or replace function public.member_write_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    -- members only: the SQL editor and service jobs may backfill
    if coalesce(auth.role(), '') = 'authenticated' then
      perform public.account_check(new.user_id);
    end if;
  else
    new.created_at := old.created_at;
  end if;
  return new;
end;
$$;

revoke all on function public.member_write_guard() from public, anon, authenticated;

do $$
declare
  t text;
begin
  foreach t in array array['phrase_reactions', 'message_reactions', 'forum_message_reactions',
                           'post_likes', 'headline_notes', 'db_phrase_likes'] loop
    if exists (select 1 from information_schema.columns
               where table_schema = 'public' and table_name = t and column_name = 'created_at')
       and exists (select 1 from information_schema.columns
                   where table_schema = 'public' and table_name = t and column_name = 'user_id') then
      execute format('drop trigger if exists member_write_guard on public.%I', t);
      execute format('create trigger member_write_guard before insert or update on public.%I
                      for each row execute function public.member_write_guard()', t);
    end if;
  end loop;
end $$;


-- ---------------------------------------------------------------------
-- 6. member_profile_extras closed to anon (DB-L4b)
--
-- It was revoked from PUBLIC only. Anon has no grant of its own today, but
-- an explicit revoke keeps it that way whatever the default privileges do.
-- ---------------------------------------------------------------------

do $$
begin
  if to_regprocedure('public.member_profile_extras(uuid)') is not null then
    revoke all on function public.member_profile_extras(uuid) from public, anon;
    grant execute on function public.member_profile_extras(uuid) to authenticated;
  end if;
end $$;


-- ---------------------------------------------------------------------
-- 7. The admin audit records the address the platform saw (DB-L4c)
--
-- admin_log took the first x-forwarded-for value, which is whatever the
-- caller put in that header. Now: Cloudflare's own header when present
-- (Supabase sits behind Cloudflare, which overwrites it), otherwise the
-- last x-forwarded-for hop, the one the nearest proxy added.
-- ---------------------------------------------------------------------

create or replace function public.admin_log(action text, target uuid, detail jsonb default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me  uuid := auth.uid();
  ip  text;
  hdr jsonb;
  xff text[];
begin
  begin
    hdr := current_setting('request.headers', true)::jsonb;
    ip := nullif(btrim(coalesce(hdr ->> 'cf-connecting-ip', '')), '');
    if ip is null then
      xff := string_to_array(coalesce(hdr ->> 'x-forwarded-for', ''), ',');
      if coalesce(array_length(xff, 1), 0) > 0 then
        ip := btrim(xff[array_length(xff, 1)]);
      end if;
    end if;
  exception when others then ip := null;
  end;

  insert into public.admin_audit (admin_id, admin_name, action, target_id, target_name, detail, ip)
  values (
    me,
    (select coalesce(p.username, p.discord_username, 'Anonymous') from public.profiles p where p.id = me),
    action,
    target,
    (select coalesce(p.username, p.discord_username, 'Anonymous') from public.profiles p where p.id = target),
    detail,
    nullif(left(btrim(coalesce(ip, '')), 64), '')
  );
end;
$$;

-- internal, as 20261214020000 section 8 left it
revoke all on function public.admin_log(text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.admin_log(text, uuid, jsonb) to service_role;


-- ---------------------------------------------------------------------
-- 8. "Clear chat" hides the cleared messages again (DB-I2)
--
-- 20260820090000 rewrote chat_history for replies and dropped the
-- cleared_at filter that 20260806070000 had added, so a cleared chat came
-- back in full on the next load. The filter is back, and group chats
-- honour it too.
-- ---------------------------------------------------------------------

create or replace function public.chat_history(target uuid, lim integer default 100)
returns table (
  id uuid, sender_id uuid, body text, created_at timestamptz, mine boolean,
  reply_to uuid, reply_sender_name text, reply_body text
)
language sql stable security definer set search_path = public
as $$
  select m.id, m.sender_id, m.body, m.created_at, (m.sender_id = auth.uid()),
         m.reply_to,
         coalesce(rp.username, rp.discord_username),
         left(rm.body, 140)
  from public.messages m
  join public.dm_pairs d on d.conversation_id = m.conversation_id
  left join public.messages rm on rm.id = m.reply_to
  left join public.profiles rp on rp.id = rm.sender_id
  where d.user_a = least(auth.uid(), target)
    and d.user_b = greatest(auth.uid(), target)
    and exists (select 1 from public.conversation_members cm
                 where cm.conversation_id = m.conversation_id and cm.user_id = auth.uid()
                   and (cm.cleared_at is null or m.created_at > cm.cleared_at))
  order by m.created_at desc
  limit least(coalesce(lim, 100), 200);
$$;

revoke all on function public.chat_history(uuid, integer) from public, anon;
grant execute on function public.chat_history(uuid, integer) to authenticated;

do $$
begin
  if to_regprocedure('public.chat_group_history(uuid, integer)') is not null then
    execute $f$
create or replace function public.chat_group_history(conv uuid, lim integer default 100)
returns table (
  id uuid, sender_id uuid, body text, created_at timestamptz, mine boolean,
  reply_to uuid, reply_sender_name text, reply_body text,
  sender_name text, sender_avatar text
)
language sql stable security definer set search_path = public
as $body$
  select m.id, m.sender_id, m.body, m.created_at, (m.sender_id = auth.uid()),
         m.reply_to, rc.display_name, left(rm.body, 140),
         sc.display_name, sc.avatar
  from public.messages m
  left join public.member_cards sc on sc.id = m.sender_id
  left join public.messages rm on rm.id = m.reply_to
  left join public.member_cards rc on rc.id = rm.sender_id
  where m.conversation_id = conv
    and public.chat_group_is_member(conv, auth.uid())
    and (m.sender_id = auth.uid() or not public.is_blocked(auth.uid(), m.sender_id))
    and not exists (select 1 from public.conversation_members cm
                     where cm.conversation_id = conv and cm.user_id = auth.uid()
                       and cm.cleared_at is not null and m.created_at <= cm.cleared_at)
  order by m.created_at desc
  limit least(coalesce(lim, 100), 200);
$body$;
$f$;
  end if;
end $$;
