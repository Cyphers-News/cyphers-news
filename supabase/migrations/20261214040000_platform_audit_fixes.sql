-- =====================================================================
-- Fixes from the 14 December 2026 platform audit (second pass)
--
-- The database half of the platform audit's findings, after
-- 20261214030000_security_lows.sql, whose helpers this builds on
-- (member_write_guard stamps the server's time and refuses banned and
-- suspended members on headline_notes and db_phrase_likes):
--
--   1. Pictures for headline names: a per-member daily allowance, and no
--      drawings for banned or suspended members (PLAT-M1)
--   2. Headline notes: the chat rules, a pace and a size limit (PLAT-M2)
--   3. Legion likes and planner goals: row caps, and a size limit on
--      check-ins (PLAT-M3)
--   4. The avatars bucket: a file-count cap per member (PLAT-M4)
--   5. Group chats: blocks, presence, adding back someone who left (PLAT-L2)
--   6. Group chat refusals are logged, and stop a member after 30 an hour
--      (PLAT-L3)
--
-- Nothing here deletes data. Existing notes, likes, goals and files are
-- left as they are: the new limits apply when something is added. Safe to
-- run more than once.
--
-- Run once in the SQL editor of the shared Supabase project, AFTER
-- 20261214030000_security_lows.sql. Deploy the platform's matching code
-- (the picture route and group chat sending) after it: until this has run,
-- the picture route draws nothing (it fails closed when it cannot ask for
-- the allowance).
--
-- The live calculators are not changed: every function they call keeps its
-- signature and its errors. The one change they see is the avatars bucket's
-- cap (section 4), which only a member with dozens of files reaches.
-- =====================================================================

do $$
begin
  if to_regprocedure('public.member_write_guard()') is null then
    raise exception 'Run 20261214030000_security_lows.sql first: this migration builds on it';
  end if;
  if to_regclass('public.headline_notes') is null or to_regclass('public.db_phrase_likes') is null
     or to_regprocedure('public.chat_group_is_member(uuid, uuid)') is null then
    raise exception 'Run 20261213230000_headline_notes.sql, 20261214000000_database_phrase_likes.sql and 20261214010000_group_chats.sql first';
  end if;
end $$;


-- ---------------------------------------------------------------------
-- 1. Pictures for headline names (PLAT-M1)
--
-- /api/decode/image draws a picture for a name in the day's headlines, and
-- each drawing is paid for. Its brake was kept in the server's memory, one
-- per instance, and nothing limited one member or knew about bans. Now the
-- route asks image_request_allow() before it draws anything, as the member,
-- and goes on only on 'ok'. Every ask counts, drawn or found in the cache:
-- 100 a day a member, which honest reading does not reach (the page asks
-- once per name a visit). A banned or suspended member gets 'account'.
--
-- One small table of asks. Members cannot read or write it; the function
-- keeps it short by dropping a member's asks once they are a day old.
-- ---------------------------------------------------------------------

