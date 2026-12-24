-- =====================================================================
-- Security check, 23 Dec 2026: the gaps it found in the database, closed.
--
-- A signed-in member's browser talks to this database directly, so whatever
-- an account may write can also be written by hand, without the site's
-- forms. Each of these is refused in the database itself now.
--
-- What members could write that they should not
--   1. reports and blocks took rows straight from members. The site files
--      both through member_report and member_block, which check them, copy
--      the reported message themselves and end the friendship. A row written
--      by hand could quote somebody as saying anything at all, look settled
--      by an administrator, and carry any date, which got it past the limit
--      of 20 an hour.
--   2. contact_messages had no limit: one account could bury the real
--      messages to the admins. Five an hour and twenty a day now; the date
--      and "handled" are the database's own to set.
--   3. headline_notes_guard read a note's words and not the headline the note
--      says it is on, which every visitor sees. It meets the rule on hateful
--      language now, read as Movies reads it (movie_words_check). Only that
--      rule: real headlines swear, name websites and report crimes.
--
-- Sync
--   4. Comments written and deleted again, reposts and quotes rang the bell
--      of a post's author as often as somebody liked: 300 notices in a
--      second. One member now rings another's bell 20 times an hour and
--      everybody's together 200, and a block takes that member's notices out
--      of the list and the count.
--   5. Reposts had no limit and Sync goes by the newest repost, so one
--      member could fill it for everybody with old posts. 10 an hour and 40
--      a day, counted in the log Movies keeps (movie_pace), which taking the
--      repost back does not empty.
--   6. A comment stayed up for everybody but the person it was about once the
--      two had blocked each other, and that person could no longer remove
--      it. It shows to nobody while the block stands.
--   7. An administrator could not take down a comment, a repost or a
--      reaction, nor a post's author a reaction. They can.
--   8. A reaction could be a sentence in boxed letters, past the chat rules.
--      It is one emoji now. Reactions that are there already stay.
--   9. A tag in a private member's post rang somebody who could neither open
--      the post nor report it. It rings nobody.
--
-- The rest
--  10. The all-time history a member can switch on had no end, and room in
--      the database is shared. It stops growing at 20,000 phrases or five
--      million characters. Nothing in it is taken out.
--  11. A member whose post was reported could change it and have a second
--      account report the harmless version: the Admin page showed that one
--      alone. It shows every version that was reported.
--  12. One member could file reports until the real ones, those about a child
--      among them, no longer fitted on the Admin page, and banning them did
--      not clear it. Nobody can have more than 20 waiting of each kind now,
--      and in both lists of reported words each member's first five come
--      before anybody's sixth, and everybody's before a banned member's.
--  13. In Movies "what's your age", "what's app me" and an e-mail address with
--      a space in it got past the chat rules. They do not.
--  14. The source of a segment could be a site nobody has, named with a phone
--      number or an insult, and that name is printed on the film. It is read
--      like any other words.
--
-- And two smaller things
--  15. Sharing a project in Discover reads both kinds of answer that
--      project_submit can give.
--  16. "Who saw this" under a story was empty for everybody but
--      administrators, since 20261220230812_story_hearts.sql.
--
-- The chat rules themselves
--  17. Two rules about ages. They are not in this copy: every site keeps its own
--      rules, in public.mod_rules.
--  18. The time it took to read a text grew with the square of its length: five
--      seconds for 10,000 letters on the copy. Posts, comments and notes on
--      headlines were read before they were measured, so one member sending a
--      few very long ones could have held the site up for everybody. Reading
--      takes a moment now and says the same, and those three are measured first.
--
--  19. The rules for phone numbers, postcodes and addresses. Not in this copy
--      either.
--
-- No member's row is changed or deleted: six of the chat rules are respelled and
-- three are new (17, 19), and that is all. The site works with or without this, so it
-- can be run before or after the code goes live. Safe to run more than once
-- (20261223120000_movie_store.sql is not any more: it meets the functions in 11
-- to 14, says so and changes nothing). Undo: the end of this file.
-- =====================================================================

-- wait five seconds at most for a lock somebody else has: then it stops with
-- nothing changed, and can be run again
set local lock_timeout = '5s';

-- what this leans on must be live, with these arguments
do $$
declare
  f text;
begin
  foreach f in array array[
    'public.member_block(uuid)',
    'public.member_report(uuid,text,text,uuid,text,uuid,uuid)',
    'public.movie_words_check(text,text[])',
    'public.movie_pace(uuid,text,integer,integer)',
    'public.mod_check(text)',
    'public.mod_check_except(text,text[])',
    'public.member_content_visible(uuid,boolean)',
    'public.member_in_good_standing(uuid)',
    'public.is_admin(uuid)'
  ] loop
    if to_regprocedure(f) is null then
      raise exception 'This needs % and it is not there. Nothing was changed.', f;
    end if;
    -- 1 leaves these two as the only way in: they must run as their owner
    if f ~ 'member_(block|report)' and not (select p.prosecdef from pg_proc p where p.oid = to_regprocedure(f)) then
      raise exception '% does not run as its owner, so members could not block or report any more. Nothing was changed.', f;
    end if;
  end loop;
end $$;

