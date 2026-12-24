-- =====================================================================
-- Security fixes from the 14 December 2026 audit
--
-- The database half of every Critical, High and Medium finding:
--
--   1. Published phrases cannot carry markup (CALC-C1, behind the calculator fix)
--   2. Older objects that no page uses are locked (DB-H1)
--   3. Discord fields come only from the Discord identity (DB-M1)
--   4. posts and planner_goals: grants, bans, moderation, a pace (DB-M2)
--   5. Spam: friend requests, topics, mentions, reaction toggles (DB-M3)
--   6. Chat: banned senders, and a check before the AI is paid (DB-M4)
--   7. Per-member storage caps (DB-M5)
--   8. Internal functions closed to members again (DB-C2)
--
-- Nothing here deletes data. Tables from migrations that may not have been
-- run yet (posts, planner_goals) are only touched when they exist. Safe to
-- run more than once.
--
-- Run once in the SQL editor of the shared Supabase project. If the
-- moderation function is deployed, deploy its new version after this
-- (it calls chat_precheck, made in section 6).
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Published phrases cannot carry markup (CALC-C1)
--
-- The calculator shows a published phrase in the Word Breakdown as plain
-- text; this keeps a phrase with a tag in it from being stored at all. NOT
-- VALID leaves existing rows alone.
-- ---------------------------------------------------------------------

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'phrase_submissions_no_markup') then
    alter table public.phrase_submissions
      add constraint phrase_submissions_no_markup check (phrase !~ '[<>]') not valid;
  end if;
end $$;


-- ---------------------------------------------------------------------
-- 2. Older objects that no page uses (DB-H1)
--
-- Where any of them exist, they are closed to everybody but the server.
-- ---------------------------------------------------------------------

do $$
declare r record;
begin
  for r in
    select c.oid::regclass as rel
    from pg_class c
    where c.relnamespace = 'public'::regnamespace
      and c.relkind in ('r', 'v', 'm')
      and c.relname in ('feature_flags', 'subscriptions', 'user_birth_data', 'user_cypher_preferences',
                        'billing_events', 'llm_usage', 'llm_limits', 'consent_events')
  loop
    execute format('revoke all on %s from anon, authenticated', r.rel);
  end loop;

  for r in
    select p.oid::regprocedure as sig
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in ('flag_enabled', 'subscription_active', 'subscription_mine', 'matching_access',
                        'astro_sign_name', 'astro_element', 'numerology_life_path', 'ubd_derive_life_path',
                        'match_factors', 'match_list', 'match_status', 'match_forget', 'admin_flags',
                        'admin_set_flag', 'admin_set_subscription', 'billing_link_customer',
                        'billing_apply_event', 'admin_billing', 'llm_tier', 'llm_quota', 'llm_reserve',
                        'llm_complete', 'esoteric_context', 'ubd_log_consent', 'account_export', 'llm_prune')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', r.sig);
  end loop;
end $$;


-- ---------------------------------------------------------------------
-- 3. Discord fields come only from the Discord identity (DB-M1)
--
-- handle_new_user runs again on every update of auth.users, and on update it
-- copied discord_id, discord_username and discord_avatar from the user's
-- metadata, which members can rewrite with auth.updateUser. So a member could
-- name themselves anything through discord_username (shown where there is no
-- username), and claim someone else's Discord id, which is unique, so that
-- person's own Discord sign-up then failed. On update the values now come
-- from auth.identities, which only Supabase writes, and are kept as they are
-- when there is no Discord identity. Sign-up is unchanged, except that the
-- Discord display name is read from custom_claims.global_name rather than
-- custom_claims as a whole.
-- ---------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  provider text := coalesce(new.raw_app_meta_data ->> 'provider', 'email');
  is_discord boolean := provider = 'discord';
  -- a provider with no sign-up form of ours: Discord, Google, and any added later
  is_oauth boolean := provider not in ('email', 'phone');
  chosen text;
  problem text;
  -- the Discord identity as Discord last sent it: members cannot edit it,
  -- unlike their user metadata (auth.updateUser), which is why later
  -- updates read the Discord fields from here and never from metadata
  ident record;
  d_id text;
  d_name text;
  d_avatar text;