create table if not exists public.image_requests (
  user_id uuid not null references public.profiles(id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists image_requests_user_at_idx on public.image_requests (user_id, at desc);

alter table public.image_requests enable row level security;
revoke all on public.image_requests from anon, authenticated;

create or replace function public.image_request_allow()
returns text
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  n  integer;
begin
  if me is null then return 'signed-out'; end if;
  if not public.account_active(me) then return 'account'; end if;
  -- one ask at a time per member, so a burst cannot all pass at 99
  perform pg_advisory_xact_lock(hashtext('image_requests'), hashtext(me::text));
  delete from public.image_requests r where r.user_id = me and r.at < now() - interval '1 day';
  select count(*) into n from public.image_requests r where r.user_id = me;
  if n >= 100 then return 'limit'; end if;
  insert into public.image_requests (user_id) values (me);
  return 'ok';
end;
$$;

revoke all on function public.image_request_allow() from public, anon, authenticated;
grant execute on function public.image_request_allow() to authenticated;


-- ---------------------------------------------------------------------
-- 2. Headline notes (PLAT-M2)
--
-- Notes are shown to every visitor of /news, but the chat rules (no links,
-- the word list) ran only in the browser, and nothing limited how many a
-- member wrote or how long the stored link was. Now, for members:
--   * the line meets the chat rules (mod_check, as posts and chat do)
--   * the phrase and the cypher's name, shown as a pill, meet the same
--     rules except the ones about moving to another app, personal details
--     and age: the phrase is words picked out of a real headline, and
--     "Snap election" or "Signal" are news, not an invitation to talk
--     elsewhere
--   * 20 notes an hour, 100 a day, and five on any one story
--   * the article link is at most 2,048 characters
-- The server's time and the ban check are member_write_guard's, from the
-- lows migration. Triggers of one kind fire in name order, so this guard
-- runs before it; the counts read rows already stamped by it. The function
-- is VOLATILE, so each row of a many-row insert sees the rows before it.
-- ---------------------------------------------------------------------

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'headline_notes_link_len') then
    alter table public.headline_notes
      add constraint headline_notes_link_len check (char_length(link) <= 2048) not valid;
  end if;
end $$;

-- mod_check without some categories of rule. mod_check stops at the first
-- rule that matches, so skipping a category has to happen in the loop, or a
-- harmless match ("snap") would hide a slur after it.
create or replace function public.mod_check_except(body text, skip text[])
returns table (ok boolean, category text, note text)
language plpgsql stable security definer set search_path = public
as $$
declare
  w text := public.mod_norm_words(body);
  t text := public.mod_norm_tight(body);
  r record;
begin
  for r in
    select mr.* from public.mod_rules mr
     where mr.enabled and not (mr.category = any (coalesce(skip, '{}'::text[])))
     order by mr.id
  loop
    if r.kind = 'word' then
      if w ~ ('(^| )' || r.pattern || '( |$)') then
        return query select false, r.category, r.note; return;
      end if;
    elsif r.kind = 'tight' then
      if t like '%' || r.pattern || '%' then
        return query select false, r.category, r.note; return;
      end if;
    else
      if body ~* r.pattern then
        return query select false, r.category, r.note; return;
      end if;
    end if;
  end loop;
  return query select true, null::text, null::text;
end;
$$;

revoke all on function public.mod_check_except(text, text[]) from public, anon, authenticated;
grant execute on function public.mod_check_except(text, text[]) to service_role;

create or replace function public.headline_notes_guard()
returns trigger
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  chk record;
  n   integer;
begin
  -- members only: the SQL editor and service jobs may backfill
  if coalesce(auth.role(), '') <> 'authenticated' then return new; end if;

  if char_length(btrim(new.body)) > 0 then
    select * into chk from public.mod_check(new.body);
    if not chk.ok then raise exception 'Not noted — %', coalesce(chk.note, 'it broke a chat rule'); end if;
  end if;
  if new.phrase is not null then
    select * into chk from public.mod_check_except(new.phrase, array['contact', 'personal', 'age']);
    if not chk.ok then raise exception 'Not noted — %', coalesce(chk.note, 'the phrase broke a chat rule'); end if;
  end if;
  if new.cipher is not null and char_length(btrim(new.cipher)) > 0 then
    select * into chk from public.mod_check_except(new.cipher, array['contact', 'personal', 'age']);
    if not chk.ok then raise exception 'Not noted — %', coalesce(chk.note, 'the cypher name broke a chat rule'); end if;
  end if;

  select count(*) into n from public.headline_notes h
   where h.user_id = new.user_id and h.created_at > now() - interval '1 hour';
  if n >= 20 then raise exception 'That is a lot of notes in an hour — try again shortly'; end if;

  select count(*) into n from public.headline_notes h
   where h.user_id = new.user_id and h.created_at > now() - interval '1 day';
  if n >= 100 then raise exception 'That is a lot of notes for one day — try again tomorrow'; end if;

  select count(*) into n from public.headline_notes h
   where h.user_id = new.user_id and h.headline_id = new.headline_id;
  if n >= 5 then raise exception 'You have five notes on this story already — take one down to add another'; end if;

  return new;
end;
$$;

revoke all on function public.headline_notes_guard() from public, anon, authenticated;

drop trigger if exists headline_notes_guard on public.headline_notes;
create trigger headline_notes_guard before insert on public.headline_notes
  for each row execute function public.headline_notes_guard();


-- ---------------------------------------------------------------------
-- 3. Legion likes and planner goals (PLAT-M3)
--
-- The storage caps of 20261214020000 section 7 cover history, presets, CSV
-- files and published phrases; these two tables came later. Checked once
-- per statement, after it, for the members it touched, as storage_caps is:
--   db_phrase_likes  5,000 likes a member
--   planner_goals    100 goals a member (the planner keeps 60), and each
--                    goal's check-ins at most 256 KB (about 120 check-ins
--                    of the longest note the planner allows, or 500 of a
--                    few lines each)
-- A member already past a cap can still delete. The size check is NOT
-- VALID, so goals already stored are not re-checked until they are saved.
-- planner_goals comes from a migration that may not have run; it is only
-- touched when it exists.
-- ---------------------------------------------------------------------