-- the functions replaced below must be the versions this was written from
-- (the first md5 of each) or already the ones in this file (the second: work
-- it out again if you edit one, from what is between its $$ marks). Line
-- endings are left out of it.
do $$
declare
  want constant jsonb := '{"public.headline_notes_guard()": ["55fd0ae24da322b75ec9437f6b212c61", "9c5605d018d05f1e3d5caa69672bcde3"], "cyphers_internal.record_member_activity()": ["13b943fab91dd036edabe832757b6d92", "29e39fb968bed963ccd2048af1c3e940"], "cyphers_internal.reply_notice()": ["9edd09c33ea140aac44e24e7bc88fee9", "c095b0a9be79870b91e29bef0af599dd"], "public.social_notifications_list(integer)": ["941c7c04c17a140090a22f9cae6be7ed", "e0b6f796458e9459cafe3402325693b0"], "public.social_unread_count()": ["861a014dc7f83c119a0a4a0f6f021513", "99e661d2492c172e7ab6bbfcae5dff87"], "cyphers_internal.guard_sync_member()": ["e51b729c103483f4353ebb538f96d1fa", "c7267709047d5e0901ae7efaf51e282a"], "cyphers_internal.sync_mention_notice()": ["bc389ad9e96ed0461096667a625ad3c1", "e5b18a631f3aebdfb8d2416bc72ddc96"], "public.capture_history_archive()": ["e3c35cc7f33827de286de1816b1f3669", "bfe312a4b3ad0515096ed1c36a54f535"], "project_private.submit(jsonb,jsonb)": ["aaa381a52bf6f086a8cfeb1a2f8e12ad", "ec7a4845d781d29bba16b12c537888a0"], "story_activity.viewers(uuid)": ["b3cd6614ef2c3618508036abff360181", "3a76daaf8bf1c1f8aca7095b6d976dc1"], "public.admin_content_queue(integer)": ["745c1c26d12e9640c38d316514ebc489", "f407d8de753643c2d491f7af65da861e"], "public.admin_movie_queue(integer)": ["e0253a46ace6beabf38d669afc03d769", "8ffc263a82d28a2f65d98dce3e5143f7"], "public.movie_words_check(text,text[])": ["02a3ba265e5a3b2f876310b36a1585da", "48180159401f10d838d63c281b5b6606"], "public.movie_segments_guard()": ["38cd779496a8dadb2cc1946a4a09c9a5", "a158b5221b5cf3194f5dc501b5207150"], "cyphers_internal.check_sync_text()": ["8e59f91c6631df48f80aea25db07c988", "3f3f8db6cc3a314b604535504636f729"], "public.posts_guard()": ["66762d23101fe4f81e394e38e9d95d94", "d3f7308e9752acc974416809252cfab5"], "public.mod_norm_words(text)": ["fbf7d1947c3a8146b4cd546faf38ecdb", "10a55bb03adf747d5d77ea064238188c"]}';
  r record;
  h text;
begin
  for r in select key as f, value as either from jsonb_each(want) loop
    select md5(replace(replace(replace(p.prosrc, chr(13), ''), 'YOUR-PROJECT-REF', ''), 'YOUR-SITE.example', '')) into h from pg_proc p where p.oid = to_regprocedure(r.f);
    if h is null or not (r.either ? h) then
      raise exception '% is not the version this was written from. Nothing was changed.', r.f;
    end if;
  end loop;
end $$;


-- ---------------------------------------------------------------------
-- 1. Reports and blocks go through their functions
-- ---------------------------------------------------------------------

revoke insert on public.reports from anon, authenticated;
drop policy if exists reports_insert_own on public.reports;
revoke insert on public.blocks from anon, authenticated;
drop policy if exists blocks_insert_own on public.blocks;


-- ---------------------------------------------------------------------
-- 2. A limit on messages to the admins
-- ---------------------------------------------------------------------

create or replace function public.contact_messages_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  -- members only: the SQL editor and service jobs may backfill
  if coalesce(auth.role(), '') <> 'authenticated' then return new; end if;
  new.created_at := now();
  new.handled := false;

  -- one at a time for each member, or several sent at once would all count the same
  perform pg_advisory_xact_lock(hashtextextended('contact_messages:' || new.user_id::text, 0));
  select count(*) into n from public.contact_messages c
   where c.user_id = new.user_id and c.created_at > now() - interval '1 hour';
  if n >= 5 then raise exception 'That is a lot of messages in an hour — we have them, try again later'; end if;
  select count(*) into n from public.contact_messages c
   where c.user_id = new.user_id and c.created_at > now() - interval '1 day';
  if n >= 20 then raise exception 'That is a lot of messages for one day — we have them, try again tomorrow'; end if;
  return new;
end;
$$;
revoke all on function public.contact_messages_guard() from public, anon, authenticated;

create index if not exists contact_messages_by_member_recent on public.contact_messages (user_id, created_at desc);
drop trigger if exists contact_messages_guard on public.contact_messages;
create trigger contact_messages_guard before insert on public.contact_messages
  for each row execute function public.contact_messages_guard();


-- ---------------------------------------------------------------------
-- 3. The headline on a note is read too (20261214040000's guard, with one
--    check added at the top)
-- ---------------------------------------------------------------------

create or replace function public.headline_notes_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  chk record;
  n   integer;
begin
  -- members only: the SQL editor and service jobs may backfill
  if coalesce(auth.role(), '') <> 'authenticated' then return new; end if;

  -- longer than the table takes: refused before any of it is read
  if char_length(new.headline) > 300 or char_length(new.body) > 500
     or char_length(new.phrase) > 200 or char_length(new.cipher) > 60 then
    raise exception 'That note is too long';
  end if;

  -- the browser says which headline a note is on, and every visitor reads it
  select * into chk from public.movie_words_check(new.headline, array['hate']);
  if not chk.ok then raise exception 'Not noted — %', coalesce(chk.note, 'the headline broke a chat rule'); end if;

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


-- ---------------------------------------------------------------------
-- 4. A bell one member cannot flood
-- ---------------------------------------------------------------------

create index if not exists social_notifications_by_actor on public.social_notifications (actor_id, created_at) where actor_id is not null;

-- volatile, so that a hundred comments in one statement are counted as they come
create or replace function cyphers_internal.bell_full(sender uuid, recipient uuid)
returns boolean
language sql
volatile
security definer
set search_path = ''
as $$
  select (select count(*) from public.social_notifications n
           where n.actor_id = sender and n.user_id = recipient and starts_with(n.kind, 'sync_') and n.created_at > now() - interval '1 hour') >= 20
      or (select count(*) from public.social_notifications n
           where n.actor_id = sender and starts_with(n.kind, 'sync_') and n.created_at > now() - interval '1 hour') >= 200;
