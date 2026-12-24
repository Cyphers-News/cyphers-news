-- Group chats: several friends in one conversation, under a name anyone in
-- it can change.
--
-- The chat schema was built for this (20260806010000_chat.sql): a
-- conversation has a kind, 'dm' or 'group', and its people are rows in
-- conversation_members. So a group is a conversation of kind 'group' with a
-- title, and its messages are ordinary rows in public.messages: reactions,
-- unsending your own message and reports work on them as they do in 1:1
-- chat, because those all go by membership.
--
-- What this adds:
--   * conversations.title and conversations.created_by
--   * chat_group_create, _rename, _add, _leave, _send, _history, _members,
--     _mark_read, _archive and chat_groups (the list), all SECURITY DEFINER
--     and all checking that the caller is in the group. As in 1:1 chat there
--     is still no insert policy on messages: chat_group_send is the only way
--     a group message is written, through the same moderation (mod_check),
--     flood limit, repeat check and length limit as chat_send.
--   * chat_threads limited to one-to-one conversations. Until now it listed
--     every other member of every conversation you are in, which was right
--     only while every conversation had two people. Without this, each person
--     in a group would turn up in Messages as a 1:1 thread.
--   * chat_unread_total counting group messages too, so the bubble's number
--     includes them.
--
-- Rules: you start a group with friends only (two to nineteen of them, so
-- twenty people at most), and you add only your own friends to it. Anyone
-- in a group can rename it, add a friend and leave; when the last person
-- leaves, the group and its messages go. Ten new groups a day each at most.
-- Messages from someone you have blocked, or who has blocked you, are left
-- out of what you see.
--
-- Run once in the SQL editor of the shared Supabase project.

alter table public.conversations add column if not exists title text;
alter table public.conversations add column if not exists created_by uuid references auth.users (id) on delete set null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'conversations_title_len') then
    alter table public.conversations
      add constraint conversations_title_len check (title is null or length(btrim(title)) between 1 and 60);
  end if;
end;
$$;

create index if not exists conversations_created_by_idx on public.conversations (created_by, created_at desc) where kind = 'group';


-- ---- 1. one-to-one threads stay one-to-one --------------------------------
-- Identical to 20260820010000_chat_presence.sql's version but for the join
-- on conversations in `mine`.

create or replace function public.chat_threads(include_archived boolean default false)
returns table (
  friend_id uuid, display_name text, avatar text,
  last_body text, last_at timestamptz, unread integer, archived boolean,
  last_active_at timestamptz
)
language sql stable security definer set search_path = public
as $$
  with mine as (
    select cm.conversation_id, cm.last_read_at, cm.archived_at, cm.cleared_at
    from public.conversation_members cm
    join public.conversations c on c.id = cm.conversation_id and c.kind = 'dm'
    where cm.user_id = auth.uid()
  ),
  other as (
    select cm.conversation_id, cm.user_id
    from public.conversation_members cm
    where cm.user_id <> auth.uid()
      and cm.conversation_id in (select conversation_id from mine)
  ),
  last_msg as (
    select distinct on (m.conversation_id) m.conversation_id, m.body, m.created_at
    from public.messages m
    join mine mi2 on mi2.conversation_id = m.conversation_id
    where mi2.cleared_at is null or m.created_at > mi2.cleared_at
    order by m.conversation_id, m.created_at desc
  )
  select o.user_id, mc.display_name, mc.avatar, lm.body, lm.created_at,
    (select count(*)::int from public.messages m2
      where m2.conversation_id = o.conversation_id
        and m2.sender_id <> auth.uid()
        and m2.created_at > greatest(coalesce(mi.last_read_at, 'epoch'::timestamptz),
                                     coalesce(mi.cleared_at, 'epoch'::timestamptz))),
    (mi.archived_at is not null),
    mc.last_active_at
  from other o
  join mine mi on mi.conversation_id = o.conversation_id
  join public.member_cards mc on mc.id = o.user_id
  left join last_msg lm on lm.conversation_id = o.conversation_id
  where not public.is_blocked(auth.uid(), o.user_id)
    and (include_archived or mi.archived_at is null)
  order by lm.created_at desc nulls last;
$$;

revoke all on function public.chat_threads(boolean) from public, anon, authenticated;
grant execute on function public.chat_threads(boolean) to authenticated;


-- ---- 2. helpers (not callable from the app) -------------------------------