create or replace function public.member_row_caps()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_table_name = 'db_phrase_likes' then
    if exists (select 1 from (select distinct a.user_id from added a) t
                where (select count(*) from public.db_phrase_likes l where l.user_id = t.user_id) > 5000) then
      raise exception 'That is a lot of likes: 5,000 at most';
    end if;
  elsif tg_table_name = 'planner_goals' then
    if exists (select 1 from (select distinct a.user_id from added a) t
                where (select count(*) from public.planner_goals g where g.user_id = t.user_id) > 100) then
      raise exception 'Too many goals: 100 at most';
    end if;
  end if;
  return null;
end;
$$;

revoke all on function public.member_row_caps() from public, anon, authenticated;

drop trigger if exists member_row_caps on public.db_phrase_likes;
create trigger member_row_caps after insert on public.db_phrase_likes
  referencing new table as added for each statement execute function public.member_row_caps();

do $$
begin
  if to_regclass('public.planner_goals') is not null then
    if not exists (select 1 from pg_constraint where conname = 'planner_goals_checkins_size') then
      alter table public.planner_goals
        add constraint planner_goals_checkins_size check (octet_length(checkins::text) <= 262144) not valid;
    end if;
    drop trigger if exists member_row_caps on public.planner_goals;
    create trigger member_row_caps after insert on public.planner_goals
      referencing new table as added for each statement execute function public.member_row_caps();
  end if;
end $$;


-- ---------------------------------------------------------------------
-- 4. The avatars bucket (PLAT-M4)
--
-- Each file is limited to 2 MB and to pictures, and a member writes only
-- in their own folder, but nothing limited how many files they kept. The
-- bucket is shared by both calculators and the platform, so the cap is in
-- its insert policy, which covers all three:
--   <uid>/posts/...   40 files (pictures on updates; taking an update down
--                     deletes its picture)
--   anything else     10 files (avatars and banners; each upload deletes
--                     the ones before it)
-- About 100 MB a member at most. Replacing a file in place (an upsert of a
-- name already there) is allowed when full: Postgres checks the insert
-- policy on an upsert's update path too, so the function lets a name that
-- already exists through.
-- ---------------------------------------------------------------------

create or replace function public.avatars_room_for(path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  with mine as (
    select (storage.foldername(o.name))[2] as sub
      from storage.objects o
     where o.bucket_id = 'avatars'
       and o.name like (select auth.uid())::text || '/%'
  )
  select (select auth.uid()) is not null
     and (
       -- an upsert of a name already there replaces it in place
       exists (select 1 from storage.objects o where o.bucket_id = 'avatars' and o.name = path)
       or case when (storage.foldername(path))[2] = 'posts'
               then (select count(*) from mine where mine.sub = 'posts') < 40
               else (select count(*) from mine where mine.sub is distinct from 'posts') < 10
          end
     );
$$;

revoke all on function public.avatars_room_for(text) from public, anon, authenticated;
grant execute on function public.avatars_room_for(text) to authenticated;

drop policy if exists "avatars_insert_own_folder" on storage.objects;
create policy "avatars_insert_own_folder"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and public.avatars_room_for(name)
  );