$$;
revoke all on function cyphers_internal.bell_full(uuid, uuid) from public, anon, authenticated;

create or replace function cyphers_internal.record_member_activity()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare recipient uuid; action text; other_member uuid;
begin
 if tg_table_name='projects' then
   insert into public.social_notifications(user_id,project_id,kind) values(new.submitter_id,new.id,'project_submitted');
 elsif tg_table_name='streams' then
   insert into public.social_notifications(user_id,stream_id,kind) values(new.host_id,new.id,'stream_submitted');
 elsif tg_table_name='friendships' then
   other_member:=case when new.requested_by=new.user_a then new.user_b else new.user_a end;
   if tg_op='INSERT' and new.status='pending' then
     -- Pending requests already have their own badge and controls.
     insert into public.social_notifications(user_id,actor_id,kind,read_at)
       values(other_member,new.requested_by,'friend_received',now()),(new.requested_by,other_member,'friend_sent',now());
   elsif tg_op='UPDATE' and old.status='pending' and new.status::text in ('accepted','friends') then
     insert into public.social_notifications(user_id,actor_id,kind,read_at)
       values(new.requested_by,other_member,'friend_accepted',null),(other_member,new.requested_by,'friend_accepted',now());
   end if;
 else
   if auth.uid() is distinct from new.user_id then raise exception 'Sign in to interact.'; end if;
   select user_id into recipient from public.posts where id=new.post_id;
   if recipient is null or recipient=new.user_id then return new; end if;
   if tg_table_name='sync_comments' then action:='sync_comment';
   elsif tg_table_name='sync_likes' then action:='sync_like';
   elsif new.quote_id is null then action:='sync_repost';
   else action:='sync_quote';end if;
   if cyphers_internal.bell_full(new.user_id,recipient) then return new; end if;
   -- Avoid bell spam when a member toggles a reaction or share.
   if action in ('sync_like','sync_repost','sync_quote') and exists(
     select from public.social_notifications n where n.post_id=new.post_id and n.actor_id=new.user_id
     and n.kind=action and n.created_at>now()-interval '1 hour') then return new; end if;
   insert into public.social_notifications(user_id,actor_id,kind,post_id,detail)
     values(recipient,new.user_id,action,new.post_id,new.post_id::text);
 end if;
 return new;
end $$;

create or replace function cyphers_internal.reply_notice()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
 insert into public.social_notifications(user_id,actor_id,kind,post_id,detail)
 select c.user_id,new.user_id,'sync_reply',new.post_id,new.post_id::text
 from public.sync_comments c where c.id=new.reply_to and c.post_id=new.post_id
 and c.user_id<>new.user_id and new.user_id=auth.uid()
 and not cyphers_internal.bell_full(new.user_id,c.user_id);
 return new;
end $$;

create or replace function public.social_notifications_list(lim integer DEFAULT 50)
returns TABLE(id uuid, kind text, project_id uuid, project_title text, actor_id uuid, actor_name text, actor_avatar text, detail text, read_at timestamp with time zone, created_at timestamp with time zone, stream_id uuid, stream_title text)
language sql
stable security definer
set search_path to 'public'
as $$
  select n.id, n.kind, n.project_id, p.title, n.actor_id, ac.display_name, ac.avatar, n.detail, n.read_at, n.created_at,
         n.stream_id, s.title
    from public.social_notifications n
    left join public.projects p on p.id = n.project_id
    left join public.streams s on s.id = n.stream_id
    left join public.member_cards ac on ac.id = n.actor_id
   where n.user_id = (select auth.uid())
     and not exists (select 1 from public.blocks b
        where (b.blocker_id = n.user_id and b.blocked_id = n.actor_id) or (b.blocker_id = n.actor_id and b.blocked_id = n.user_id))
   order by n.created_at desc
   limit least(greatest(coalesce(lim, 50), 1), 100);
$$;

create or replace function public.social_unread_count()
returns integer
language sql
stable security definer
set search_path to 'public'
as $$
  select count(*)::integer from public.social_notifications n
   where n.user_id = (select auth.uid()) and n.read_at is null
     and not exists (select 1 from public.blocks b
        where (b.blocker_id = n.user_id and b.blocked_id = n.actor_id) or (b.blocker_id = n.actor_id and b.blocked_id = n.user_id));
$$;


-- ---------------------------------------------------------------------
-- 5. A pace for reposts and quotes
-- ---------------------------------------------------------------------

alter table public.movie_post_log drop constraint if exists movie_post_log_what_check;
alter table public.movie_post_log add constraint movie_post_log_what_check check (what in ('films', 'segments', 'comments', 'reposts'));

create or replace function cyphers_internal.guard_sync_member()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  if auth.uid() is distinct from new.user_id then raise exception 'Sign in to interact.'; end if;
  perform public.account_check(new.user_id);
  if tg_table_name = 'sync_shares' then perform public.movie_pace(new.user_id, 'reposts', 10, 40); end if;
  return new;
end $$;


-- ---------------------------------------------------------------------
-- 6 and 7. Comments and blocks; what administrators and a post's author may
--    take down
-- ---------------------------------------------------------------------

create or replace function cyphers_internal.comment_stands(post uuid, writer uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1 from public.posts p
      join public.blocks b on (b.blocker_id = p.user_id and b.blocked_id = writer) or (b.blocker_id = writer and b.blocked_id = p.user_id)
     where p.id = post);
$$;
revoke all on function cyphers_internal.comment_stands(uuid, uuid) from public, anon, authenticated;
-- the policy below asks it as the member who is reading; members cannot reach the schema themselves
grant execute on function cyphers_internal.comment_stands(uuid, uuid) to authenticated;

alter policy read_comments on public.sync_comments using (
  public.member_content_visible(user_id, false)
  and exists (select 1 from public.posts p where p.id = post_id)
  and cyphers_internal.comment_stands(post_id, user_id));