-- Is the caller in this group? Reads conversation_members directly, as
-- chat_is_member does, so no policy is re-entered.
create or replace function public.chat_group_is_member(conv uuid, uid uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.conversation_members cm
    join public.conversations c on c.id = cm.conversation_id
    where cm.conversation_id = conv and cm.user_id = uid and c.kind = 'group'
  );
$$;

-- A group's name, tidied and run past the same rules as a message.
create or replace function public.chat_group_clean_title(raw text)
returns text
language plpgsql stable security definer set search_path = public
as $$
declare
  clean text;
  chk record;
begin
  clean := btrim(regexp_replace(coalesce(raw, ''), '\s+', ' ', 'g'));
  if length(clean) = 0 then raise exception 'Give the group a name'; end if;
  if length(clean) > 60 then raise exception 'Too long — 60 characters at most'; end if;
  select * into chk from public.mod_check(clean);
  if not chk.ok then
    raise exception 'That name is not allowed — %', coalesce(chk.note, 'it broke a chat rule');
  end if;
  return clean;
end;
$$;

revoke all on function public.chat_group_is_member(uuid, uuid) from public, anon, authenticated;
revoke all on function public.chat_group_clean_title(text) from public, anon, authenticated;


-- ---- 3. making, naming, joining and leaving --------------------------------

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

  select count(*) into made from public.conversations c
  where c.created_by = me and c.kind = 'group' and c.created_at > now() - interval '1 day';
  if made >= 10 then raise exception 'That is enough new groups for today'; end if;

  insert into public.conversations (kind, title, created_by) values ('group', clean, me) returning id into cid;
  insert into public.conversation_members (conversation_id, user_id)
    select cid, x from unnest(array_append(others, me)) as x;
  return cid;
end;
$$;

create or replace function public.chat_group_rename(conv uuid, group_title text)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  me    uuid := auth.uid();
  clean text;
begin
  if me is null then raise exception 'Not signed in'; end if;
  perform public.account_check(me);
  if not public.chat_group_is_member(conv, me) then raise exception 'You are not in that group'; end if;
  clean := public.chat_group_clean_title(group_title);
  update public.conversations c set title = clean where c.id = conv;
  return clean;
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
  if not public.are_friends(me, member_id) then raise exception 'You can only add friends'; end if;
  if public.is_blocked(me, member_id) then raise exception 'You cannot add this member'; end if;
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
  -- the last one out: the group and its messages go with them
  if not exists (select 1 from public.conversation_members cm where cm.conversation_id = conv) then
    delete from public.conversations c where c.id = conv and c.kind = 'group';
  end if;
end;
$$;


-- ---- 4. talking --------------------------------------------------------------

-- chat_send_core's pipeline, for a group: in the group, a sensible size, not
-- flooding, not a repeat, then what it says.
create or replace function public.chat_group_send(conv uuid, msg_body text, reply_id uuid default null)
returns table (id uuid, created_at timestamptz)
language plpgsql security definer set search_path = public
as $$
declare
  me    uuid := auth.uid();
  cfg   public.mod_settings;
  chk   record;
  n     integer;
  clean text;
begin
  if me is null then raise exception 'Not signed in'; end if;
  perform public.account_check(me);
  select s.* into cfg from public.mod_settings s where s.id;
  if cfg.require_ai and auth.role() <> 'service_role' then
    raise exception 'Chat is routed through moderation right now - try again shortly';
  end if;
  if not public.chat_group_is_member(conv, me) then raise exception 'You are not in that group'; end if;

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
    raise exception 'Slow down a moment — too many messages';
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
    raise exception 'Message not sent — %', coalesce(chk.note, 'it broke a chat rule');
  end if;

  return query
    insert into public.messages (conversation_id, sender_id, body, reply_to)
    values (conv, me, clean, reply_id)
    returning messages.id, messages.created_at;
end;
$$;

create or replace function public.chat_group_history(conv uuid, lim integer default 100)
returns table (
  id uuid, sender_id uuid, body text, created_at timestamptz, mine boolean,
  reply_to uuid, reply_sender_name text, reply_body text,
  sender_name text, sender_avatar text
)
language sql stable security definer set search_path = public
as $$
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
  order by m.created_at desc
  limit least(coalesce(lim, 100), 200);
$$;