begin
  if tg_op = 'INSERT' then
    chosen := public.username_normalize(meta ->> 'username');
    problem := public.username_problem(chosen, false);
    if problem is null and exists (
      select 1 from public.profiles p
      where p.username is not null and public.username_key(p.username) = public.username_key(chosen)
    ) then
      problem := 'That username is already taken.';
    end if;

    if problem is not null then
      if is_oauth then
        chosen := null; -- asked on first sign-in instead
      else
        raise exception 'Username: %', problem;
      end if;
    end if;

    -- at sign-up the metadata is still the provider's own
    if is_discord then
      d_id     := coalesce(meta ->> 'provider_id', meta ->> 'sub');
      d_name   := coalesce(meta -> 'custom_claims' ->> 'global_name', meta ->> 'full_name', meta ->> 'name', meta ->> 'user_name');
      d_avatar := coalesce(meta ->> 'avatar_url', meta ->> 'picture');
    end if;
  else
    select i.provider_id, i.identity_data into ident
    from auth.identities i
    where i.user_id = new.id and i.provider = 'discord'
    order by i.updated_at desc nulls last
    limit 1;
    if found then
      d_id     := coalesce(ident.provider_id, ident.identity_data ->> 'provider_id', ident.identity_data ->> 'sub');
      d_name   := coalesce(ident.identity_data -> 'custom_claims' ->> 'global_name', ident.identity_data ->> 'full_name',
                           ident.identity_data ->> 'name', ident.identity_data ->> 'user_name');
      d_avatar := coalesce(ident.identity_data ->> 'avatar_url', ident.identity_data ->> 'picture');
    end if;
  end if;

  insert into public.profiles (id, email, username, discord_id, discord_username, discord_avatar)
  values (
    new.id,
    new.email,
    chosen,
    d_id,
    d_name,
    d_avatar
  )
  on conflict (id) do update set
    -- only fill blanks; never clobber a username the user chose themselves
    email            = coalesce(excluded.email, public.profiles.email),
    discord_id       = coalesce(excluded.discord_id, public.profiles.discord_id),
    discord_username = coalesce(excluded.discord_username, public.profiles.discord_username),
    discord_avatar   = coalesce(excluded.discord_avatar, public.profiles.discord_avatar),
    updated_at       = now();

  return new;
end;
$$;


-- ---------------------------------------------------------------------
-- 4. posts and planner_goals (DB-M2)
--
-- posts was granted to members table-wide on top of Supabase's default
-- grants, with no ban check, no moderation, no pace, and a created_at the
-- member could set (a post dated next year stays on top). Now: members may
-- write user_id, body and photo_url and nothing else; the server stamps the
-- time; banned and suspended members cannot post; the text meets the chat
-- rules; ten posts an hour.
-- ---------------------------------------------------------------------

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

do $$
begin
  -- the members' updates table of 20261213190000 (body, photo_url), not the
  -- older feed table of the same name that 20260808000000 removed
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'posts' and column_name = 'body') then
    revoke all on public.posts from anon, authenticated;
    grant select, delete on public.posts to authenticated;
    grant insert (user_id, body, photo_url) on public.posts to authenticated;
    alter table public.posts alter column user_id set default auth.uid();
    drop trigger if exists posts_guard on public.posts;
    create trigger posts_guard before insert on public.posts
      for each row execute function public.posts_guard();
  end if;
  if to_regclass('public.planner_goals') is not null then
    revoke all on public.planner_goals from anon;
  end if;
end $$;