alter policy remove_comment on public.sync_comments using (
  user_id = (select auth.uid())
  or (select public.is_admin())
  or exists (select 1 from public.posts p where p.id = post_id and p.user_id = (select auth.uid())));
alter policy undo_share on public.sync_shares using (user_id = (select auth.uid()) or (select public.is_admin()));
alter policy remove_emoji on public.sync_emoji using (
  user_id = (select auth.uid())
  or (select public.is_admin())
  or exists (select 1 from public.posts p where p.id = post_id and p.user_id = (select auth.uid())));


-- ---------------------------------------------------------------------
-- 8. A reaction is one emoji: a key cap, a flag, or up to eight pictures
--    joined into one, each with at most a skin tone. Every emoji the site
--    offers (src/lib/community/emoji.json) is one.
-- ---------------------------------------------------------------------

alter table public.sync_emoji drop constraint if exists sync_emoji_emoji_check;
alter table public.sync_emoji add constraint sync_emoji_emoji_check check (char_length(emoji) between 1 and 32 and emoji collate "C" ~
  U&'^([#*0-9]\FE0F?\20E3|[\+01F1E6-\+01F1FF]{2}|\+01F3F4[\+0E0020-\+0E007F]+|([\00A9\00AE\203C\2049\2122\2139\2194-\2199\21A9\21AA\231A-\23FA\24C2\25AA-\25FE\2600-\27BF\2934\2935\2B05-\2B55\3030\303D\3297\3299\+01F000-\+01F0FF\+01F170\+01F171\+01F17E\+01F17F\+01F18E\+01F191-\+01F19A\+01F201-\+01F251\+01F300-\+01FAFF]\FE0F?[\+01F3FB-\+01F3FF]?\FE0F?)(\200D[\00A9\00AE\203C\2049\2122\2139\2194-\2199\21A9\21AA\231A-\23FA\24C2\25AA-\25FE\2600-\27BF\2934\2935\2B05-\2B55\3030\303D\3297\3299\+01F300-\+01FAFF]\FE0F?[\+01F3FB-\+01F3FF]?\FE0F?){0,7})$') not valid;


-- ---------------------------------------------------------------------
-- 9. A tag nobody can open rings nobody
-- ---------------------------------------------------------------------

create or replace function cyphers_internal.sync_mention_notice()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  tag jsonb;
  recipient uuid;
  label text;
  pos integer;
  stop_at integer := 0;
  prior jsonb := '[]';
  seen uuid[] := '{}';
begin
  if new.user_id is distinct from auth.uid() then raise exception 'Only the author can tag members.'; end if;
  if tg_op='UPDATE' then
    prior := old.mentions;
  end if;
  perform public.account_check(new.user_id);
  for tag in select value from jsonb_array_elements(new.mentions) loop
    recipient := (tag->>'id')::uuid;
    label := tag->>'name';
    pos := (tag->>'start')::integer;
    if recipient is null or label is null or label='' or pos is null or pos<stop_at or pos>1000
      or tag<>jsonb_build_object('id',recipient,'name',label,'start',pos)
      or substring(new.body from pos+1 for length(label)+1) <> '@'||label
      or (pos>0 and substring(new.body from pos for 1) ~ '[[:alnum:]_@]')
      or substring(new.body from pos+length(label)+2 for 1) ~ '[[:alnum:]_]'
    then raise exception 'Check your @mentions and try again.'; end if;
    stop_at := pos+length(label)+1;
    if recipient<>new.user_id and not recipient=any(seen) then
      seen := array_append(seen,recipient);
      if cardinality(seen)>10 then raise exception 'Mention up to 10 members.'; end if;
    end if;
    if prior @> jsonb_build_array(jsonb_build_object('id',recipient,'name',label)) then continue; end if;
    if public.is_blocked(new.user_id,recipient) or not exists (
      select from public.member_cards m where m.id=recipient and lower(m.display_name)=lower(label) and (m.public_profile or m.id=new.user_id)
    ) then raise exception 'That member is unavailable. Review your @mentions.'; end if;
    -- nobody can open a private member's post, so a tag in one rings nobody
    if recipient=new.user_id or not exists (select from public.profiles p where p.id=new.user_id and p.public_profile)
      or exists (select from public.social_notifications
      where post_id=new.id and user_id=recipient and kind='sync_mention') then continue; end if;
    if (select count(*) from public.social_notifications n where n.actor_id=new.user_id
      and n.kind='sync_mention' and n.created_at>now()-interval '24 hours') >= 100
    then raise exception 'Daily mention limit reached.'; end if;
    insert into public.social_notifications(user_id,actor_id,kind,post_id,detail)
      values(recipient,new.user_id,'sync_mention',new.id,new.id::text)
      on conflict (post_id,user_id) where kind='sync_mention' do nothing;
  end loop;
  return new;
end $$;


-- ---------------------------------------------------------------------
-- 10. An end to the all-time history
-- ---------------------------------------------------------------------

create or replace function public.capture_history_archive()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  if tg_table_name = 'history_archives' then
    perform pg_advisory_xact_lock(hashtextextended(new.user_id::text,0));
    insert into public.history_archive_entries(user_id,phrase,saved_at)
    select h.user_id,h.phrase,h.created_at from public.history_entries h
    where h.user_id = new.user_id order by h.position desc
    on conflict do nothing;
  elsif (select count(*) < 20000 and coalesce(sum(length(e.phrase)), 0) < 5000000
           from public.history_archive_entries e where e.user_id = auth.uid()) then
    insert into public.history_archive_entries(user_id,phrase)
    select h.user_id,h.phrase from inserted_history h
    join public.history_archives a using(user_id)
    order by h.position desc on conflict do nothing;
  end if;
  return null;
end;
$$;


-- ---------------------------------------------------------------------
-- 11 and 12. Every version that was reported; a fair turn for everybody who
--     reports, and no more than 20 waiting from one member
-- ---------------------------------------------------------------------

