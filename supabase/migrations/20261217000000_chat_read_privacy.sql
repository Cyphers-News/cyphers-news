-- =====================================================================
-- Chat: direct reads match what the chat shows.
--
-- The site and the calculator read chat only through definer functions
-- (chat_history, chat_group_history, chat_inbox and friends). Checked:
-- no client code, in this repo or the original calculator, selects from
-- messages or conversation_members directly, there are no realtime
-- subscriptions on them, and the moderate-message edge function uses the
-- service key. So these rules only close the back door; nothing a member
-- sees in the app changes.
--
-- L-3  A direct REST read of messages returned every message of every
--      conversation the member is in: messages they had cleared ("Clear
--      chat") and messages from members they block or who block them.
--      Now a direct read returns only what chat_group_history would show:
--      nothing at or before the member's own cleared_at, nothing from a
--      blocked sender (either direction), their own always. A group's
--      earlier history stays visible to a newly added member, because the
--      app shows it too.
-- L-4  Any member of a group could read every other member's row in
--      conversation_members (last_read_at, archived_at, cleared_at),
--      which works around the "show online" switch. Now a direct read
--      returns only the member's own rows. The member lists the app shows
--      come from definer functions and are unchanged.
--
-- Non-destructive: two select policies replaced, one helper added (keyed on
-- the message id, so it cannot be used to ask who has blocked you).
-- Safe to run more than once.
-- Undo: see the end of this file.
-- =====================================================================

-- 1. May the signed-in member read this message?
-- Keyed on the message, not on (conversation, sender, time): a helper that
-- took a sender would answer "has this person blocked me?" for anyone the
-- caller names, the probe 20260918020000 closed by revoking is_blocked. This
-- one answers only about real messages in the caller's own conversations.
drop function if exists public.chat_can_read_message(uuid, uuid, timestamptz);
create or replace function public.chat_can_read_message(msg uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.messages m
      join public.conversation_members cm
        on cm.conversation_id = m.conversation_id
       and cm.user_id = (select auth.uid())
     where m.id = msg
       and (cm.cleared_at is null or m.created_at > cm.cleared_at)
       and (m.sender_id = (select auth.uid()) or not public.is_blocked((select auth.uid()), m.sender_id))
  );
$$;
comment on function public.chat_can_read_message(uuid) is
  'RLS helper for messages: the caller is in the message''s conversation, it is after their own "Clear chat", and there is no block either way (own messages always). Always about auth.uid().';
revoke all on function public.chat_can_read_message(uuid) from public, anon, authenticated;
grant execute on function public.chat_can_read_message(uuid) to authenticated;

-- 2. messages: direct reads follow the same rule as the chat
drop policy if exists messages_select_mine on public.messages;
create policy messages_select_mine on public.messages
  for select to authenticated
  using (public.chat_can_read_message(id));

-- 3. conversation_members: your own rows only
drop policy if exists conv_members_select_mine on public.conversation_members;
create policy conv_members_select_mine on public.conversation_members
  for select to authenticated
  using (user_id = (select auth.uid()));

-- Undo (as it was before this file):
--   drop policy if exists messages_select_mine on public.messages;
--   create policy messages_select_mine on public.messages for select to authenticated
--     using (public.chat_is_member(conversation_id));
--   drop policy if exists conv_members_select_mine on public.conversation_members;
--   create policy conv_members_select_mine on public.conversation_members for select to authenticated
--     using (public.chat_is_member(conversation_id));
--   drop function if exists public.chat_can_read_message(uuid);