-- ---------------------------------------------------------------------
-- 5. Spam (DB-M3)
--
-- Friend requests: a declined request is deleted, so it could be sent again
-- at once, forever. A small log, read only by friend_request, allows 20 new
-- requests a day and two to the same member a week.
-- Topics: each new topic notifies every member with forum notifications on;
-- on top of five per ten minutes, now ten a day.
-- Mentions and @here: notifications from one member stop at 200 a day (the
-- post itself still goes up).
-- Reactions: switching a reaction off and on raised its notification again
-- every time; now once a day at most.
-- ---------------------------------------------------------------------

create table if not exists public.friend_request_log (
  id          bigint generated always as identity primary key,
  requester   uuid not null references auth.users (id) on delete cascade,
  target      uuid not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now()
);
create index if not exists friend_request_log_requester_idx
  on public.friend_request_log (requester, created_at desc);
alter table public.friend_request_log enable row level security;
revoke all on public.friend_request_log from anon, authenticated;

create or replace function public.friend_request(target uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  existing text;
begin
  if me is null then raise exception 'Not signed in'; end if;
  perform public.account_check(me);
  if target is null or target = me then raise exception 'You cannot add yourself'; end if;
  if not exists (select 1 from public.profiles p where p.id = target) then
    raise exception 'No such member';
  end if;

  existing := public.friend_state(me, target);
  if existing <> 'none' then return existing; end if;

  if not public.friend_can_request(me, target) then
    raise exception 'That member is not accepting friend requests';
  end if;

  -- a declined request leaves no row behind, so the log is what remembers it
  if (select count(*) from public.friend_request_log l
       where l.requester = me and l.created_at > now() - interval '1 day') >= 20 then
    raise exception 'That is a lot of friend requests for one day - try again tomorrow';
  end if;
  if (select count(*) from public.friend_request_log l
       where l.requester = me and l.target = friend_request.target
         and l.created_at > now() - interval '7 days') >= 2 then
    raise exception 'You asked this member recently - give it a few days';
  end if;
  insert into public.friend_request_log (requester, target) values (me, friend_request.target);

  insert into public.friendships (user_a, user_b, requested_by, status)
  values (least(me, target), greatest(me, target), me, 'pending')
  on conflict (user_a, user_b) do nothing;

  return public.friend_state(me, target);
end;
$$;

create or replace function public.forum_topic_create(title text, description text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  cfg   public.mod_settings;
  chk   record;
  me    uuid := auth.uid();
  n     integer;
  clean_title text;
  clean_desc  text;
  tid   uuid;
begin
  if me is null then raise exception 'Not signed in'; end if;
  perform public.account_check(me);
  select s.* into cfg from public.mod_settings s where s.id;

  clean_title := btrim(regexp_replace(coalesce(title, ''), '[^\S\r\n]+', ' ', 'g'));
  if length(clean_title) = 0 then raise exception 'A topic needs a title'; end if;
  if length(clean_title) > 120 then raise exception 'Title is too long — 120 characters at most'; end if;

  clean_desc := nullif(btrim(regexp_replace(coalesce(description, ''), '[^\S\r\n]+', ' ', 'g')), '');
  if clean_desc is not null and length(clean_desc) > 500 then
    raise exception 'Description is too long — 500 characters at most';
  end if;

  select count(*) into n from public.forum_topics ft
   where ft.created_by = me and ft.created_at > now() - interval '10 minutes';
  if n >= 5 then
    raise exception 'Slow down a moment — too many topics';
  end if;

  -- every new topic notifies every member who has forum notifications on
  select count(*) into n from public.forum_topics ft
   where ft.created_by = me and ft.created_at > now() - interval '1 day';
  if n >= 10 then
    raise exception 'That is a lot of topics for one day - try again tomorrow';
  end if;

  select * into chk from public.mod_check(clean_title);
  if not chk.ok then
    insert into public.moderation_events (user_id, category, reason, action, length)
      values (me, chk.category, chk.note, 'rejected', length(clean_title));
    raise exception 'Topic not created — %', coalesce(chk.note, 'the title broke a chat rule');
  end if;

  if clean_desc is not null then
    select * into chk from public.mod_check(clean_desc);
    if not chk.ok then
      insert into public.moderation_events (user_id, category, reason, action, length)
        values (me, chk.category, chk.note, 'rejected', length(clean_desc));
      raise exception 'Topic not created — %', coalesce(chk.note, 'the description broke a chat rule');
    end if;
  end if;

  insert into public.forum_topics (title, description, created_by)
  values (clean_title, clean_desc, me)
  returning id into tid;

  return tid;
end;
$$;

create index if not exists forum_notifications_actor_idx
  on public.forum_notifications (actor_id, created_at desc);

create or replace function public.forum_post(topic_id uuid, body text, reply_to uuid default null, mentions uuid[] default null)
returns table (id uuid, created_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  cfg      public.mod_settings;
  chk      record;
  me       uuid := auth.uid();
  n        integer;
  clean    text;
  has_here boolean;
  new_id   uuid;
  new_at   timestamptz;
  mid      uuid;
  notify   boolean;
begin
  if me is null then raise exception 'Not signed in'; end if;
  perform public.account_check(me);
  if not exists (select 1 from public.forum_topics ft where ft.id = forum_post.topic_id) then
    raise exception 'That topic no longer exists';
  end if;
  select s.* into cfg from public.mod_settings s where s.id;

  if reply_to is not null and not exists (
    select 1 from public.forum_messages fm where fm.id = forum_post.reply_to and fm.topic_id = forum_post.topic_id
  ) then
    raise exception 'That message is not in this topic';
  end if;

  if mentions is not null and array_length(mentions, 1) > 10 then
    raise exception 'Too many people mentioned at once';
  end if;

  clean := btrim(regexp_replace(regexp_replace(coalesce(body, ''),
             '[^\S\r\n]+', ' ', 'g'), '(\r?\n){3,}', E'\n\n', 'g'));

  if length(clean) = 0 then raise exception 'Nothing to post'; end if;
  if length(clean) > cfg.max_len then
    raise exception 'Too long — % characters at most', cfg.max_len;
  end if;

  select count(*) into n from public.forum_messages fm
   where fm.user_id = me and fm.created_at > now() - interval '1 minute';
  if n >= cfg.per_minute then
    insert into public.moderation_events (user_id, category, reason, action, length)
      values (me, 'spam', 'rate limit', 'rejected', length(clean));
    raise exception 'Slow down a moment — too many posts';
  end if;

  has_here := clean ~* '(^|[^[:alnum:]_])@here([^[:alnum:]_]|$)';

  if has_here then
    select count(*) into n from public.forum_messages fm
     where fm.user_id = me
       and fm.created_at > now() - interval '10 minutes'
       and fm.body ~* '(^|[^[:alnum:]_])@here([^[:alnum:]_]|$)';
    if n >= 3 then
      raise exception 'Slow down — @here can only be used a few times every 10 minutes';
    end if;
  end if;

  if exists (
    select 1 from public.forum_messages fm
    where fm.user_id = me and fm.topic_id = forum_post.topic_id and fm.body = clean
      and fm.created_at > now() - make_interval(secs => cfg.dupe_window)
  ) then
    raise exception 'You have just posted that';
  end if;

  select * into chk from public.mod_check(clean);
  if not chk.ok then
    insert into public.moderation_events (user_id, category, reason, action, length)
      values (me, chk.category, chk.note, 'rejected', length(clean));
    raise exception 'Not posted — %', coalesce(chk.note, 'it broke a chat rule');
  end if;

  update public.forum_topics ft
     set message_count = ft.message_count + 1,
         last_message_at = now()
   where ft.id = forum_post.topic_id;

  insert into public.forum_messages (topic_id, user_id, body, reply_to)
  values (forum_post.topic_id, me, clean, reply_to)
  returning forum_messages.id, forum_messages.created_at into new_id, new_at;

  -- Update-then-insert rather than an upsert: see this migration's header.
  -- An ON CONFLICT target list cannot be schema-qualified, so with a
  -- parameter also named topic_id there is no way to write
  -- "on conflict (user_id, topic_id)" unambiguously here.
  update public.forum_topic_reads tr
     set last_read_at = now(), following = true
   where tr.user_id = me and tr.topic_id = forum_post.topic_id;

  if not found then
    insert into public.forum_topic_reads (user_id, topic_id, last_read_at, following)
    values (me, forum_post.topic_id, now(), true)
    on conflict do nothing;
  end if;

  -- the post and its mention marks are kept either way; past the day's
  -- allowance nobody else is notified about it
  notify := (select count(*) from public.forum_notifications fn
              where fn.actor_id = me and fn.kind = 'mention'
                and fn.created_at > now() - interval '1 day') < 200;

  if mentions is not null then
    foreach mid in array mentions loop
      if mid <> me and exists (select 1 from public.profiles p where p.id = mid)
         and not public.is_blocked(mid, me) then
        insert into public.forum_message_mentions (message_id, mentioned_user_id)
        values (new_id, mid)
        on conflict do nothing;
        if notify then
          insert into public.forum_notifications (recipient_id, actor_id, topic_id, message_id, kind)
          values (mid, me, forum_post.topic_id, new_id, 'mention')
          on conflict (recipient_id, message_id) where kind = 'mention' do nothing;
        end if;
      end if;
    end loop;
  end if;

  if has_here and notify then
    insert into public.forum_notifications (recipient_id, actor_id, topic_id, message_id, kind)
    select distinct r.uid, me, forum_post.topic_id, new_id, 'mention'
    from (
      select fm.user_id as uid from public.forum_messages fm where fm.topic_id = forum_post.topic_id
      union
      select tr.user_id as uid from public.forum_topic_reads tr
       where tr.topic_id = forum_post.topic_id and tr.following
    ) r
    where r.uid <> me
      and not public.is_blocked(r.uid, me)
    on conflict (recipient_id, message_id) where kind = 'mention' do nothing;
  end if;

  return query select new_id, new_at;
end;
$$;

create or replace function public.phrase_reactions_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare owner uuid;
begin
  if new.reaction not in ('heart', 'like', 'laugh', 'ccru') then
    return new;
  end if;

  select s.user_id into owner from public.phrase_submissions s where s.id = new.submission_id;
  if owner is null or owner = new.user_id then
    return new;
  end if;

  insert into public.phrase_reaction_notifications (recipient_id, actor_id, submission_id, reaction)
  values (owner, new.user_id, new.submission_id, new.reaction)
  on conflict (recipient_id, actor_id, submission_id, reaction)
  do update set read = false, created_at = now()
  where public.phrase_reaction_notifications.created_at < now() - interval '1 day';

  return new;
end;
$$;


-- ---------------------------------------------------------------------
-- 6. Chat (DB-M4)
--
-- chat_send_core now refuses banned and suspended senders itself, so the
-- moderation function's path (chat_send_as) is covered as well as chat_send.
-- chat_precheck runs the cheap checks (account, friendship, block, pace)
-- before the moderation function pays for an AI check, and stops a member
-- once 30 of their messages have been refused in an hour, which also bounds
-- what moderation_events can grow by. Service role only.
-- ---------------------------------------------------------------------

create or replace function public.chat_send_core(me uuid, target uuid, body text, reply_to uuid default null)
returns table (id uuid, created_at timestamptz)
language plpgsql security definer set search_path = public
as $$
declare
  cfg  public.mod_settings;
  chk  record;
  cid  uuid;
  n    integer;
  clean text;
begin
  if me is null then raise exception 'Not signed in'; end if;
  -- chat_send checks this too, but chat_send_as (the moderation function's
  -- path) did not, so a banned member could still send through it
  perform public.account_check(me);
  select s.* into cfg from public.mod_settings s where s.id;

  if not public.are_friends(me, target) then
    raise exception 'You can only message friends';
  end if;
  if public.is_blocked(me, target) then
    raise exception 'You cannot message this member';
  end if;

  cid := public.chat_conversation_with_pair(me, target);

  if reply_to is not null and not exists (
    select 1 from public.messages rm where rm.id = chat_send_core.reply_to and rm.conversation_id = cid
  ) then
    raise exception 'That message is not in this conversation';
  end if;

  clean := btrim(regexp_replace(regexp_replace(coalesce(body, ''),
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
    values (cid, me, clean, reply_to)
    returning messages.id, messages.created_at;
end;
$$;

create index if not exists moderation_events_user_created_idx
  on public.moderation_events (user_id, created_at desc);

create or replace function public.chat_precheck(sender uuid, target uuid)
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  cfg public.mod_settings;
  n   integer;
begin
  if sender is null then raise exception 'Not signed in'; end if;
  perform public.account_check(sender);
  if not public.are_friends(sender, target) then
    raise exception 'You can only message friends';
  end if;
  if public.is_blocked(sender, target) then
    raise exception 'You cannot message this member';
  end if;
  select s.* into cfg from public.mod_settings s where s.id;
  select count(*) into n from public.messages fm
   where fm.sender_id = sender and fm.created_at > now() - interval '1 minute';
  if n >= cfg.per_minute then
    raise exception 'Slow down a moment — too many messages';
  end if;
  select count(*) into n from public.moderation_events me
   where me.user_id = sender and me.created_at > now() - interval '1 hour';
  if n >= 30 then
    raise exception 'Slow down — too many of your messages were stopped in the last hour';
  end if;
end;
$$;

revoke all on function public.chat_precheck(uuid, uuid) from public, anon, authenticated;
grant execute on function public.chat_precheck(uuid, uuid) to service_role;


-- ---------------------------------------------------------------------
-- 7. Per-member storage caps (DB-M5)
--
-- Rows were capped in size but not in number, so one account could fill the
-- database to its quota, which makes the whole project read-only. Checked
-- once per statement, after it, for the members it touched:
--   history_entries   5,000 rows (the calculators keep at most 2,000)
--   presets           100 rows, 20 MB of settings in all
--   history_csv       50 files, 25 MB in all
--   phrase_submissions 100 a day, stamped with the server's time
--   profiles          avatar and banner links up to 2,048 characters, links up to 16 KB
-- An update that does not grow a member's total is never refused, so anyone
-- already past a cap can still edit and delete.
-- ---------------------------------------------------------------------

create or replace function public.storage_caps()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  over    record;
  over_id uuid;
begin
  if tg_table_name = 'history_entries' then
    select t.user_id into over
    from (select distinct a.user_id from added a) t
    where (select count(*) from public.history_entries h where h.user_id = t.user_id) > 5000
    limit 1;
    if found then raise exception 'Too much saved history: 5,000 phrases at most'; end if;

  elsif tg_table_name in ('presets', 'history_csv') then
    -- "removed" exists only for an update; plpgsql prepares each statement
    -- when it first runs, so the insert branch never refers to it
    if tg_op = 'INSERT' then
      execute format(
        'select t.user_id from (select distinct a.user_id from added a) t
          where (select count(*) from public.%1$I x where x.user_id = t.user_id) > %2$s
             or (select sum(length(x.%3$I)) from public.%1$I x where x.user_id = t.user_id) > %4$s
          limit 1',
        tg_table_name, case tg_table_name when 'presets' then 100 else 50 end,
        case tg_table_name when 'presets' then 'settings' else 'csv' end,
        case tg_table_name when 'presets' then 20000000 else 25000000 end) into over_id;
    else
      execute format(
        'select t.user_id
          from (select a.user_id, sum(length(a.%3$I)) as grew from added a group by a.user_id) t
          left join (select r.user_id, sum(length(r.%3$I)) as was from removed r group by r.user_id) o
            on o.user_id = t.user_id
          where t.grew > coalesce(o.was, 0)
            and (select sum(length(x.%3$I)) from public.%1$I x where x.user_id = t.user_id) > %4$s
          limit 1',
        tg_table_name, null,
        case tg_table_name when 'presets' then 'settings' else 'csv' end,
        case tg_table_name when 'presets' then 20000000 else 25000000 end) into over_id;
    end if;
    if over_id is not null then
      if tg_table_name = 'presets' then
        raise exception 'Too many saved presets: 100, and 20 MB, at most';
      else
        raise exception 'Too many saved CSV files: 50, and 25 MB, at most';
      end if;
    end if;

  elsif tg_table_name = 'phrase_submissions' then
    select t.user_id into over
    from (select distinct a.user_id from added a) t
    where (select count(*) from public.phrase_submissions s
            where s.user_id = t.user_id and s.created_at > now() - interval '1 day') > 100
    limit 1;
    if found then raise exception 'That is a lot of phrases for one day - publish more tomorrow'; end if;
  end if;
  return null;
end;
$$;

-- Members' own created_at is replaced by the server's on phrase_submissions,
-- so the daily count above cannot be dodged by back-dating.
create or replace function public.phrase_submissions_stamp()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(auth.role(), '') in ('anon', 'authenticated') then
    new.created_at := now();
  end if;
  return new;
end;
$$;

revoke all on function public.storage_caps() from public, anon, authenticated;
revoke all on function public.phrase_submissions_stamp() from public, anon, authenticated;

drop trigger if exists phrase_submissions_stamp on public.phrase_submissions;
create trigger phrase_submissions_stamp before insert on public.phrase_submissions
  for each row execute function public.phrase_submissions_stamp();

drop trigger if exists storage_caps_insert on public.history_entries;
create trigger storage_caps_insert after insert on public.history_entries
  referencing new table as added for each statement execute function public.storage_caps();

drop trigger if exists storage_caps_insert on public.phrase_submissions;
create trigger storage_caps_insert after insert on public.phrase_submissions
  referencing new table as added for each statement execute function public.storage_caps();

drop trigger if exists storage_caps_insert on public.presets;
create trigger storage_caps_insert after insert on public.presets
  referencing new table as added for each statement execute function public.storage_caps();
drop trigger if exists storage_caps_update on public.presets;
create trigger storage_caps_update after update on public.presets
  referencing old table as removed new table as added for each statement execute function public.storage_caps();

drop trigger if exists storage_caps_insert on public.history_csv;
create trigger storage_caps_insert after insert on public.history_csv
  referencing new table as added for each statement execute function public.storage_caps();
drop trigger if exists storage_caps_update on public.history_csv;
create trigger storage_caps_update after update on public.history_csv
  referencing old table as removed new table as added for each statement execute function public.storage_caps();

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_avatar_url_len') then
    alter table public.profiles add constraint profiles_avatar_url_len
      check (avatar_url is null or char_length(avatar_url) <= 2048) not valid;
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'banner_url')
     and not exists (select 1 from pg_constraint where conname = 'profiles_banner_url_len') then
    alter table public.profiles add constraint profiles_banner_url_len
      check (banner_url is null or char_length(banner_url) <= 2048) not valid;
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'links')
     and not exists (select 1 from pg_constraint where conname = 'profiles_links_size') then
    alter table public.profiles add constraint profiles_links_size
      check (octet_length(links::text) <= 16384) not valid;
  end if;
end $$;


-- ---------------------------------------------------------------------
-- 8. Internal functions closed to members again (DB-C2)
--
-- These are only called from SECURITY DEFINER functions and from the
-- moderation function (service role), which keep working. They were revoked
-- from anon and authenticated before; now from PUBLIC as well.
-- ---------------------------------------------------------------------

do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in ('chat_send_as', 'chat_send_core', 'chat_conversation_with_pair', 'admin_log',
                        'admin_require', 'friend_state', 'friend_mutual_count', 'friend_can_request',
                        'mod_check', 'mod_norm_words', 'mod_norm_tight', 'profiles_guard_privileged',
                        'phrase_reactions_enqueue')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', r.sig);
    execute format('grant execute on function %s to service_role', r.sig);
  end loop;
end $$;

notify pgrst, 'reload schema';