create or replace function cyphers_internal.reports_waiting_cap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  if new.reporter_id is null then return new; end if;   -- a picture the site held back by itself
  -- one at a time for each member, or several sent at once would all count the same
  perform pg_advisory_xact_lock(hashtextextended('reports:' || new.reporter_id::text, 0));
  if tg_table_name = 'reports' then
    select count(*) into n from public.reports r where r.reporter_id = new.reporter_id and r.status in ('open', 'reviewing');
  elsif tg_table_name = 'picture_reviews' then
    select count(*) into n from public.picture_reviews r where r.reporter_id = new.reporter_id and r.source = 'report' and r.status = 'pending';
  elsif tg_table_name = 'project_reports' then
    select count(*) into n from public.project_reports r where r.reporter_id = new.reporter_id and r.resolved_at is null;
  else
    select count(*) into n from public.content_reports r where r.reporter_id = new.reporter_id and r.status = 'pending';
  end if;
  if n >= 20 then raise exception 'We still have twenty reports of yours to read. Send more once we have'; end if;
  return new;
end;
$$;
revoke all on function cyphers_internal.reports_waiting_cap() from public, anon, authenticated;

create or replace trigger reports_waiting_cap before insert on public.reports for each row execute function cyphers_internal.reports_waiting_cap();
create or replace trigger reports_waiting_cap before insert on public.picture_reviews for each row execute function cyphers_internal.reports_waiting_cap();
create or replace trigger reports_waiting_cap before insert on public.project_reports for each row execute function cyphers_internal.reports_waiting_cap();
create or replace trigger reports_waiting_cap before insert on public.content_reports for each row execute function cyphers_internal.reports_waiting_cap();

create or replace function public.admin_content_queue(lim integer DEFAULT 100)
returns TABLE(kind text, target_id uuid, author_id uuid, author_name text, author_status text, snapshot text, still_there boolean, reasons text[], details text[], report_count integer, first_report timestamp with time zone)
language plpgsql
stable security definer
set search_path to 'public'
as $$
begin
  perform public.admin_require();
  return query
  with g as (
    select r.kind as k, r.target_id as t,
           (array_agg(r.author_id order by r.created_at desc))[1] as aid,
           (array_agg(r.author_name order by r.created_at desc))[1] as aname,
           string_agg(distinct r.snapshot, E'\n\n[another version]\n') as snap,
           array_agg(distinct r.reason) as rs,
           array_remove(array_agg(r.detail order by r.created_at), null) as ds,
           count(*)::integer as n,
           min(r.created_at) as first_at,
           bool_or(r.reason = 'minor') as child,
           bool_and(r.late) as late
      from (select x.*, coalesce(w.status = 'banned', false)
                          or row_number() over (partition by x.reporter_id order by x.created_at) > 5 as late
              from public.content_reports x left join public.profiles w on w.id = x.reporter_id
             where x.status = 'pending' and x.kind in ('post', 'note', 'phrase', 'profile')) r
     group by r.kind, r.target_id
  )
  select g.k, g.t, g.aid, g.aname, p.status, g.snap,
         case g.k
           when 'post'   then exists (select 1 from public.posts x where x.id = g.t)
           when 'note'   then exists (select 1 from public.headline_notes x where x.id = g.t)
           when 'phrase' then exists (select 1 from public.phrase_submissions x where x.id = g.t)
           else exists (select 1 from public.profiles x where x.id = g.t)
         end,
         g.rs, g.ds, g.n, g.first_at
    from g
    left join public.profiles p on p.id = g.aid
   order by g.late, g.child desc, g.first_at
   limit least(greatest(coalesce(lim, 100), 1), 200);
end;
$$;

create or replace function public.admin_movie_queue(lim integer DEFAULT 100)
returns TABLE(kind text, target_id uuid, author_id uuid, author_name text, author_status text, snapshot text, still_there boolean, reasons text[], details text[], report_count integer, first_report timestamp with time zone)
language plpgsql
stable security definer
set search_path to 'public'
as $$
begin
  perform public.admin_require();
  return query
  with g as (
    select r.kind as k, r.target_id as t,
           (array_agg(r.author_id order by r.created_at desc))[1] as aid,
           (array_agg(r.author_name order by r.created_at desc))[1] as aname,
           (array_agg(r.snapshot order by r.created_at desc))[1] as snap,
           array_agg(distinct r.reason) as rs,
           array_remove(array_agg(r.detail order by r.created_at), null) as ds,
           count(*)::integer as n,
           min(r.created_at) as first_at,
           bool_or(r.reason = 'minor') as child,
           bool_and(r.late) as late
      from (select x.*, coalesce(w.status = 'banned', false)
                          or row_number() over (partition by x.reporter_id order by x.created_at) > 5 as late
              from public.content_reports x left join public.profiles w on w.id = x.reporter_id
             where x.status = 'pending' and x.kind in ('movie_tape', 'movie_segment', 'movie_comment')) r
     group by r.kind, r.target_id
  )
  select g.k, g.t, g.aid, g.aname, p.status, g.snap,
         case g.k
           when 'movie_tape'    then exists (select 1 from public.movie_tapes x where x.id = g.t)
           when 'movie_segment' then exists (select 1 from public.movie_segments x where x.id = g.t)
           else exists (select 1 from public.movie_comments x where x.id = g.t)
         end,
         g.rs, g.ds, g.n, g.first_at
    from g
    left join public.profiles p on p.id = g.aid
   order by g.late, g.child desc, g.first_at
   limit least(greatest(coalesce(lim, 100), 1), 200);
end;
$$;


-- ---------------------------------------------------------------------
-- 13. The chat rules on Movies: ages, addresses and other apps are read
--     before 's and 're are taken out
-- ---------------------------------------------------------------------