-- ---------------------------------------------------------------------
-- 5. Group chats respect blocks and presence settings (PLAT-L2)
--
--   * chat_groups showed each group's last line even when its sender and
--     the viewer had blocked each other (the history already hid it). The
--     last line and the unread count now skip blocked senders, and honour
--     "clear chat" as the history does.
--   * chat_group_members showed every member's last-active time to everyone
--     in the group, although members who are not friends see it elsewhere
--     only when "show online" is on. Now it is shown when that is on and
--     the two have not blocked each other, as on the other member lists.
--   * A group could gather two members who had blocked each other: groups
--     were checked only between the person adding and the person added.
--     Now nobody joins a group with someone they have blocked or who has
--     blocked them (the refusal does not say which).
--   * Someone who left could be added back at once, over and over. A small
--     log of who left keeps them out for a day.
-- ---------------------------------------------------------------------

create table if not exists public.chat_group_leaves (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  left_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

alter table public.chat_group_leaves enable row level security;
revoke all on public.chat_group_leaves from anon, authenticated;

create or replace function public.chat_group_create(group_title text, member_ids uuid[])
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  me     uuid := auth.uid();
  clean  text;
  others uuid[];
  who    uuid;
  made   integer;
  cid    uuid;
begin
  if me is null then raise exception 'Not signed in'; end if;
  perform public.account_check(me);
  clean := public.chat_group_clean_title(group_title);

  select coalesce(array_agg(distinct x), '{}') into others
  from unnest(coalesce(member_ids, '{}'::uuid[])) as x
  where x is not null and x <> me;

  if cardinality(others) < 2 then
    raise exception 'A group needs at least two friends — for one, start a chat';
  end if;
  if cardinality(others) > 19 then
    raise exception 'Twenty people at most in a group';
  end if;
  foreach who in array others loop
    if not public.are_friends(me, who) then raise exception 'You can only add friends'; end if;
    if public.is_blocked(me, who) then raise exception 'You cannot add one of those members'; end if;
  end loop;
  -- nor two people who have blocked each other
  if exists (select 1 from unnest(others) x, unnest(others) y where x < y and public.is_blocked(x, y)) then
    raise exception 'You cannot add one of those members';
  end if;

  select count(*) into made from public.conversations c
  where c.created_by = me and c.kind = 'group' and c.created_at > now() - interval '1 day';
  if made >= 10 then raise exception 'That is enough new groups for today'; end if;

  insert into public.conversations (kind, title, created_by) values ('group', clean, me) returning id into cid;
  insert into public.conversation_members (conversation_id, user_id)
    select cid, x from unnest(array_append(others, me)) as x;
  return cid;
end;
$$;

create or replace function public.chat_group_add(conv uuid, member_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  n  integer;
begin
  if me is null then raise exception 'Not signed in'; end if;
  perform public.account_check(me);
  if not public.chat_group_is_member(conv, me) then raise exception 'You are not in that group'; end if;
  if member_id is null or member_id = me then return; end if;
  if exists (select 1 from public.conversation_members cm where cm.conversation_id = conv and cm.user_id = member_id) then
    return;
  end if;
  if not public.are_friends(me, member_id) then raise exception 'You can only add friends'; end if;
  if public.is_blocked(me, member_id) then raise exception 'You cannot add this member'; end if;
  if exists (select 1 from public.conversation_members cm
              where cm.conversation_id = conv and public.is_blocked(member_id, cm.user_id)) then
    raise exception 'You cannot add this member';
  end if;
  if exists (select 1 from public.chat_group_leaves l
              where l.conversation_id = conv and l.user_id = member_id
                and l.left_at > now() - interval '1 day') then
    raise exception 'They left this group recently — try again tomorrow';
  end if;
  select count(*) into n from public.conversation_members cm where cm.conversation_id = conv;
  if n >= 20 then raise exception 'Twenty people at most in a group'; end if;
  insert into public.conversation_members (conversation_id, user_id) values (conv, member_id)
    on conflict (conversation_id, user_id) do nothing;
end;
$$;

create or replace function public.chat_group_leave(conv uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'Not signed in'; end if;
  if not public.chat_group_is_member(conv, me) then return; end if;
  delete from public.conversation_members cm where cm.conversation_id = conv and cm.user_id = me;
  -- the last one out: the group and its messages go with them (and the
  -- log of who left, by its foreign key)
  if not exists (select 1 from public.conversation_members cm where cm.conversation_id = conv) then
    delete from public.conversations c where c.id = conv and c.kind = 'group';
  else
    insert into public.chat_group_leaves as l (conversation_id, user_id, left_at) values (conv, me, now())
      on conflict (conversation_id, user_id) do update set left_at = excluded.left_at;
  end if;
end;
$$;

create or replace function public.chat_group_members(conv uuid)
returns table (id uuid, display_name text, avatar text, last_active_at timestamptz, is_friend boolean)
language sql stable security definer set search_path = public
as $$
  select mc.id, mc.display_name, mc.avatar,
         case when mc.id = auth.uid()
                or (mc.show_online and not public.is_blocked(auth.uid(), mc.id))
              then mc.last_active_at end,
         (mc.id = auth.uid() or public.are_friends(auth.uid(), mc.id))
  from public.conversation_members cm
  join public.member_cards mc on mc.id = cm.user_id
  where cm.conversation_id = conv
    and public.chat_group_is_member(conv, auth.uid())
  order by cm.joined_at;
$$;

create or replace function public.chat_groups(include_archived boolean default false)
returns table (
  id uuid, title text, member_count integer, member_names text,
  last_body text, last_at timestamptz, unread integer, archived boolean
)
language sql stable security definer set search_path = public
as $$
  with mine as (
    select cm.conversation_id, cm.last_read_at, cm.archived_at, cm.cleared_at
    from public.conversation_members cm
    join public.conversations c on c.id = cm.conversation_id and c.kind = 'group'
    where cm.user_id = auth.uid()
  ),
  last_msg as (
    select distinct on (m.conversation_id) m.conversation_id, m.body, m.created_at
    from public.messages m
    join mine mi on mi.conversation_id = m.conversation_id
    where (m.sender_id = auth.uid() or not public.is_blocked(auth.uid(), m.sender_id))
      and (mi.cleared_at is null or m.created_at > mi.cleared_at)
    order by m.conversation_id, m.created_at desc
  )
  select c.id, c.title,
    (select count(*)::int from public.conversation_members cm2 where cm2.conversation_id = c.id),
    (select string_agg(x.display_name, ', ' order by x.joined_at)
       from (select mc.display_name, cm3.joined_at
               from public.conversation_members cm3
               join public.member_cards mc on mc.id = cm3.user_id
              where cm3.conversation_id = c.id and cm3.user_id <> auth.uid()
              order by cm3.joined_at limit 4) x),
    lm.body, lm.created_at,
    (select count(*)::int from public.messages m2
      where m2.conversation_id = c.id
        and m2.sender_id <> auth.uid()
        and m2.created_at > greatest(coalesce(mi.last_read_at, 'epoch'::timestamptz),
                                     coalesce(mi.cleared_at, 'epoch'::timestamptz))
        and not public.is_blocked(auth.uid(), m2.sender_id)),
    (mi.archived_at is not null)
  from mine mi
  join public.conversations c on c.id = mi.conversation_id
  left join last_msg lm on lm.conversation_id = c.id
  where include_archived or mi.archived_at is null
  order by coalesce(lm.created_at, c.created_at) desc;
$$;

revoke all on function public.chat_group_create(text, uuid[]) from public, anon, authenticated;
revoke all on function public.chat_group_add(uuid, uuid) from public, anon, authenticated;
revoke all on function public.chat_group_leave(uuid) from public, anon, authenticated;
revoke all on function public.chat_group_members(uuid) from public, anon, authenticated;
revoke all on function public.chat_groups(boolean) from public, anon, authenticated;
grant execute on function public.chat_group_create(text, uuid[]) to authenticated;
grant execute on function public.chat_group_add(uuid, uuid) to authenticated;
grant execute on function public.chat_group_leave(uuid) to authenticated;
grant execute on function public.chat_group_members(uuid) to authenticated;
grant execute on function public.chat_groups(boolean) to authenticated;


-- ---------------------------------------------------------------------
-- 6. Group chat refusals are logged (PLAT-L3)
--
-- chat_group_send answers a refusal for breaking a chat rule or the pace as
-- a row with `refused` set and no id, and it is kept in moderation_events.
-- Before anything else it stops a member who has had 30 messages refused in
-- the last hour.
--
-- The return type changes, so the function is dropped and made again.
-- ---------------------------------------------------------------------

drop function if exists public.chat_group_send(uuid, text, uuid);

create function public.chat_group_send(conv uuid, msg_body text, reply_id uuid default null)
returns table (id uuid, created_at timestamptz, refused text)
language plpgsql security definer set search_path = public
as $$
declare
  me    uuid := auth.uid();
  cfg   public.mod_settings;
  chk   record;
  n     integer;
  clean text;
  why   text;
begin
  if me is null then raise exception 'Not signed in'; end if;
  perform public.account_check(me);
  select s.* into cfg from public.mod_settings s where s.id;
  if cfg.require_ai and auth.role() <> 'service_role' then
    raise exception 'Chat is routed through moderation right now - try again shortly';
  end if;
  if not public.chat_group_is_member(conv, me) then raise exception 'You are not in that group'; end if;

  select count(*) into n from public.moderation_events e
   where e.user_id = me and e.created_at > now() - interval '1 hour';
  if n >= 30 then
    raise exception 'Slow down — too many of your messages were stopped in the last hour';
  end if;

  if reply_id is not null and not exists (
    select 1 from public.messages rm where rm.id = reply_id and rm.conversation_id = conv
  ) then
    raise exception 'That message is not in this conversation';
  end if;

  clean := btrim(regexp_replace(regexp_replace(coalesce(msg_body, ''),
             '[^\S\r\n]+', ' ', 'g'), '(\r?\n){3,}', E'\n\n', 'g'));
  if length(clean) = 0 then raise exception 'Nothing to send'; end if;
  if length(clean) > cfg.max_len then
    raise exception 'Too long — % characters at most', cfg.max_len;
  end if;

  select count(*) into n from public.messages fm
   where fm.sender_id = me and fm.created_at > now() - interval '1 minute';
  if n >= cfg.per_minute then
    insert into public.moderation_events (user_id, category, reason, action, length)
      values (me, 'spam', 'rate limit', 'rejected', length(clean));
    return query select null::uuid, null::timestamptz, 'Slow down a moment — too many messages'::text;
    return;
  end if;

  if exists (
    select 1 from public.messages m
    where m.sender_id = me and m.body = clean
      and m.created_at > now() - make_interval(secs => cfg.dupe_window)
  ) then
    raise exception 'You have just sent that';
  end if;

  select * into chk from public.mod_check(clean);
  if not chk.ok then
    insert into public.moderation_events (user_id, category, reason, action, length)
      values (me, chk.category, chk.note, 'rejected', length(clean));
    why := 'Message not sent — ' || coalesce(chk.note, 'it broke a chat rule');
    return query select null::uuid, null::timestamptz, why;
    return;
  end if;

  return query
    insert into public.messages (conversation_id, sender_id, body, reply_to)
    values (conv, me, clean, reply_id)
    returning messages.id, messages.created_at, null::text;
end;
$$;

revoke all on function public.chat_group_send(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.chat_group_send(uuid, text, uuid) to authenticated;

notify pgrst, 'reload schema';