create or replace function public.chat_group_members(conv uuid)
returns table (id uuid, display_name text, avatar text, last_active_at timestamptz, is_friend boolean)
language sql stable security definer set search_path = public
as $$
  select mc.id, mc.display_name, mc.avatar, mc.last_active_at,
         (mc.id = auth.uid() or public.are_friends(auth.uid(), mc.id))
  from public.conversation_members cm
  join public.member_cards mc on mc.id = cm.user_id
  where cm.conversation_id = conv
    and public.chat_group_is_member(conv, auth.uid())
  order by cm.joined_at;
$$;

create or replace function public.chat_group_mark_read(conv uuid)
returns void
language sql security definer set search_path = public
as $$
  update public.conversation_members cm set last_read_at = now()
  where cm.conversation_id = conv and cm.user_id = auth.uid()
    and public.chat_group_is_member(conv, auth.uid());
$$;

create or replace function public.chat_group_archive(conv uuid, on_off boolean default true)
returns void
language sql security definer set search_path = public
as $$
  update public.conversation_members cm
  set archived_at = case when on_off then now() else null end
  where cm.conversation_id = conv and cm.user_id = auth.uid()
    and public.chat_group_is_member(conv, auth.uid());
$$;

-- Your groups, newest talk first: the name, how many are in it, a few of
-- their names, the last line, what you have not read.
create or replace function public.chat_groups(include_archived boolean default false)
returns table (
  id uuid, title text, member_count integer, member_names text,
  last_body text, last_at timestamptz, unread integer, archived boolean
)
language sql stable security definer set search_path = public
as $$
  with mine as (
    select cm.conversation_id, cm.last_read_at, cm.archived_at
    from public.conversation_members cm
    join public.conversations c on c.id = cm.conversation_id and c.kind = 'group'
    where cm.user_id = auth.uid()
  ),
  last_msg as (
    select distinct on (m.conversation_id) m.conversation_id, m.body, m.created_at
    from public.messages m
    join mine mi on mi.conversation_id = m.conversation_id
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
        and m2.created_at > coalesce(mi.last_read_at, 'epoch'::timestamptz)
        and not public.is_blocked(auth.uid(), m2.sender_id)),
    (mi.archived_at is not null)
  from mine mi
  join public.conversations c on c.id = mi.conversation_id
  left join last_msg lm on lm.conversation_id = c.id
  where include_archived or mi.archived_at is null
  order by coalesce(lm.created_at, c.created_at) desc;
$$;

-- the bubble's number: 1:1 and group messages together
create or replace function public.chat_unread_total()
returns integer
language sql stable security definer set search_path = public
as $$
  select (coalesce((select sum(t.unread) from public.chat_threads(false) t), 0)
        + coalesce((select sum(g.unread) from public.chat_groups(false) g), 0))::int;
$$;


-- ---- 5. who may call what ------------------------------------------------
-- New functions are executable by PUBLIC by default; take that back, then
-- give members only.

revoke all on function public.chat_group_create(text, uuid[]) from public, anon, authenticated;
revoke all on function public.chat_group_rename(uuid, text) from public, anon, authenticated;
revoke all on function public.chat_group_add(uuid, uuid) from public, anon, authenticated;
revoke all on function public.chat_group_leave(uuid) from public, anon, authenticated;
revoke all on function public.chat_group_send(uuid, text, uuid) from public, anon, authenticated;
revoke all on function public.chat_group_history(uuid, integer) from public, anon, authenticated;
revoke all on function public.chat_group_members(uuid) from public, anon, authenticated;
revoke all on function public.chat_group_mark_read(uuid) from public, anon, authenticated;
revoke all on function public.chat_group_archive(uuid, boolean) from public, anon, authenticated;
revoke all on function public.chat_groups(boolean) from public, anon, authenticated;
revoke all on function public.chat_unread_total() from public, anon, authenticated;

grant execute on function public.chat_group_create(text, uuid[]) to authenticated;
grant execute on function public.chat_group_rename(uuid, text) to authenticated;
grant execute on function public.chat_group_add(uuid, uuid) to authenticated;
grant execute on function public.chat_group_leave(uuid) to authenticated;
grant execute on function public.chat_group_send(uuid, text, uuid) to authenticated;
grant execute on function public.chat_group_history(uuid, integer) to authenticated;
grant execute on function public.chat_group_members(uuid) to authenticated;
grant execute on function public.chat_group_mark_read(uuid) to authenticated;
grant execute on function public.chat_group_archive(uuid, boolean) to authenticated;
grant execute on function public.chat_groups(boolean) to authenticated;
grant execute on function public.chat_unread_total() to authenticated;