create or replace function public.movie_words_check(body text, cats text[] DEFAULT NULL::text[])
returns TABLE(ok boolean, category text, note text)
language plpgsql
stable security definer
set search_path to 'public'
as $$
declare
  -- words that hold a rude one by accident, beside those in mod_allow
  innocent constant text := '^(pakistan(i|is)?|skyscrapers?|cocoon(s|ed)?|tycoons?|rac?coons?|(wrist|night)watch(es|man|men)?'
                         || '|(salt|melt|at)water|sheila|thorny|prickly|gobbledygook|snigger(s|ed|ing)?|(kino|yama)shita)$';
  t      text := coalesce(body, '');
  w      text;   -- its words, spelled as mod_check spells them
  run    text;   -- the same with nothing between them
  said   text;   -- its words before 's and 're go: "what's your age" is still that question
  odd    text;   -- the same without the innocent ones
  shapes text;   -- the text for the rules on addresses and numbers
  r      record;
begin
  -- "it's hit", "who're" and "who re-cut it" hold no swear word, and the end
  -- of "Ring me!" is not the letter i. Dick Cheney, Philip K. Dick and Van
  -- Dyke are names.
  said := public.mod_norm_words(t);
  t := regexp_replace(t, '[''’](s|re)\M|!+(?![[:alnum:]])', ' ', 'gi');
  t := regexp_replace(t, '\mre-', 're', 'gi');
  t := regexp_replace(t, '\mDick(?= [[:upper:]])|(?<=\m[[:upper:]]\. )Dick\M|\mVan Dyke\M', ' ', 'g');
  w := public.mod_norm_words(t);
  run := replace(w, ' ', '');
  select coalesce(string_agg(x, ' '), '') into odd
    from unnest(string_to_array(w, ' ')) x
   where x !~ innocent and x not in (select a.word from public.mod_allow a);
  -- a full stop with a space after it ends a sentence: it is the dot of an
  -- address only when what follows could end one, or a name@place is there
  shapes := case when body ~ '[[:alnum:]._%+-]@[[:alnum:]]' then body
                 else regexp_replace(coalesce(body, ''), '(\.\s+|\.{2,})(?![\s.]*(com|net|org|co|uk|io|gg|edu|gov)\M)', '; ', 'gi') end;

  for r in
    select mr.* from public.mod_rules mr
     where mr.enabled and (cats is null or mr.category = any (cats))
     -- in mod_check's order, so the reason given is the same one
     order by case mr.category when 'personal' then 0 when 'link' then 1
                               when 'contact' then 2 when 'age' then 3 else 4 end, mr.id
  loop
    if (case r.kind
          when 'word' then w ~ ('(^| )' || r.pattern || '( |$)')
          when 'tight' then (run like '%' || r.pattern || '%'
                             and (odd like '%' || r.pattern || '%'
                                  or w ~ ('(^| )' || array_to_string(string_to_array(r.pattern, null), ' ?') || '(s|es|y|ty|er|ers|ed|ing)?( |$)')))
                        or (r.category in ('contact', 'age') and replace(said, ' ', '') like '%' || r.pattern || '%'
                            and said ~ ('(^| )' || array_to_string(string_to_array(r.pattern, null), ' ?') || '( |$)'))
          else shapes ~* r.pattern
        end) then
      return query select false, r.category, r.note;
      return;
    end if;
  end loop;
  return query select true, null::text, null::text;
end;
$$;


-- ---------------------------------------------------------------------
-- 14. The name of a source is words too
-- ---------------------------------------------------------------------

create or replace function public.movie_segments_guard()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  -- chat apps (the ones the chat rules keep out), shortened links, which hide
  -- where they go, and adult sites, by any name the site answers to
  shut constant text := '(^|\.)(whatsapp\.(com|net)|wa\.me|telegram\.(org|me|dog)|t\.me|signal\.(org|me|group)|discord\.(com|gg)|discordapp\.com|dsc\.gg'
                     || '|snapchat\.com|instagram\.com|instagr\.am|ig\.me|facebook\.com|messenger\.com|fb\.(com|me)|m\.me|tiktok\.com|kik\.(com|me)|wickr\.com'
                     || '|bit\.ly|tinyurl\.com|t\.co|goo\.gl|is\.gd|ow\.ly|buff\.ly|cutt\.ly|rb\.gy|rebrand\.ly|shorturl\.at|tiny\.cc|t\.ly|linktr\.ee'
                     || '|onlyfans\.com|xvideos\.com|xnxx\.com|xhamster\.com|redtube\.com)$|porn';
  chk record;
  t   text;
  n   integer;
begin
  -- members only: the SQL editor and service jobs may backfill
  if coalesce(auth.role(), '') <> 'authenticated' then return new; end if;
  if new.user_id is distinct from auth.uid() then raise exception 'You can only write as yourself'; end if;
  -- far too long to be one: say so before the chat rules read every word of it
  if greatest(char_length(new.title), char_length(new.what), char_length(new.message), char_length(new.source_url)) > 2000 then
    raise exception 'Not added: that is far too long';
  end if;

  -- on a shelf, and it stays there until this is in: movie_tape_remove waits
  if not exists (select 1 from public.movie_stock s where s.wiki = new.wiki) then
    perform 1 from public.movie_tapes m where m.wiki = new.wiki for key share;
    if not found then raise exception 'That film is not on the shelves yet. Put it there first'; end if;
  end if;

  -- the title and what it sells are one line each
  new.title   := btrim(regexp_replace(public.movie_text(new.title), '\s+', ' ', 'g'));
  new.message := btrim(regexp_replace(public.movie_text(new.message), '\s+', ' ', 'g'));
  new.what    := public.movie_text(new.what);
  if new.title is null or new.what is null or new.message is null then raise exception 'Not added: write something in every box'; end if;

  if (select count(*) from public.moderation_events e
       where e.user_id = new.user_id and e.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Slow down: too many of your posts were stopped in the last hour';
  end if;

  foreach t in array array[new.title, new.what, new.message] loop
    select * into chk from public.movie_words_check(t);
    if not chk.ok then raise exception 'Not added: %', coalesce(chk.note, 'it broke a chat rule'); end if;
  end loop;

  -- A source is an address, not words: the name of an article can hold a rude
  -- one (Pakistan Air Force, Dick Tracy). Only the site it is on is looked at.
  if lower(substring(new.source_url from '^https://([^/?#:]+)')) ~ shut then
    raise exception 'Not added: a source cannot be a chat or social app, a shortened link or an adult site';
  end if;

  -- the site's name is printed on the page, so it is words after all: every rule
  -- that is not about links or about rude words, which real names hold (Essex)
  select * into chk from public.movie_words_check(
    regexp_replace(substring(new.source_url from '^https://([^/?#:]+)'), '[.-]+', ' ', 'g'), array['personal', 'contact', 'age', 'hate', 'bullying']);
  if not chk.ok then raise exception 'Not added: that source is not an address we can show'; end if;

  perform public.movie_pace(new.user_id, 'segments', 20, 30);

  select count(*) into n from public.movie_segments s
   where s.user_id = new.user_id and s.wiki = new.wiki;
  if n >= 12 then raise exception 'You have twelve segments on this film already. Take one down to add another'; end if;
  -- the same words again, by anybody, are points for nothing
  if exists (select 1 from public.movie_segments s
              where s.wiki = new.wiki
                and lower(regexp_replace(s.what, '\s+', ' ', 'g')) = lower(regexp_replace(new.what, '\s+', ' ', 'g'))) then
    raise exception 'Not added: that segment is on this film already';
  end if;

  return new;
end;
$$;


-- ---------------------------------------------------------------------
-- 15. Sharing a project (project_submit answers with the new project, or with
--     the project or why not: both are read)
-- ---------------------------------------------------------------------

create or replace function project_private.submit(item jsonb, makers jsonb)
returns uuid
language plpgsql
security definer
set search_path to ''
as $$
declare
 me uuid:=auth.uid(); first_maker jsonb:=makers->0; pid uuid; m jsonb;
 who uuid; label text; link text; job text; piece text; chk record;
 i int:=0; leaders int:=0; answer jsonb;
begin
 if me is null or jsonb_typeof(makers) is distinct from 'array' or jsonb_array_length(makers) not between 1 and 12 then
   raise exception 'Choose between 1 and 12 makers'; end if;
 select to_jsonb(s) into answer from public.project_submit(item->>'title',item->>'url',item->>'category',item->>'description',item->>'cover_url',
   coalesce((first_maker->>'member')::uuid=me,false),(first_maker->>'member')::uuid,first_maker->>'name',first_maker->>'site') s;
 if jsonb_typeof(answer)='object' then
   pid:=(answer->>'made_id')::uuid;
   if pid is null then raise exception '%', coalesce(answer->>'refused','Not shared: please change the wording'); end if;
 else
   pid:=(answer#>>'{}')::uuid;
 end if;
 for m in select value from jsonb_array_elements(makers) loop
   i:=i+1;
   who:=(m->>'member')::uuid;
   label:=nullif(btrim(regexp_replace(m->>'name','[[:space:]]+',' ','g')),'');
   job:=btrim(regexp_replace(coalesce(m->>'role',''),'[[:space:]]+',' ','g'));
   link:=nullif(btrim(m->>'site'),'');
   if char_length(job) not between 1 and 40 then raise exception 'Check the role for maker %',i;end if;
   if lower(job) in ('ceo','chief executive officer') then leaders:=leaders+1; end if;
   if leaders>1 then raise exception 'Choose a single CEO';end if;
   if who is not null then
     label:=null;link:=null;
     if who<>me and (not exists(select from public.profiles p where p.id=who and public.member_in_good_standing(p.id))
        or exists(select from public.blocks b where (b.blocker_id=me and b.blocked_id=who) or (b.blocker_id=who and b.blocked_id=me)))
     then raise exception 'That member cannot be tagged'; end if;
   elsif label is null or length(label)>80 or (link is not null and (length(link)>2048 or link !~ '^https://[A-Za-z0-9-]+([.][A-Za-z0-9-]+)+(:[0-9]{1,5})?([/?#][^[:space:]<>"]*)?$'))
   then raise exception 'Check the name and website of maker %',i;end if;
   foreach piece in array array_remove(array[job,label],null) loop
     select * into chk from public.mod_check(piece);
     if chk.ok is not true then raise exception '%',coalesce(chk.note,'Please revise the credit.');end if;
   end loop;
   if i=1 then
     update public.projects set maker_role=job where id=pid;
   else
     if exists(select from public.projects p where p.id=pid and (p.developer_member_id=who or lower(p.developer_name)=lower(label)))
     then raise exception 'Each maker can only be credited once';end if;
     insert into project_private.makers values(pid,i,who,label,link,job,who is null or who=me);
   end if;
 end loop;
 return pid;
end $$;


-- ---------------------------------------------------------------------
-- 16. Who saw a story (account_active answers only about oneself)
-- ---------------------------------------------------------------------

create or replace function story_activity.viewers(target uuid)
returns jsonb
language sql
stable security definer
set search_path to ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'name',m.display_name,'avatar',m.avatar,'heart',o.heart)
      order by o.heart desc,m.display_name,m.id),'[]'::jsonb)
  from story_activity.opens o join public.stories s on s.id=o.story_id
    join public.member_cards m on m.id=o.viewer_id
  where s.id=target and s.user_id=auth.uid() and public.account_active(auth.uid())
    and s.expires_at>now() and not s.withdrawn and not public.story_held(s.id)
    and public.member_in_good_standing(o.viewer_id) and not public.is_blocked(auth.uid(),o.viewer_id);
$$;


-- ---------------------------------------------------------------------
-- 17. Two rules about ages
-- ---------------------------------------------------------------------

-- Rows of public.mod_rules, which hold what the chat filter looks for. They are not in
-- this copy, on purpose: every site keeps its own rules.


-- ---------------------------------------------------------------------
-- 18. A long text is measured first, and read quickly
-- ---------------------------------------------------------------------

create or replace function public.mod_norm_words(t text)
returns text
language sql
immutable
as $$
  -- A letter written three times or more counts once. One pattern for all of them, '(.)\1{2,}', took a time that
  -- grew with the square of the length: five seconds for ten thousand letters. A pattern for each takes a moment.
  select btrim(regexp_replace(
    regexp_replace(
      regexp_replace(
        regexp_replace(
          regexp_replace(
            regexp_replace(
              translate(lower(coalesce(t, '')), '4310$!@57', 'aeiosiast'),
            '[^a-z0-9]+', ' ', 'g'),
          '(a)aa+|(b)bb+|(c)cc+|(d)dd+|(e)ee+|(f)ff+|(g)gg+|(h)hh+|(i)ii+', '\1\2\3\4\5\6\7\8\9', 'g'),
        '(j)jj+|(k)kk+|(l)ll+|(m)mm+|(n)nn+|(o)oo+|(p)pp+|(q)qq+|(r)rr+', '\1\2\3\4\5\6\7\8\9', 'g'),
      '(s)ss+|(t)tt+|(u)uu+|(v)vv+|(w)ww+|(x)xx+|(y)yy+|(z)zz+|(2)22+', '\1\2\3\4\5\6\7\8\9', 'g'),
    '(6)66+|(8)88+|(9)99+', '\1\2\3', 'g'),
  '\s+', ' ', 'g'));
$$;

create or replace function public.posts_guard()
returns trigger
language plpgsql
security definer
set search_path to 'public'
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
  -- before it is read: longer than the table takes
  if char_length(new.body) > 1000 then
    raise exception 'That post is too long: 1,000 characters at most';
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

create or replace function cyphers_internal.check_sync_text()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare chk record; most integer := case tg_table_name when 'sync_comments' then 500 else 1000 end;
begin
  if new.user_id is distinct from auth.uid() then raise exception 'Only the author can change this.'; end if;
  perform public.account_check(new.user_id);
  if new.body is null then raise exception 'Missing text.'; end if;
  -- before it is read: longer than the table takes
  if char_length(new.body) > most then raise exception 'Too long: % characters at most.', most; end if;
  if new.body !~ '[^[:space:]]' then
    if tg_table_name='sync_comments' then raise exception 'Write a comment.'; end if;
    if new.photo_url is null then raise exception 'Write something or add a photo.'; end if;
  else
    select * into chk from public.mod_check(new.body);
    if not chk.ok then raise exception '%',coalesce(chk.note,'Please revise the wording.'); end if;
  end if;
  if tg_op='UPDATE' then new.edited_at=now(); end if;
  return new;
end $$;


-- ---------------------------------------------------------------------
-- 19. The rules for phone numbers and addresses
-- ---------------------------------------------------------------------

-- Rows of public.mod_rules, which hold what the chat filter looks for. They are not in
-- this copy, on purpose: every site keeps its own rules.

notify pgrst, 'reload schema';


-- ---------------------------------------------------------------------
-- Undo. This opens the gaps again; only for something that turns out to need
-- it. Copy the lines you want without the marks in front.
--
-- grant insert on public.reports, public.blocks to authenticated;
-- create policy reports_insert_own on public.reports for insert to authenticated with check ((select auth.uid()) = reporter_id);
-- create policy blocks_insert_own on public.blocks for insert to authenticated with check ((select auth.uid()) = blocker_id);
-- drop trigger if exists contact_messages_guard on public.contact_messages;
-- drop function if exists public.contact_messages_guard();
-- drop index if exists public.contact_messages_by_member_recent;
-- alter policy read_comments on public.sync_comments using (public.member_content_visible(user_id, false) and exists (select 1 from public.posts p where p.id = post_id));
-- alter policy remove_comment on public.sync_comments using (user_id = auth.uid() or exists (select 1 from public.posts p where p.id = post_id and p.user_id = auth.uid()));
-- alter policy undo_share on public.sync_shares using (user_id = auth.uid());
-- alter policy remove_emoji on public.sync_emoji using (user_id = (select auth.uid()));
-- alter table public.sync_emoji drop constraint sync_emoji_emoji_check;
-- drop index if exists public.social_notifications_by_actor;
-- drop trigger if exists reports_waiting_cap on public.reports;
-- drop trigger if exists reports_waiting_cap on public.picture_reviews;
-- drop trigger if exists reports_waiting_cap on public.project_reports;
-- drop trigger if exists reports_waiting_cap on public.content_reports;
-- alter table public.movie_post_log drop constraint movie_post_log_what_check;   -- its old one, and that of sync_emoji, is in the file that made the table
-- create or replace function public.mod_norm_words(t text) returns text language sql immutable as $$
--   select btrim(regexp_replace(
--     regexp_replace(
--       regexp_replace(
--         translate(lower(coalesce(t, '')), '4310$!@57', 'aeiosiast'),
--       '[^a-z0-9]+', ' ', 'g'),
--     '(.)\1{2,}', '\1', 'g'),
--   '\s+', ' ', 'g'));
-- $$;
--
-- And run these functions again as they stand in the files they were in before:
--   20261214030000  posts_guard
--   20261214040000  headline_notes_guard
--   20261215030000  social_unread_count
--   20261216000000  social_notifications_list
--   20261220170000  guard_sync_member
--   20261220180000  record_member_activity
--   20261220202822  check_sync_text
--   20261220203822  reply_notice
--   20261220205827  submit
--   20261220211429  capture_history_archive
--   20261220230812  viewers
--   20261221193000  sync_mention_notice
--   20261223120000  admin_content_queue, admin_movie_queue, movie_words_check, movie_segments_guard
-- After that bell_full, comment_stands and reports_waiting_cap can be dropped.
-- ---------------------------------------------------------------------
