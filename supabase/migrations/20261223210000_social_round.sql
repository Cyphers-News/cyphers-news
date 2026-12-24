-- =====================================================================
-- Sync, Stories, Lodges and points, 23 Dec 2026.
--
-- What members get
--   * a find from the Log goes on Sync with one press, and a like on it
--     reaches both the member who shared it and the member who found it
--   * a photo as a comment on Sync
--   * a video on Sync, and any link: YouTube, posts from X and others play
--     or show in place, every other site gets a card
--   * comments under a story, shown over its picture
--   * any emoji on a message in Lodges, groups and private chats
--   * photos in Lodges, groups and private chats
--   * points, "Thanks": 100 for a post or a story, 50 for a comment, with a
--     line in the bell
-- What admins get: reports of comments, and videos to look at first.
--
-- How it is kept safe
--   * a browser talks to this database directly, so whatever may be written
--     by hand is checked here, not in the page. Nothing below opens a table
--     for writing: the one new right to write is a comment's photo_url, and a
--     trigger checks it.
--   * chat photos and videos sit in private buckets. A row rule
--     (chat_photo_can_see, clip_can_watch) says who may ask for an address,
--     and the page asks for one that lasts an hour.
--   * only the site's server writes a link's card, a video's row and the
--     pictures, with the service key.
--   * a video by anybody but an administrator waits until one has looked.
--
-- Points: point_awards keeps one row for each thing that earned, because a
-- story is gone after a day and its points are not. Ten posts and stories and
-- twenty comments earn in any 24 hours; the same words twice, a comment of
-- under three letters, a comment on one's own post and a fourth comment in one
-- place on a day earn nothing. Deleting the thing takes its points back,
-- whoever deletes it, except when it went because what it was under went, after
-- having stood there for an hour.
--
-- Safe to run again. Needs 20261223120000 and 20261223180000. The undo is at
-- the end.
-- =====================================================================

begin;

set local lock_timeout = '10s';

-- ---------------------------------------------------------------------
-- 0. Is this the database it was written from?
-- ---------------------------------------------------------------------

do $$
declare
  f text;
begin
  foreach f in array array[
    'public.account_check(uuid)', 'public.account_active(uuid)', 'public.is_admin(uuid)',
    'public.admin_require()', 'public.admin_log(text,uuid,jsonb)',
    'public.mod_check(text)', 'public.movie_words_check(text,text[])',
    'public.movie_pace(uuid,text,integer,integer)',
    'public.member_content_visible(uuid,boolean)', 'public.member_in_good_standing(uuid)',
    'public.is_blocked(uuid,uuid)', 'public.story_can_see(uuid,text)', 'public.story_held(uuid)',
    'public.chat_send(uuid,text,uuid)', 'public.chat_group_send(uuid,text,uuid)',
    'public.forum_post(uuid,text,uuid,uuid[])', 'public.chat_can_read_message(uuid)'
  ] loop
    if to_regprocedure(f) is null then
      raise exception 'This needs % and it is not there. Nothing was changed.', f;
    end if;
  end loop;
end $$;

-- The functions replaced below must be the versions this was written from (the
-- first md5 of each) or already the ones in this file (the second). Line
-- endings are left out of it.
do $$
declare
  want constant jsonb := '{"public.forum_messages_list(uuid,integer)":["efde0a92853c8e240cbc4e6de0b7df32","632c64ec941f1637476fa617d95582d1"],
    "cyphers_internal.check_sync_text()":["3f3f8db6cc3a314b604535504636f729","506499789b856590efd25db1fff2eeaa"],
    "public.avatars_room_for(text)":["7d27fccf912745dc9c37e9a49bc65881","9e74b6376f1d63bbf0cd67f6bf7e21a7"],
    "public.avatars_room_for_member(uuid,text)":["303056ac67b1a11400c9cb08de518844","826c66700e5661001bf4648e3964c9f3"],
    "cyphers_internal.bell_full(uuid,uuid)":["46daaa7178c519ec63f43c8862b253de","8d40a7f3dd441b89edfd83ebdb75cc22"],
    "public.social_notifications_list(integer)":["e0b6f796458e9459cafe3402325693b0","70af1ff6c419926d74701cad15532ce4"],
    "public.social_unread_count()":["99e661d2492c172e7ab6bbfcae5dff87","4d8802ebd44c65235c66c31afeb7ae9a"],
    "public.points_of(uuid)":["077e388ff88c5c38116824f080d6e1d7","053e729ab073fa3247b358410cdd1cb2"],
    "public.leaderboard_top_page(integer,jsonb)":["6c76f2e3d13f963309277f66475a9517","ff6ce7acdf39bcfc5e1e53ed207ca377"],
    "public.member_profile(uuid)":["dc9f112b0934ffc844ac2aaf0d01a4f4","3fbbca8f5c44557c62672af281d95ace"],
    "public.content_report(text,uuid,text,text)":["59d0d1456d742c21cf41a1d1a0dee45d","d44dd93564761417b2cfc958d87297b0"],
    "public.admin_content_decide(text,uuid,text)":["aa62a7d1fe4e44f539f7a945c4457330","497ef7248754c40215e9bd22bdfdf81c"],
    "public.report_ping_queue()":["d24427a1c138e963fc1f5513d4136e61","2dd40e6d4e34debb0ff5dab65f469e8d"],
    "public.movie_tape_add(uuid,jsonb)":["b5fe5ecbe22a833b8b3d60af9a2334ee","9afcd301883079af1bedd4a56a5aee1a"],
    "public.pictures_orphan_list(integer)":["9ac2a5dec605733ab9927dbd491b72ad","b333f90958a6c1987b759cbcb8047bcb"]}';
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
-- 1. What a Sync post can carry besides words and a photo
-- ---------------------------------------------------------------------

-- members have no right to write this column: sync_post() sets it
alter table public.posts add column if not exists extra boolean not null default false;
alter table public.posts drop constraint if exists posts_not_empty;
alter table public.posts add constraint posts_not_empty
  check (char_length(btrim(body)) > 0 or photo_url is not null or extra);
-- A photo's address in one plain spelling. "./" or "%2E" in it shows the same picture in a browser, but reads as
-- another file to the nightly clean-up, which would throw the picture away with reports about it still open.
alter table public.posts drop constraint if exists posts_photo_plain;
alter table public.posts add constraint posts_photo_plain check (photo_url is null
  or photo_url ~ '^https://[^/?#]+/storage/v1/object/public/avatars/[0-9a-f-]{36}(/[A-Za-z0-9_-]+)?/[A-Za-z0-9_-][A-Za-z0-9._-]*([?#].*)?$') not valid;

-- one row for each address: written by the site's server from what the page says about itself
create table if not exists public.link_cards (
  url      text primary key,
  kind     text not null,
  ref      text,
  site     text not null,
  title    text,
  words    text,
  author   text,
  handle   text,
  picture  text,
  made_at  timestamptz not null default now(),
  constraint link_cards_url check (char_length(url) <= 500 and url ~ '^https://[^[:space:]<>"\\]+$'),
  constraint link_cards_kind check (kind in ('youtube', 'tweet', 'tiktok', 'instagram', 'vimeo', 'spotify', 'soundcloud', 'page')),
  -- what a player's address is built from: never anything but these shapes
  constraint link_cards_ref_there check ((kind = 'page') = (ref is null)),
  constraint link_cards_ref check (ref is null or case kind
    when 'youtube' then ref ~ '^[A-Za-z0-9_-]{11}$'
    when 'tweet' then ref ~ '^[0-9]{1,20}$'
    when 'tiktok' then ref ~ '^[0-9]{5,25}$'
    when 'instagram' then ref ~ '^(p|reel)/[A-Za-z0-9_-]{5,20}$'
    when 'vimeo' then ref ~ '^[0-9]{5,12}$'
    when 'spotify' then ref ~ '^(track|album|playlist|episode|show|artist)/[A-Za-z0-9]{22}$'
    when 'soundcloud' then ref ~ '^[A-Za-z0-9_-]{1,80}/(sets/)?[A-Za-z0-9_-]{1,120}$'
    else false end),
  constraint link_cards_sizes check (char_length(site) between 1 and 120
    and (title is null or char_length(title) <= 200) and (words is null or char_length(words) <= 600)
    and (author is null or char_length(author) <= 120) and (handle is null or char_length(handle) <= 60)),
  constraint link_cards_picture check (picture is null or picture ~ '^links/[0-9a-f]{64}\.webp$')
);

create table if not exists public.sync_clips (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  path        text not null unique,
  type        text not null,
  bytes       bigint not null,
  seconds     numeric(6, 1),
  width       integer,
  height      integer,
  state       text not null default 'started',
  created_at  timestamptz not null default now(),
  posted_at   timestamptz,                         -- went up on a post, which may be gone again
  decided_at  timestamptz,
  decided_by  uuid references auth.users (id) on delete set null,
  told        boolean not null default false,      -- the administrators were rung about it, which happens once
  constraint sync_clips_path check (path ~ '^[0-9a-f-]{36}/[A-Za-z0-9._-]{1,80}\.(mp4|webm|mov)$' and split_part(path, '/', 1) = user_id::text),
  constraint sync_clips_type check (type in ('video/mp4', 'video/webm', 'video/quicktime')),
  constraint sync_clips_size check (bytes between 1 and 52428800),
  constraint sync_clips_shape check ((seconds is null or seconds between 0 and 600)
    and (width is null or width between 1 and 10000) and (height is null or height between 1 and 10000)),
  constraint sync_clips_state check (state in ('started', 'waiting', 'up', 'refused'))
);
create index if not exists sync_clips_member on public.sync_clips (user_id, created_at desc);
create index if not exists sync_clips_waiting on public.sync_clips (created_at) where state = 'waiting';

create table if not exists public.sync_extras (
  post_id     uuid primary key references public.posts (id) on delete cascade,
  kind        text not null,
  find_id     uuid references public.phrase_submissions (id) on delete set null,
  phrase      text,
  cipher      text,
  value       integer,
  url         text references public.link_cards (url) on delete restrict,
  clip_id     uuid unique references public.sync_clips (id) on delete set null,
  created_at  timestamptz not null default now(),
  constraint sync_extras_kind check (kind in ('find', 'phrase', 'link', 'clip')),
  constraint sync_extras_shape check (
    (kind = 'phrase') = (phrase is not null)
    and (kind = 'link') = (url is not null)
    and (kind = 'find' or find_id is null) and (kind = 'clip' or clip_id is null)
    and (phrase is null or char_length(phrase) between 1 and 500) and (cipher is null or char_length(cipher) <= 60))
);
create index if not exists sync_extras_find on public.sync_extras (find_id) where find_id is not null;
create index if not exists sync_extras_url on public.sync_extras (url) where url is not null;

alter table public.link_cards enable row level security;
alter table public.sync_clips enable row level security;
alter table public.sync_extras enable row level security;
revoke all on public.link_cards, public.sync_clips, public.sync_extras from public, anon, authenticated;
grant all on public.link_cards, public.sync_clips, public.sync_extras to service_role;
-- no rule lets a member at these: sync_extras_of() below reads them, for the posts a member may see

-- a like on a shared find is a heart on the find too. Which hearts came that way:
create table if not exists cyphers_internal.find_hearts (
  post_id  uuid not null,
  user_id  uuid not null references public.profiles (id) on delete cascade,
  find_id  uuid not null references public.phrase_submissions (id) on delete cascade,
  primary key (post_id, user_id)
);
create index if not exists find_hearts_by_find on cyphers_internal.find_hearts (find_id, user_id);
alter table cyphers_internal.find_hearts enable row level security;
revoke all on cyphers_internal.find_hearts from public, anon, authenticated;

-- Everything a post can be, in one press. The rules of posts apply (its
-- triggers run): the account, the words, the photo's address, ten an hour.
create or replace function public.sync_post(
  words text default null, photo text default null, tags jsonb default '[]'::jsonb,
  find uuid default null, card jsonb default null, link text default null, clip uuid default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me     uuid := auth.uid();
  body_  text := btrim(coalesce(words, ''));
  finder uuid;
  what   text;
  chk    record;
  p      text;
  c      text;
  v      integer;
  new_id uuid;
begin
  if me is null then raise exception 'Log in to post.'; end if;
  perform public.account_check(me);
  -- by the tries and not by the posts that are left, or posting and deleting could ring somebody all day;
  -- one at a time for each member, so that "already today" below holds for two at once
  perform public.movie_pace(me, 'posts', 10, 40);
  if num_nonnulls(find, card, link, clip) > 1 then raise exception 'One at a time: a find, a link or a video.'; end if;

  if find is not null then
    what := 'find';
    select s.user_id into finder from public.phrase_submissions s where s.id = find for key share;
    if not found or public.is_blocked(me, finder) then raise exception 'That find is no longer in the Log.'; end if;
    if exists (select 1 from public.sync_extras x join public.posts o on o.id = x.post_id
                where x.find_id = find and o.user_id = me and o.created_at > now() - interval '1 day') then
      raise exception 'You shared that find already today.';
    end if;
  elsif card is not null then
    what := 'phrase';
    if jsonb_typeof(card) <> 'object' or jsonb_typeof(card -> 'phrase') is distinct from 'string' then raise exception 'That find is not right.'; end if;
    p := btrim(regexp_replace(card ->> 'phrase', '[[:space:][:cntrl:]]+', ' ', 'g'));
    c := nullif(btrim(regexp_replace(coalesce(card ->> 'cipher', ''), '[[:space:][:cntrl:]]+', ' ', 'g')), '');
    if char_length(p) not between 1 and 500 or char_length(c) > 60 or p ~ '[<>]' or c ~ '[<>]' then raise exception 'That find is not right.'; end if;
    if jsonb_typeof(card -> 'value') = 'number' and (card ->> 'value') ~ '^[0-9]{1,9}$' then v := (card ->> 'value')::integer; end if;
    foreach p in array array_remove(array[p, c], null) loop
      select * into chk from public.mod_check(p);
      if not chk.ok then raise exception 'Not posted: %', coalesce(chk.note, 'it broke a chat rule'); end if;
    end loop;
    p := btrim(regexp_replace(card ->> 'phrase', '[[:space:][:cntrl:]]+', ' ', 'g'));
  elsif link is not null then
    what := 'link';
    if not exists (select 1 from public.link_cards l where l.url = link) then raise exception 'Paste the link again so we can look at it first.'; end if;
    if exists (select 1 from public.sync_extras x join public.posts o on o.id = x.post_id
                where x.url = link and o.user_id = me and o.created_at > now() - interval '1 day') then
      raise exception 'You shared that link already today.';
    end if;
  elsif clip is not null then
    what := 'clip';
    perform 1 from public.sync_clips k
      where k.id = clip and k.user_id = me and k.state in ('waiting', 'up') for update;
    if not found or exists (select 1 from public.sync_extras x where x.clip_id = clip) then raise exception 'Choose the video again.'; end if;
    if nullif(btrim(photo), '') is null then raise exception 'Choose the video again.'; end if;    -- its first picture, which was checked
  end if;

  insert into public.posts (user_id, body, photo_url, mentions, extra)
  values (me, body_, nullif(btrim(photo), ''), coalesce(tags, '[]'::jsonb), what is not null)
  returning id into new_id;
  if what is not null then
    insert into public.sync_extras (post_id, kind, find_id, phrase, cipher, value, url, clip_id)
    values (new_id, what, find, p, c, v, link, clip);
    if clip is not null then update public.sync_clips k set posted_at = now() where k.id = clip; end if;
  end if;

  -- nobody but a private member can open their posts, so one of those rings nobody (as with tags)
  if finder is not null and finder <> me and exists (select 1 from public.profiles f where f.id = me and f.public_profile)
     and not cyphers_internal.bell_full(me, finder) then
    insert into public.social_notifications (user_id, actor_id, kind, post_id, detail)
    values (finder, me, 'sync_find', new_id, new_id::text);
  end if;
  return new_id;
end $$;
revoke all on function public.sync_post(text, text, jsonb, uuid, jsonb, text, uuid) from public, anon, authenticated;
grant execute on function public.sync_post(text, text, jsonb, uuid, jsonb, text, uuid) to authenticated;

-- What the posts on a page carry, one row for each that carries something:
-- for the posts this member may read (the rule of posts_read), and nobody else.
create or replace function public.sync_extras_of(ids uuid[])
returns table (post_id uuid, kind text, card jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select x.post_id, x.kind,
    case x.kind
      when 'find' then case when s.id is null then null else jsonb_build_object(
        'id', s.id, 'phrase', s.phrase, 'cipher', s.cipher, 'value', s.value, 'tags', coalesce(s.tags, '[]'::jsonb),
        'created_at', s.created_at, 'user_id', s.user_id, 'name', w.display_name, 'avatar', w.avatar) end
      when 'phrase' then jsonb_build_object('phrase', x.phrase, 'cipher', x.cipher, 'value', x.value)
      when 'link' then jsonb_build_object('url', l.url, 'kind', l.kind, 'ref', l.ref, 'site', l.site, 'title', l.title,
        'words', l.words, 'author', l.author, 'handle', l.handle, 'picture', l.picture)
      when 'clip' then case when k.id is null then null else jsonb_build_object(
        'id', k.id, 'path', k.path, 'type', k.type, 'state', k.state, 'seconds', k.seconds, 'width', k.width, 'height', k.height) end
    end
  from public.sync_extras x
  join public.posts p on p.id = x.post_id and public.member_content_visible(p.user_id, true)
  left join public.phrase_submissions s on s.id = x.find_id and public.member_content_visible(s.user_id, false)
  left join public.public_profiles w on w.id = s.user_id
  left join public.link_cards l on l.url = x.url
  left join public.sync_clips k on k.id = x.clip_id
  where auth.uid() is not null and x.post_id = any (ids[1:200])
$$;
revoke all on function public.sync_extras_of(uuid[]) from public, anon, authenticated;
grant execute on function public.sync_extras_of(uuid[]) to authenticated;

-- The site's server puts a card down. A page's own words can be anything, and
-- anybody can have a page: a title, a description or a name with hateful or
-- bullying language is left off, and an address with hateful language refused.
create or replace function public.link_card_put(facts jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r  public.link_cards;
  t  text;
begin
  r := jsonb_populate_record(null::public.link_cards, facts - 'made_at');
  r.made_at := now();
  t := regexp_replace(regexp_replace(r.url, '^https://(www\.)?', ''), '[^[:alnum:]]+', ' ', 'g');
  if not (select c.ok from public.movie_words_check(t, array['hate']) c) then raise exception 'That link cannot be shared here'; end if;
  if r.title is not null and not (select c.ok from public.movie_words_check(r.title, array['hate', 'bullying']) c) then r.title := null; end if;
  if r.words is not null and not (select c.ok from public.movie_words_check(r.words, array['hate', 'bullying']) c) then r.words := null; end if;
  if r.author is not null and not (select c.ok from public.movie_words_check(r.author, array['hate', 'bullying']) c) then r.author := null; r.handle := null; end if;
  insert into public.link_cards select r.*
  on conflict (url) do update set kind = excluded.kind, ref = excluded.ref, site = excluded.site, title = excluded.title,
    words = excluded.words, author = excluded.author, handle = excluded.handle, picture = excluded.picture, made_at = excluded.made_at
  returning * into r;
  return to_jsonb(r);
end $$;
revoke all on function public.link_card_put(jsonb) from public, anon, authenticated;
grant execute on function public.link_card_put(jsonb) to service_role;

-- The picture on a card is the site's own copy of the page's. The server asks
-- before it keeps one: so many an hour and a day for each member, and 5 GB for
-- all of them. A yes counts as one; after a no the card goes without.
create or replace function public.link_picture_room(member uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  held bigint;
begin
  if member is null then return false; end if;
  select coalesce(sum((o.metadata ->> 'size')::bigint), 0) into held
    from storage.objects o where o.bucket_id = 'avatars' and o.name like 'links/%';
  if held > 5368709120 then return false; end if;
  begin
    perform public.movie_pace(member, 'link pictures', 30, 100);
  exception when raise_exception then
    return false;
  end;
  return true;
end $$;
revoke all on function public.link_picture_room(uuid) from public, anon, authenticated;
grant execute on function public.link_picture_room(uuid) to service_role;

-- ---------------------------------------------------------------------
-- 2. Videos
-- ---------------------------------------------------------------------

-- The server asks before it hands out an address to send a video to.
create or replace function public.clip_start(member uuid, kind text, size bigint, secs numeric default null, wide integer default null, high integer default null)
returns table (id uuid, path text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  n     integer;
  tries integer;
  held  bigint;
  ext   text := case kind when 'video/mp4' then 'mp4' when 'video/webm' then 'webm' when 'video/quicktime' then 'mov' end;
  k     public.sync_clips;
begin
  if member is null or not exists (select 1 from public.profiles p where p.id = member) then raise exception 'Log in to share a video'; end if;
  perform public.account_check(member);
  if ext is null then raise exception 'Use an MP4, MOV or WebM video'; end if;
  if size is null or size < 1 or size > 52428800 then raise exception 'Keep the video under 50 MB'; end if;
  if secs is not null and secs > 180 then raise exception 'Keep the video under 3 minutes'; end if;
  perform pg_advisory_xact_lock(hashtext('clips'), hashtext(member::text));
  -- one that was cancelled or cut off on the way was not shared: it counts as a try, not as a video
  select count(*) filter (where c.state <> 'started'), count(*) into n, tries from public.sync_clips c where c.user_id = member and c.created_at > now() - interval '1 day';
  if n >= 6 then raise exception 'Six videos a day at most. Try again tomorrow'; end if;
  if tries >= 15 then raise exception 'That is a lot of videos that did not arrive. Try again tomorrow'; end if;
  select coalesce(sum(c.bytes), 0) into held from public.sync_clips c where c.user_id = member and c.state <> 'refused';
  if held + size > 1073741824 then raise exception 'You have a gigabyte of videos up already. Delete an old one first'; end if;
  -- the whole site's, so that nobody's bill can run away
  select coalesce(sum((o.metadata ->> 'size')::bigint), 0) into held from storage.objects o where o.bucket_id = 'clips';
  if held + size > 32212254720 then raise exception 'Videos are full for now. Try again later'; end if;
  insert into public.sync_clips (user_id, path, type, bytes, seconds, width, height)
  values (member, member::text || '/clip-' || replace(gen_random_uuid()::text, '-', '') || '.' || ext, kind, size,
          least(greatest(secs, 0), 600)::numeric(6, 1), nullif(least(greatest(wide, 0), 10000), 0), nullif(least(greatest(high, 0), 10000), 0))
  returning * into k;
  return query select k.id, k.path;
end $$;
revoke all on function public.clip_start(uuid, text, bigint, numeric, integer, integer) from public, anon, authenticated;
grant execute on function public.clip_start(uuid, text, bigint, numeric, integer, integer) to service_role;

-- The video has arrived and the server has read its first bytes.
create or replace function public.clip_ready(clip uuid, member uuid, size bigint)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  k public.sync_clips;
begin
  perform public.account_check(member);
  select * into k from public.sync_clips c where c.id = clip and c.user_id = member for update;
  if not found then raise exception 'Choose the video again'; end if;
  if k.state <> 'started' then return k.state; end if;
  if size is null or size < 1 or size > 52428800 then raise exception 'Keep the video under 50 MB'; end if;
  update public.sync_clips c set bytes = size,
         state = case when public.is_admin(member) then 'up' else 'waiting' end,
         decided_at = case when public.is_admin(member) then now() end,
         decided_by = case when public.is_admin(member) then member end
   where c.id = clip returning * into k;
  return k.state;
end $$;
revoke all on function public.clip_ready(uuid, uuid, bigint) from public, anon, authenticated;
grant execute on function public.clip_ready(uuid, uuid, bigint) to service_role;

-- Who may open a video's file. Its own member too only while it is on a post.
create or replace function public.clip_can_watch(file text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select public.account_active(auth.uid())) and exists (
    select 1 from public.sync_clips k
     where k.path = file
       and ((select public.is_admin(auth.uid()))
            or (k.state in ('waiting', 'up') and exists (
                  select 1 from public.sync_extras x join public.posts p on p.id = x.post_id
                   where x.clip_id = k.id
                     and (k.user_id = auth.uid() or (k.state = 'up' and public.member_content_visible(p.user_id, true)))))));
$$;
revoke all on function public.clip_can_watch(text) from public, anon, authenticated;
grant execute on function public.clip_can_watch(text) to authenticated, service_role;

-- The videos waiting for a look, the oldest first: also one whose post is gone
-- again.
create or replace function public.admin_clip_queue(lim integer default 50)
returns table (id uuid, path text, type text, bytes bigint, seconds numeric, width integer, height integer, created_at timestamptz,
               post_id uuid, words text, still text, author_id uuid, author_name text, author_status text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.admin_require();
  return query
  select k.id, k.path, k.type, k.bytes, k.seconds, k.width, k.height, k.created_at,
         p.id, p.body, p.photo_url, k.user_id, coalesce(m.username, m.discord_username, 'Member'), m.status
    from public.sync_clips k
    left join public.sync_extras x on x.clip_id = k.id
    left join public.posts p on p.id = x.post_id
    left join public.profiles m on m.id = k.user_id
   where k.state = 'waiting' and k.posted_at is not null
   order by k.created_at
   limit least(greatest(coalesce(lim, 50), 1), 200);
end $$;
revoke all on function public.admin_clip_queue(integer) from public, anon, authenticated;
grant execute on function public.admin_clip_queue(integer) to authenticated;

-- "up" lets everybody play it. "refused" takes the post down with it, and
-- hands back the file for the server to delete.
create or replace function public.admin_clip_decide(clip uuid, decision text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.admin_require();
  k  public.sync_clips;
  o  uuid;
begin
  if decision is null or decision not in ('up', 'refused') then raise exception 'Unknown decision'; end if;
  select * into k from public.sync_clips c where c.id = clip for update;
  if not found or k.state not in ('waiting', 'up') or k.state = decision then raise exception 'Already decided'; end if;
  select x.post_id into o from public.sync_extras x where x.clip_id = clip;
  if o is null and decision = 'up' then raise exception 'Its post has been deleted, so there is nothing to let up. Take it down to delete the file'; end if;
  update public.sync_clips c set state = decision, decided_at = now(), decided_by = me where c.id = clip;
  if k.user_id <> me and o is not null then
    insert into public.social_notifications (user_id, kind, post_id, detail)
    values (k.user_id, case decision when 'up' then 'sync_clip_up' else 'sync_clip_refused' end,
            case decision when 'up' then o end, case decision when 'up' then o::text end);
  end if;
  if decision = 'refused' then
    -- a report about the post is answered by this
    update public.content_reports r set status = 'removed', decided_at = now(), decided_by = me
     where r.kind = 'post' and r.target_id = o and r.status = 'pending';
    delete from public.posts p where p.id = o;
  end if;
  perform public.admin_log('clip:' || decision, k.user_id, jsonb_build_object('clip', k.id, 'seconds', k.seconds, 'bytes', k.bytes));
  return case when decision = 'refused' then k.path end;
end $$;
revoke all on function public.admin_clip_decide(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_clip_decide(uuid, text) to authenticated;

-- ---------------------------------------------------------------------
-- 3. A photo as a comment on Sync
-- ---------------------------------------------------------------------

alter table public.sync_comments add column if not exists photo_url text;
alter table public.sync_comments drop constraint if exists sync_comments_photo_url_check;
alter table public.sync_comments add constraint sync_comments_photo_url_check
  check (photo_url is null or (char_length(photo_url) <= 1024 and photo_url like 'https://%'));
alter table public.sync_comments drop constraint if exists sync_comments_body_check;
alter table public.sync_comments add constraint sync_comments_body_check
  check (length(body) <= 500 and (body ~ '[^[:space:]]' or photo_url is not null));
grant insert (photo_url) on public.sync_comments to authenticated;
create index if not exists sync_comments_photo on public.sync_comments (photo_url) where photo_url is not null;

-- the picture is one this member uploaded for a comment in the last hours, checked by the server on its way in
create or replace function cyphers_internal.check_comment_photo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base constant text := 'https://YOUR-PROJECT-REF.supabase.co/storage/v1/object/public/avatars/';
  file text;
begin
  file := substr(new.photo_url, char_length(base) + 1);
  if left(new.photo_url, char_length(base)) <> base
     or file !~ ('^' || new.user_id::text || '/comments/[A-Za-z0-9._-]+\.webp$')
     or not exists (select 1 from storage.objects o where o.bucket_id = 'avatars' and o.name = file and o.created_at > now() - interval '6 hours') then
    raise exception 'Upload the photo here first.';
  end if;
  if exists (select 1 from public.sync_comments c where c.photo_url = new.photo_url) then raise exception 'That photo is on a comment already.'; end if;
  return new;
end $$;
revoke all on function cyphers_internal.check_comment_photo() from public, anon, authenticated;
drop trigger if exists comment_photo on public.sync_comments;
create trigger comment_photo before insert on public.sync_comments
  for each row when (new.photo_url is not null) execute function cyphers_internal.check_comment_photo();

create or replace function cyphers_internal.check_sync_text()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare chk record; most integer := case tg_table_name when 'sync_comments' then 500 else 1000 end;
begin
  if new.user_id is distinct from auth.uid() then raise exception 'Only the author can change this.'; end if;
  perform public.account_check(new.user_id);
  if new.body is null then raise exception 'Missing text.'; end if;
  -- before it is read: longer than the table takes
  if char_length(new.body) > most then raise exception 'Too long: % characters at most.', most; end if;
  if new.body !~ '[^[:space:]]' then
    if new.photo_url is null and not coalesce((to_jsonb(new) ->> 'extra')::boolean, false) then raise exception 'Write something or add a photo.'; end if;
  else
    select * into chk from public.mod_check(new.body);
    if not chk.ok then raise exception '%',coalesce(chk.note,'Please revise the wording.'); end if;
  end if;
  if tg_op='UPDATE' then new.edited_at=now(); end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 4. Comments under a story
-- ---------------------------------------------------------------------

create table if not exists public.story_comments (
  id          uuid primary key default gen_random_uuid(),
  story_id    uuid not null references public.stories (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  body        text not null,
  created_at  timestamptz not null default now(),
  constraint story_comments_body check (char_length(body) between 1 and 140 and body ~ '[^[:space:]]')
);
create index if not exists story_comments_story on public.story_comments (story_id, created_at);
create index if not exists story_comments_member on public.story_comments (user_id, created_at);
alter table public.story_comments enable row level security;
revoke all on public.story_comments from public, anon, authenticated;
grant all on public.story_comments to service_role;

-- the story, when this member may see it now
create or replace function cyphers_internal.story_open_to_me(story uuid)
returns public.stories
language sql
stable
security definer
set search_path = ''
as $$
  select s from public.stories s
   where s.id = story and s.expires_at > now() and not s.withdrawn
     and public.account_active(auth.uid())
     and public.story_can_see(s.user_id, s.audience)
     and (s.user_id = auth.uid() or not public.story_held(s.id));
$$;
revoke all on function cyphers_internal.story_open_to_me(uuid) from public, anon, authenticated;

-- everybody who can see the story sees these, oldest first, the newest hundred
create or replace function public.story_comments_list(story uuid)
returns table (id uuid, user_id uuid, name text, avatar text, body text, created_at timestamptz, mine boolean, can_remove boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  s  public.stories;
begin
  s := cyphers_internal.story_open_to_me(story);
  if s.id is null then return; end if;
  return query
  select q.id, q.user_id, q.name, q.avatar, q.body, q.created_at, q.user_id = me, q.user_id = me or s.user_id = me or public.is_admin(me)
    from (select c.id, c.user_id, case when seen.named then m.display_name else 'A member' end as name, case when seen.named then m.avatar end as avatar, c.body, c.created_at
            from public.story_comments c
            join public.member_cards m on m.id = c.user_id
            -- a private member goes unnamed, as under posts, films and News
            cross join lateral (select m.public_profile or c.user_id = me as named) seen
           where c.story_id = s.id
             and public.member_in_good_standing(c.user_id)
             and not public.is_blocked(me, c.user_id)
             and not public.is_blocked(s.user_id, c.user_id)
           order by c.created_at desc
           limit 100) q
   order by q.created_at;
end $$;
revoke all on function public.story_comments_list(uuid) from public, anon, authenticated;
grant execute on function public.story_comments_list(uuid) to authenticated;

-- answers the new comment, or why it was refused (said, not raised, so that the refusal is kept)
create or replace function public.story_comment_add(story uuid, words text)
returns table (made_id uuid, refused text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  me    uuid := auth.uid();
  s     public.stories;
  clean text;
  chk   record;
  made  uuid;
begin
  if me is null then raise exception 'Log in to comment'; end if;
  perform public.account_check(me);
  s := cyphers_internal.story_open_to_me(story);
  if s.id is null then raise exception 'That story is no longer up'; end if;
  if char_length(words) > 1000 then raise exception 'Keep it under 140 characters'; end if;
  clean := btrim(regexp_replace(coalesce(words, ''), '[[:space:][:cntrl:]]+', ' ', 'g'));
  if clean = '' then raise exception 'Write something first'; end if;
  if char_length(clean) > 140 then raise exception 'Keep it under 140 characters'; end if;
  if (select count(*) from public.moderation_events e
       where e.user_id = me and e.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Slow down: too many of your posts were stopped in the last hour';
  end if;
  if exists (select 1 from public.story_comments c where c.story_id = s.id and c.user_id = me and c.body = clean) then
    raise exception 'You said that already';
  end if;
  if (select count(*) from public.story_comments c where c.story_id = s.id and c.user_id = me) >= 20 then
    raise exception 'That is a lot of comments on one story';
  end if;
  select * into chk from public.mod_check(clean);
  if not chk.ok then
    insert into public.moderation_events (user_id, category, reason, action, length)
      values (me, chk.category, chk.note, 'rejected', char_length(clean));
    return query select null::uuid, ('Not posted: ' || coalesce(chk.note, 'it broke a chat rule'))::text;
    return;
  end if;
  perform public.movie_pace(me, 'story comments', 40, 200);
  insert into public.story_comments (story_id, user_id, body) values (s.id, me, clean) returning id into made;
  if s.user_id <> me and not cyphers_internal.bell_full(me, s.user_id) then
    insert into public.social_notifications (user_id, actor_id, kind, detail) values (s.user_id, me, 'story_comment', s.id::text);
  end if;
  return query select made, null::text;
end $$;
revoke all on function public.story_comment_add(uuid, text) from public, anon, authenticated;
grant execute on function public.story_comment_add(uuid, text) to authenticated;

-- one's own, anybody's under one's own story, or an administrator's call
create or replace function public.story_comment_remove(comment uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'Log in first'; end if;
  delete from public.story_comments c
   where c.id = comment
     and (c.user_id = me or public.is_admin(me)
          or exists (select 1 from public.stories s where s.id = c.story_id and s.user_id = me));
  if not found then raise exception 'That comment is no longer there'; end if;
end $$;
revoke all on function public.story_comment_remove(uuid) from public, anon, authenticated;
grant execute on function public.story_comment_remove(uuid) to authenticated;

alter table public.movie_post_log drop constraint if exists movie_post_log_what_check;
alter table public.movie_post_log add constraint movie_post_log_what_check
  check (what in ('films', 'segments', 'comments', 'reposts', 'story comments', 'posts', 'link pictures'));

-- ---------------------------------------------------------------------
-- 5. Any emoji on a message
-- ---------------------------------------------------------------------

-- A Lodge showed its first 200 messages, so that from the 201st on nobody
-- would have seen a new one: now the newest 200, still in the order they came.
create or replace function public.forum_messages_list(topic_id uuid, lim integer default 200)
returns table (id uuid, user_id uuid, sender_name text, sender_avatar text, body text, created_at timestamp with time zone, mine boolean, sender_online boolean, reply_to uuid, reply_sender_name text, reply_body text, mentions jsonb)
language sql
stable
security definer
set search_path = 'public'
as $$
  select m.id, m.user_id, mc.display_name, mc.avatar, m.body, m.created_at,
         (m.user_id = auth.uid()),
         (mc.show_online and mc.last_active_at is not null
            and mc.last_active_at > now() - interval '5 minutes'),
         m.reply_to,
         rp.display_name,
         left(rm.body, 140),
         coalesce((
           select jsonb_agg(jsonb_build_object('id', fmm.mentioned_user_id, 'name', mp.display_name))
           from public.forum_message_mentions fmm
           left join public.member_cards mp on mp.id = fmm.mentioned_user_id
           where fmm.message_id = m.id
         ), '[]'::jsonb)
  from (select x.* from public.forum_messages x where x.topic_id = forum_messages_list.topic_id
         order by x.created_at desc limit least(coalesce(lim, 200), 500)) m
  left join public.member_cards mc on mc.id = m.user_id
  left join public.forum_messages rm on rm.id = m.reply_to
  left join public.member_cards rp on rp.id = rm.user_id
  order by m.created_at asc;
$$;

-- One emoji and nothing else: the rule of sync_emoji (20261223180000, 8), and
-- of the flags spelled in invisible letters only England's, Scotland's and
-- Wales's (a whole sentence would fit in there), four pictures joined at most.
create or replace function public.one_emoji(t text)
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $$
  select char_length(t) between 1 and 32 and t collate "C" ~ U&'^([#*0-9]\FE0F?\20E3|[\+01F1E6-\+01F1FF]{2}|\+01F3F4\+0E0067\+0E0062(\+0E0065\+0E006E\+0E0067|\+0E0073\+0E0063\+0E0074|\+0E0077\+0E006C\+0E0073)\+0E007F|([\00A9\00AE\203C\2049\2122\2139\2194-\2199\21A9\21AA\231A-\23FA\24C2\25AA-\25FE\2600-\27BF\2934\2935\2B05-\2B55\3030\303D\3297\3299\+01F000-\+01F0FF\+01F170\+01F171\+01F17E\+01F17F\+01F18E\+01F191-\+01F19A\+01F201-\+01F251\+01F300-\+01FAFF](\FE0F|[\+01F3FB-\+01F3FF])?)(\200D[\00A9\00AE\203C\2049\2122\2139\2194-\2199\21A9\21AA\231A-\23FA\24C2\25AA-\25FE\2600-\27BF\2934\2935\2B05-\2B55\3030\303D\3297\3299\+01F300-\+01FAFF](\FE0F|[\+01F3FB-\+01F3FF])?){0,3})$';
$$;
revoke all on function public.one_emoji(text) from public, anon, authenticated;
grant execute on function public.one_emoji(text) to authenticated, service_role;

alter table public.message_reactions drop constraint if exists message_reactions_kind;
alter table public.message_reactions add constraint message_reactions_kind
  check (reaction in ('heart', 'like', 'laugh', 'ccru') or public.one_emoji(reaction));
alter table public.forum_message_reactions drop constraint if exists forum_message_reactions_kind;
alter table public.forum_message_reactions add constraint forum_message_reactions_kind
  check (reaction in ('heart', 'like', 'laugh', 'ccru') or public.one_emoji(reaction));

-- the four with a name of their own keep it, or a heart would be counted in two places; eight kinds on one message, 300 an hour
create or replace function cyphers_internal.message_reaction_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  new.reaction := case replace(new.reaction, U&'\FE0F', '') when '❤' then 'heart' when '🔥' then 'like' when '😂' then 'laugh' when '📖' then 'ccru' else new.reaction end;
  if coalesce(auth.role(), '') <> 'authenticated' then return new; end if;
  -- everybody reads a Lodge, so the block has to be asked about here; in chats the row rule does it
  if tg_table_name = 'forum_message_reactions'
     and exists (select 1 from public.forum_messages m where m.id = new.message_id and public.is_blocked(new.user_id, m.user_id)) then
    raise exception 'You can''t react to that message';
  end if;
  perform pg_advisory_xact_lock(hashtext('reactions'), hashtext(new.user_id::text));
  execute format('select count(*) from public.%I r where r.user_id = $1 and r.message_id = $2', tg_table_name) into n using new.user_id, new.message_id;
  if n >= 8 then raise exception 'Eight reactions on one message is plenty'; end if;
  select (select count(*) from public.message_reactions r where r.user_id = new.user_id and r.created_at > now() - interval '1 hour')
       + (select count(*) from public.forum_message_reactions r where r.user_id = new.user_id and r.created_at > now() - interval '1 hour') into n;
  if n >= 300 then raise exception 'That is a lot of reactions for one hour. Try again later'; end if;
  return new;
end $$;
revoke all on function cyphers_internal.message_reaction_rules() from public, anon, authenticated;
create index if not exists message_reactions_member on public.message_reactions (user_id, created_at);
create index if not exists forum_message_reactions_member on public.forum_message_reactions (user_id, created_at);
drop trigger if exists a_reaction_rules on public.message_reactions;
create trigger a_reaction_rules before insert on public.message_reactions
  for each row execute function cyphers_internal.message_reaction_rules();
drop trigger if exists a_reaction_rules on public.forum_message_reactions;
create trigger a_reaction_rules before insert on public.forum_message_reactions
  for each row execute function cyphers_internal.message_reaction_rules();

-- ---------------------------------------------------------------------
-- 6. Photos in Lodges, groups and private chats
-- ---------------------------------------------------------------------

create table if not exists public.message_photos (
  id                uuid primary key default gen_random_uuid(),
  message_id        uuid unique references public.messages (id) on delete cascade,
  forum_message_id  uuid unique references public.forum_messages (id) on delete cascade,
  sender_id         uuid not null references auth.users (id) on delete cascade,
  path              text not null unique,
  width             integer,
  height            integer,
  created_at        timestamptz not null default now(),
  constraint message_photos_one check (num_nonnulls(message_id, forum_message_id) = 1),
  constraint message_photos_path check (path ~ '^[0-9a-f-]{36}/chat-[A-Za-z0-9._-]{1,80}\.webp$' and split_part(path, '/', 1) = sender_id::text),
  constraint message_photos_size check ((width is null or width between 1 and 5000) and (height is null or height between 1 and 5000))
);
create index if not exists message_photos_sender on public.message_photos (sender_id, created_at);
alter table public.message_photos enable row level security;
revoke all on public.message_photos from public, anon, authenticated;
grant select on public.message_photos to authenticated;
grant all on public.message_photos to service_role;
drop policy if exists message_photos_read on public.message_photos;
create policy message_photos_read on public.message_photos for select to authenticated
  using ((message_id is not null and public.chat_can_read_message(message_id))
         or (forum_message_id is not null and public.member_content_visible(sender_id, false)));

-- the photo of a reported message, kept with the report: the sender may delete the message before anybody has looked
alter table public.reports add column if not exists photo_path text;

create or replace function cyphers_internal.report_keeps_photo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.photo_path := (select p.path from public.message_photos p
                      where p.message_id = new.message_id or p.forum_message_id = new.forum_message_id limit 1);
  return new;
end $$;
revoke all on function cyphers_internal.report_keeps_photo() from public, anon, authenticated;
drop trigger if exists report_keeps_photo on public.reports;
create trigger report_keeps_photo before insert on public.reports
  for each row execute function cyphers_internal.report_keeps_photo();

create or replace function public.chat_photo_can_see(file text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select public.account_active(auth.uid())) and (
    split_part(file, '/', 1) = auth.uid()::text
    or exists (select 1 from public.message_photos p
                where p.path = file
                  and ((p.message_id is not null and public.chat_can_read_message(p.message_id))
                       or (p.forum_message_id is not null and public.member_content_visible(p.sender_id, false))))
    or ((select public.is_admin(auth.uid())) and exists (select 1 from public.reports r where r.photo_path = file)));
$$;
revoke all on function public.chat_photo_can_see(text) from public, anon, authenticated;
grant execute on function public.chat_photo_can_see(text) to authenticated, service_role;

create or replace function public.admin_report_photo(report uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.admin_require();
  return (select r.photo_path from public.reports r where r.id = report);
end $$;
revoke all on function public.admin_report_photo(uuid) from public, anon, authenticated;
grant execute on function public.admin_report_photo(uuid) to authenticated;

-- the server asks before it stores one: 60 a day, 400 kept
create or replace function public.chat_photo_room(member uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) < 400 and count(*) filter (where o.created_at > now() - interval '1 day') < 60
    from storage.objects o
   where o.bucket_id = 'chat-photos' and o.name like member::text || '/%';
$$;
revoke all on function public.chat_photo_room(uuid) from public, anon, authenticated;
grant execute on function public.chat_photo_room(uuid) to service_role;

-- A photo is an ordinary message with the picture beside it, as a shared card
-- is: it goes through the same door as words do (friends, membership, blocks,
-- pace, the chat rules). dest is 'chat' (target: the friend), 'group' (the
-- group) or 'lodge' (the lodge).
create or replace function public.chat_photo_send(dest text, target uuid, photo text, words text default null, reply uuid default null,
                                                  tagged uuid[] default null, wide integer default null, high integer default null)
returns table (made_id uuid, refused text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  me   uuid := auth.uid();
  said text := nullif(btrim(coalesce(words, '')), '');
  win  integer;
  t    text;
  mid  uuid;
  why  text;
begin
  if me is null then raise exception 'Not signed in'; end if;
  if target is null or dest is null or dest not in ('chat', 'group', 'lodge') then raise exception 'Pick where to send it'; end if;
  perform public.account_check(me);
  if photo is null or photo !~ ('^' || me::text || '/chat-[A-Za-z0-9._-]{1,80}\.webp$')
     or not exists (select 1 from storage.objects o where o.bucket_id = 'chat-photos' and o.name = photo and o.created_at > now() - interval '6 hours') then
    raise exception 'Choose the photo again';
  end if;
  if exists (select 1 from public.message_photos p where p.path = photo) then raise exception 'That photo is sent already'; end if;

  -- the message needs words, and the same words twice in a minute are refused
  if said is null then
    select s.dupe_window into win from public.mod_settings s where s.id;
    foreach t in array array['📷 Photo', '📷 Another photo', '📷 One more photo', '📷 And another photo', '📷 Yet another photo', '📷 Photo again'] loop
      if not exists (select 1 from public.messages m where m.sender_id = me and m.body = t and m.created_at > now() - make_interval(secs => win))
         and not exists (select 1 from public.forum_messages m where m.user_id = me and m.body = t and m.created_at > now() - make_interval(secs => win)) then
        said := t;
        exit;
      end if;
    end loop;
    if said is null then raise exception 'That is a lot of photos at once. Give it a minute'; end if;
  end if;

  if dest = 'chat' then
    select s.id into mid from public.chat_send(target, said, reply) as s;
  elsif dest = 'group' then
    select s.id, s.refused into mid, why from public.chat_group_send(target, said, reply) as s;
    if why is not null then return query select null::uuid, why; return; end if;
  else
    select s.id into mid from public.forum_post(target, said, reply, tagged) as s;
  end if;
  if mid is null then raise exception 'That did not send. Try again'; end if;

  insert into public.message_photos (message_id, forum_message_id, sender_id, path, width, height)
  values (case when dest <> 'lodge' then mid end, case when dest = 'lodge' then mid end, me, photo,
          nullif(least(greatest(wide, 0), 5000), 0), nullif(least(greatest(high, 0), 5000), 0));
  return query select mid, null::text;
end $$;
revoke all on function public.chat_photo_send(text, uuid, text, text, uuid, uuid[], integer, integer) from public, anon, authenticated;
grant execute on function public.chat_photo_send(text, uuid, text, text, uuid, uuid[], integer, integer) to authenticated;

-- ---------------------------------------------------------------------
-- 7. The two private buckets, and who may ask for an address in them
-- ---------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('chat-photos', 'chat-photos', false, 2097152, array['image/webp']),
  ('clips', 'clips', false, 52428800, array['video/mp4', 'video/webm', 'video/quicktime'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists chat_photos_read on storage.objects;
create policy chat_photos_read on storage.objects for select to authenticated
  using (bucket_id = 'chat-photos' and public.chat_photo_can_see(name));
drop policy if exists clips_read on storage.objects;
create policy clips_read on storage.objects for select to authenticated
  using (bucket_id = 'clips' and public.clip_can_watch(name));

-- nobody writes to these but the server, whatever other rule is added later
drop policy if exists cyphers_server_photo_insert on storage.objects;
create policy cyphers_server_photo_insert on storage.objects as restrictive for insert to anon, authenticated
  with check (bucket_id <> all (array['avatars', 'picture-review', 'chat-photos', 'clips']));
drop policy if exists cyphers_server_photo_update on storage.objects;
create policy cyphers_server_photo_update on storage.objects as restrictive for update to anon, authenticated
  using (bucket_id <> all (array['avatars', 'picture-review', 'chat-photos', 'clips']))
  with check (bucket_id <> all (array['avatars', 'picture-review', 'chat-photos', 'clips']));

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
       or case
            when (storage.foldername(path))[2] = 'posts'
              then (select count(*) from mine where mine.sub = 'posts') < 500
            when (storage.foldername(path))[2] = 'covers'
              then (select count(*) from mine where mine.sub = 'covers') < 20
            when (storage.foldername(path))[2] = 'stories'
              then (select count(*) from mine where mine.sub = 'stories') < 30
            when (storage.foldername(path))[2] = 'comments'
              then (select count(*) from mine where mine.sub = 'comments') < 500
            else (select count(*) from mine
                   where mine.sub is distinct from 'posts'
                     and mine.sub is distinct from 'covers'
                     and mine.sub is distinct from 'stories'
                     and mine.sub is distinct from 'comments') < 10
          end
     );
$$;
create or replace function public.avatars_room_for_member(member uuid, path text)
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
       and o.name like avatars_room_for_member.member::text || '/%'
  )
  select avatars_room_for_member.member is not null
     and (storage.foldername(avatars_room_for_member.path))[1] = avatars_room_for_member.member::text
     and (
       exists (select 1 from storage.objects o where o.bucket_id = 'avatars' and o.name = avatars_room_for_member.path)
       or case
            when (storage.foldername(avatars_room_for_member.path))[2] = 'posts'
              then (select count(*) from mine where mine.sub = 'posts') < 500
            when (storage.foldername(avatars_room_for_member.path))[2] = 'covers'
              then (select count(*) from mine where mine.sub = 'covers') < 20
            when (storage.foldername(avatars_room_for_member.path))[2] = 'stories'
              then (select count(*) from mine where mine.sub = 'stories') < 30
            when (storage.foldername(avatars_room_for_member.path))[2] = 'comments'
              then (select count(*) from mine where mine.sub = 'comments') < 500
            else (select count(*) from mine
                   where mine.sub is distinct from 'posts'
                     and mine.sub is distinct from 'covers'
                     and mine.sub is distinct from 'stories'
                     and mine.sub is distinct from 'comments') < 10
          end
     );
$$;

-- What the nightly clean-up may delete. Until now: files of accounts that no
-- longer exist. Now also files whose post, comment, message, video or link
-- card is gone, a day after they came (a file is there before its post is).
-- Not while a report about it waits, nor what is kept as evidence.
create or replace function public.pictures_orphan_list(lim integer default 500)
returns table (bucket text, path text)
language sql
stable
security definer
set search_path = ''
as $$
  with files as (
    select o.bucket_id::text as b, o.name::text as n, o.created_at as at,
           (storage.foldername(o.name))[1] as folder, (storage.foldername(o.name))[2] as sub
      from storage.objects o
     where o.bucket_id in ('avatars', 'picture-review', 'chat-photos', 'clips')
  ), addresses as (
    select p.photo_url as url from public.posts p where p.photo_url is not null
    union all select c.photo_url from public.sync_comments c where c.photo_url is not null
    union all select m.avatar_url from public.profiles m where m.avatar_url is not null
    union all select m.banner_url from public.profiles m where m.banner_url is not null
    union all select j.cover_url from public.projects j where j.cover_url is not null
    union all select v.picture_url from public.picture_reviews v where v.picture_url is not null and v.status = 'pending'
  ), shown as (
    select distinct regexp_replace(split_part(a.url, '/object/public/avatars/', 2), '[?#].*$', '') as n from addresses a
  )
  select f.b, f.n
    from files f
   where exists (select 1 from auth.users)   -- never everything: with no accounts readable, nothing is a leftover
     and not exists (select 1 from public.moderation_evidence e
                      where e.kept_until > now() and (f.b || ':' || f.n) = any (e.photo_paths))
     and not (f.b = 'chat-photos' and exists (
           select 1 from public.reports r where r.photo_path = f.n and r.status in ('open', 'reviewing')))
     and not (f.b in ('avatars', 'clips') and exists (
           select 1 from public.content_reports r where r.status = 'pending' and position(f.n in r.snapshot) > 0))
     and (
       (f.folder ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and not exists (
          select 1 from auth.users u
           where u.id = case when f.folder ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then f.folder::uuid end))
       or (f.at < now() - interval '1 day' and case
             when f.b = 'chat-photos' then not exists (select 1 from public.message_photos p where p.path = f.n)
             when f.b = 'clips' then not exists (select 1 from public.sync_clips k where k.path = f.n)
             when f.b = 'avatars' and f.folder = 'links' then not exists (select 1 from public.link_cards l where l.picture = f.n)
             when f.b = 'avatars' and f.sub in ('posts', 'comments') then
               not exists (select 1 from shown s where s.n = f.n)
             else false end)
     )
   -- what was private first, link pictures last: the server takes so many a night
   order by case f.b when 'clips' then 1 when 'chat-photos' then 2 when 'picture-review' then 3 else 4 end, f.folder = 'links', f.b, f.n
   limit greatest(1, least(coalesce(lim, 500), 1000));
$$;

-- before the nightly list: videos and link cards that are on no post a day after they were made
create or replace function public.loose_ends_tidy()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  a integer;
  b integer;
begin
  delete from public.sync_clips k
   where k.created_at < now() - interval '1 day'
     and not exists (select 1 from public.sync_extras x where x.clip_id = k.id);
  get diagnostics a = row_count;
  delete from public.link_cards l
   where l.made_at < now() - interval '1 day'
     and not exists (select 1 from public.sync_extras x where x.url = l.url);
  get diagnostics b = row_count;
  return jsonb_build_object('clips', a, 'cards', b);
end $$;
revoke all on function public.loose_ends_tidy() from public, anon, authenticated;
grant execute on function public.loose_ends_tidy() to service_role;

-- ---------------------------------------------------------------------
-- 8. The bell
-- ---------------------------------------------------------------------

alter table public.social_notifications drop constraint if exists social_notifications_kind_check;
alter table public.social_notifications add constraint social_notifications_kind_check check (kind in (
  'project_approved', 'project_declined', 'project_removed', 'credit_request', 'credit_confirmed', 'credit_declined',
  'stream_approved', 'stream_declined', 'stream_cancelled', 'stream_invite', 'invite_accepted', 'invite_declined',
  'project_submitted', 'stream_submitted', 'friend_received', 'friend_sent', 'friend_accepted',
  'sync_like', 'sync_comment', 'sync_repost', 'sync_quote', 'sync_reply', 'sync_mention',
  'sync_find', 'sync_clip_up', 'sync_clip_refused', 'story_comment', 'points'));

create or replace function cyphers_internal.bell_full(sender uuid, recipient uuid)
returns boolean
language sql
security definer
set search_path = ''
as $$
  select (select count(*) from public.social_notifications n
           where n.actor_id = sender and n.user_id = recipient and (starts_with(n.kind, 'sync_') or n.kind = 'story_comment') and n.created_at > now() - interval '1 hour') >= 20
      or (select count(*) from public.social_notifications n
           where n.actor_id = sender and (starts_with(n.kind, 'sync_') or n.kind = 'story_comment') and n.created_at > now() - interval '1 hour') >= 200;
$$;

-- A page from before this knows nothing of the new kinds and would show an
-- empty line, so the two functions it asks leave them out, and the new page
-- asks these two.
create or replace function public.social_notifications_list(lim integer default 50)
returns table (id uuid, kind text, project_id uuid, project_title text, actor_id uuid, actor_name text, actor_avatar text, detail text, read_at timestamp with time zone, created_at timestamp with time zone, stream_id uuid, stream_title text)
language sql
stable
security definer
set search_path = 'public'
as $$
  select n.id, n.kind, n.project_id, p.title, n.actor_id, ac.display_name, ac.avatar, n.detail, n.read_at, n.created_at,
         n.stream_id, s.title
    from public.social_notifications n
    left join public.projects p on p.id = n.project_id
    left join public.streams s on s.id = n.stream_id
    left join public.member_cards ac on ac.id = n.actor_id
   where n.user_id = (select auth.uid())
     and n.kind not in ('sync_find', 'sync_clip_up', 'sync_clip_refused', 'story_comment', 'points')
     and not exists (select 1 from public.blocks b
        where (b.blocker_id = n.user_id and b.blocked_id = n.actor_id) or (b.blocker_id = n.actor_id and b.blocked_id = n.user_id))
   order by n.created_at desc
   limit least(greatest(coalesce(lim, 50), 1), 100);
$$;
create or replace function public.social_unread_count()
returns integer
language sql
stable
security definer
set search_path = 'public'
as $$
  select count(*)::integer from public.social_notifications n
   where n.user_id = (select auth.uid()) and n.read_at is null
     and n.kind not in ('sync_find', 'sync_clip_up', 'sync_clip_refused', 'story_comment', 'points')
     and not exists (select 1 from public.blocks b
        where (b.blocker_id = n.user_id and b.blocked_id = n.actor_id) or (b.blocker_id = n.actor_id and b.blocked_id = n.user_id));
$$;
create or replace function public.bell_list(lim integer default 50)
returns table (id uuid, kind text, project_id uuid, project_title text, actor_id uuid, actor_name text, actor_avatar text, detail text, read_at timestamp with time zone, created_at timestamp with time zone, stream_id uuid, stream_title text)
language sql
stable
security definer
set search_path = 'public'
as $$
  select n.id, n.kind, n.project_id, p.title, case when seen.named then n.actor_id end, case when seen.named then ac.display_name end, case when seen.named then ac.avatar end, n.detail, n.read_at, n.created_at,
         n.stream_id, s.title
    from public.social_notifications n
    left join public.projects p on p.id = n.project_id
    left join public.streams s on s.id = n.stream_id
    left join public.member_cards ac on ac.id = n.actor_id
    -- what a private member writes says "A member" on its page, so the bell names nobody there either
    cross join lateral (select coalesce(ac.public_profile, true) or n.kind not in ('sync_comment', 'sync_reply', 'sync_quote', 'sync_mention', 'story_comment') as named) seen
   where n.user_id = (select auth.uid())
     and not exists (select 1 from public.blocks b
        where (b.blocker_id = n.user_id and b.blocked_id = n.actor_id) or (b.blocker_id = n.actor_id and b.blocked_id = n.user_id))
   order by n.created_at desc
   limit least(greatest(coalesce(lim, 50), 1), 100);
$$;
revoke all on function public.bell_list(integer) from public, anon, authenticated;
grant execute on function public.bell_list(integer) to authenticated, service_role;
create or replace function public.bell_unread()
returns integer
language sql
stable
security definer
set search_path = 'public'
as $$
  select count(*)::integer from public.social_notifications n
   where n.user_id = (select auth.uid()) and n.read_at is null
     and not exists (select 1 from public.blocks b
        where (b.blocker_id = n.user_id and b.blocked_id = n.actor_id) or (b.blocker_id = n.actor_id and b.blocked_id = n.user_id));
$$;
revoke all on function public.bell_unread() from public, anon, authenticated;
grant execute on function public.bell_unread() to authenticated, service_role;

-- ---------------------------------------------------------------------
-- 9. Points
-- ---------------------------------------------------------------------

create table if not exists public.point_awards (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  what        text not null,
  points      integer not null,
  source      text not null,
  target      uuid not null,
  place       text,
  created_at  timestamptz not null default now(),
  taken_back  timestamptz,
  constraint point_awards_what check (what in ('post', 'story', 'comment')),
  constraint point_awards_points check (points > 0),
  constraint point_awards_source check (source in ('posts', 'stories', 'sync_comments', 'story_comments', 'movie_comments', 'headline_notes')),
  constraint point_awards_once unique (source, target)
);
create index if not exists point_awards_member on public.point_awards (user_id, created_at desc);
alter table public.point_awards enable row level security;
revoke all on public.point_awards from public, anon, authenticated;
grant all on public.point_awards to service_role;

-- One line in the bell for each day (London's), made of that day's awards: the
-- latest of them, and what they come to. Something earned lights it again;
-- something taken back only puts it right, and a day with nothing left has no
-- line.
create or replace function cyphers_internal.points_line(member uuid, moment timestamptz, ring boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  morning timestamptz := date_trunc('day', moment at time zone 'Europe/London') at time zone 'Europe/London';
  night   timestamptz := (date_trunc('day', moment at time zone 'Europe/London') + interval '1 day') at time zone 'Europe/London';
  said    text;
  line    uuid;
begin
  select jsonb_build_object('got', (array_agg(a.points order by a.created_at desc))[1],
                            'for', (array_agg(a.source order by a.created_at desc))[1],
                            'today', sum(a.points))::text into said
    from public.point_awards a
   where a.user_id = member and a.taken_back is null and a.created_at >= morning and a.created_at < night
  having count(*) > 0;
  select n.id into line from public.social_notifications n
   where n.user_id = member and n.kind = 'points' and n.created_at >= morning and n.created_at < night
   order by n.created_at desc limit 1;
  if said is null then
    delete from public.social_notifications n where n.id = line;
  elsif line is not null then
    update public.social_notifications n
       set detail = said, read_at = case when ring then null else n.read_at end, created_at = case when ring then now() else n.created_at end
     where n.id = line;
  elsif ring then
    insert into public.social_notifications (user_id, kind, detail) values (member, 'points', said);
  end if;
end $$;
revoke all on function cyphers_internal.points_line(uuid, timestamptz, boolean) from public, anon, authenticated;

create or replace function cyphers_internal.earn()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r     jsonb := to_jsonb(new);
  said  text := lower(btrim(coalesce(r ->> 'body', '')));
  pic   boolean := coalesce(r ->> 'photo_url', r ->> 'photo_path') is not null;
  kind  text := case tg_table_name when 'posts' then 'post' when 'stories' then 'story' else 'comment' end;
  spot  text := coalesce(r ->> 'post_id', r ->> 'story_id', r ->> 'wiki', r ->> 'headline_id');
  worth integer := case when kind = 'comment' then 50 else 100 end;
  owner uuid;
  n     integer;
begin
  if kind = 'comment' then
    if not pic and char_length(regexp_replace(said, '[^[:alnum:]]', '', 'g')) < 3 then return null; end if;      -- letters and digits: emoji alone earn nothing
    if tg_table_name = 'sync_comments' then
      select p.user_id into owner from public.posts p where p.id = new.post_id;
      -- under one's own post, only an answer to somebody else
      if owner = new.user_id and not exists (
        select 1 from public.sync_comments c where c.id = (r ->> 'reply_to')::uuid and c.user_id <> new.user_id) then return null; end if;
    elsif tg_table_name = 'story_comments' then
      select s.user_id into owner from public.stories s where s.id = new.story_id;
      if owner = new.user_id then return null; end if;
    end if;
  end if;
  perform pg_advisory_xact_lock(hashtext('points'), hashtext(new.user_id::text));
  -- the same words again earn nothing for a week: letters and digits count, or, where there are none, what is there
  if said <> '' and not pic and not coalesce((r ->> 'extra')::boolean, false) then
    execute format('select count(*) from (select 1 from public.%I x where x.user_id = $1 and x.id <> $2
      and x.created_at > now() - interval ''7 days'' and coalesce(nullif(lower(regexp_replace(x.body, ''[^[:alnum:]]'', '''', ''g'')), ''''), lower(btrim(x.body))) = $3 limit 1) q', tg_table_name)
      into n using new.user_id, new.id, coalesce(nullif(regexp_replace(said, '[^[:alnum:]]', '', 'g'), ''), said);
    if n > 0 then return null; end if;
  end if;

  -- taken back or not: posting and deleting must not make room
  select count(*) into n from public.point_awards a
   where a.user_id = new.user_id and a.created_at > now() - interval '1 day' and (a.what = 'comment') = (kind = 'comment');
  if n >= (case when kind = 'comment' then 20 else 10 end) then return null; end if;
  if kind = 'comment' then
    select count(*) into n from public.point_awards a
     where a.user_id = new.user_id and a.source = tg_table_name and a.place = spot and a.created_at > now() - interval '1 day';
    if n >= 3 then return null; end if;
  end if;

  insert into public.point_awards (user_id, what, points, source, target, place)
  values (new.user_id, kind, worth, tg_table_name, new.id, spot)
  on conflict (source, target) do nothing;
  if found then perform cyphers_internal.points_line(new.user_id, now(), true); end if;
  return null;
exception when others then
  -- points never stand in the way of a post
  raise warning 'earn on %: %', tg_table_name, sqlerrm;
  return null;
end $$;
revoke all on function cyphers_internal.earn() from public, anon, authenticated;

create or replace function cyphers_internal.unearn()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  who uuid;
  won timestamptz;
begin
  if tg_op = 'DELETE' then
    -- a story that ran its day is cleared by the server at night: it keeps its points
    if tg_table_name = 'stories' and auth.uid() is null then return null; end if;
    -- a comment that went with the post, story or film it was under keeps them
    -- too (the post is gone by now: a cascade's own triggers run last), once it
    -- has stood for an hour: two accounts could otherwise earn in seconds from
    -- posts nobody else ever saw
    if tg_table_name = 'sync_comments' and old.created_at < now() - interval '1 hour' and not exists (
      select 1 from public.posts p where p.id = (to_jsonb(old) ->> 'post_id')::uuid) then return null; end if;
    if tg_table_name = 'story_comments' and old.created_at < now() - interval '1 hour' and not exists (
      select 1 from public.stories s where s.id = (to_jsonb(old) ->> 'story_id')::uuid) then return null; end if;
    if tg_table_name = 'movie_comments' and exists (
      select 1 from public.movie_removed r where r.wiki = to_jsonb(old) ->> 'wiki') then return null; end if;
  end if;
  update public.point_awards a set taken_back = now()
   where a.source = tg_table_name::text collate "default" and a.target = old.id and a.taken_back is null       -- as text, or the index is no use
  returning a.user_id, a.created_at into who, won;
  if found then perform cyphers_internal.points_line(who, won, false); end if;
  return null;
exception when others then
  raise warning 'unearn on %: %', tg_table_name, sqlerrm;
  return null;
end $$;
revoke all on function cyphers_internal.unearn() from public, anon, authenticated;

do $$
declare
  t text;
begin
  foreach t in array array['posts', 'stories', 'sync_comments', 'story_comments', 'movie_comments', 'headline_notes'] loop
    execute format('drop trigger if exists z_earn on public.%I', t);
    execute format('create trigger z_earn after insert on public.%I for each row execute function cyphers_internal.earn()', t);
    execute format('drop trigger if exists z_unearn on public.%I', t);
    execute format('create trigger z_unearn after delete on public.%I for each row execute function cyphers_internal.unearn()', t);
  end loop;
end $$;
drop trigger if exists z_withdrawn on public.stories;
create trigger z_withdrawn after update of withdrawn on public.stories
  for each row when (new.withdrawn and not old.withdrawn) execute function cyphers_internal.unearn();

create or replace function public.points_of(member uuid default auth.uid())
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  phrases  integer;
  tapes    integer;
  segments integer;
  given    integer;   -- of the points for posts, stories and comments
  posts    integer;
  comments integer;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select count(*) into phrases  from public.phrase_submissions s where s.user_id = member;
  select count(*) into tapes    from public.movie_tapes t where t.added_by = member and t.earns;
  select count(*) into segments from public.movie_segments g where g.user_id = member;
  select coalesce(sum(a.points), 0), count(*) filter (where a.what <> 'comment'), count(*) filter (where a.what = 'comment')
    into given, posts, comments
    from public.point_awards a where a.user_id = member and a.taken_back is null
     -- what a private member writes is for their own eyes, and so is how much of it there is
     and (member = auth.uid() or exists (select 1 from public.profiles v where v.id = member and v.public_profile));
  return jsonb_build_object('points', phrases + 100 * tapes + 2 * segments + given, 'phrases', phrases, 'tapes', tapes, 'segments', segments,
                            'posts', posts, 'comments', comments);
end;
$$;
create or replace function public.leaderboard_top_page(page_size integer default 25, page_cursor jsonb default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  take_n integer := least(greatest(coalesce(page_size, 25), 1), 100);
  snapshot_at timestamptz;
  after_points integer;
  after_last timestamptz;
  after_user uuid;
  -- a cursor from before points (v 1) carries the number of phrases, which is
  -- what everybody's points were at its moment: it is read as that
  score text := 'points';
  answer jsonb;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if page_cursor is null then
    snapshot_at := statement_timestamp();
  else
    if jsonb_typeof(page_cursor) is distinct from 'object' or coalesce(page_cursor->>'v', '') not in ('1', '2') then
      raise exception 'Invalid leaderboard cursor';
    end if;
    if page_cursor->>'kind' is distinct from 'leaderboard' then raise exception 'Cursor scope mismatch'; end if;
    if page_cursor->>'v' = '1' then score := 'submissions'; end if;
    if not (page_cursor ?& array['snapshot_at',score,'last_submission','user_id']) then
      raise exception 'Invalid leaderboard cursor';
    end if;
    snapshot_at := (page_cursor->>'snapshot_at')::timestamptz;
    after_points := (page_cursor->>score)::integer;
    after_last := (page_cursor->>'last_submission')::timestamptz;
    after_user := (page_cursor->>'user_id')::uuid;
    if snapshot_at is null or after_points is null or after_points < 0
       or after_last is null or after_user is null then
      raise exception 'Invalid leaderboard cursor';
    end if;
  end if;

  with phrases as (
    select s.user_id, count(*)::integer as n, max(s.created_at) as latest
    from public.phrase_submissions s
    where s.created_at <= snapshot_at
    group by s.user_id
  ), tapes as (
    select t.added_by as user_id, count(*)::integer as n, max(t.created_at) as latest
    from public.movie_tapes t
    where t.added_by is not null and t.earns and t.created_at <= snapshot_at
    group by t.added_by
  ), segments as (
    select g.user_id, count(*)::integer as n, max(g.created_at) as latest
    from public.movie_segments g
    where g.created_at <= snapshot_at
    group by g.user_id
  ), awards as (
    -- posts, stories and comments: what each was worth when it was made
    select a.user_id, sum(a.points)::integer as n,
           (count(*) filter (where a.what <> 'comment'))::integer as posts,
           (count(*) filter (where a.what = 'comment'))::integer as comments,
           max(a.created_at) as latest
    from public.point_awards a
    where (a.taken_back is null or a.taken_back > snapshot_at) and a.created_at <= snapshot_at
      -- a private member's posts are for their own eyes, and so is how many there are
      and (a.user_id = auth.uid() or exists (select 1 from public.profiles v where v.id = a.user_id and v.public_profile))
    group by a.user_id
  ), base as (
    select pp.id as user_id,
           case when who.named then pp.display_name else 'A member' end as display_name,
           case when who.named then pp.avatar end as avatar,
           coalesce(p.n, 0) as submissions,
           coalesce(t.n, 0) as tapes,
           coalesce(g.n, 0) as segments,
           coalesce(a.posts, 0) as posts,
           coalesce(a.comments, 0) as comments,
           coalesce(p.n, 0) + 100 * coalesce(t.n, 0) + 2 * coalesce(g.n, 0) + coalesce(a.n, 0) as points,
           greatest(p.latest, t.latest, g.latest, date_trunc('day', a.latest)) as last_submission
    from public.public_profiles pp
    left join phrases p on p.user_id = pp.id
    left join tapes t on t.user_id = pp.id
    left join segments g on g.user_id = pp.id
    left join awards a on a.user_id = pp.id
    join public.profiles pr on pr.id = pp.id
    -- a private profile is named for the phrases it published, as it always
    -- was; for Movies, posts and comments alone it is "A member"
    cross join lateral (select p.n > 0 or pr.public_profile or pp.id = auth.uid() as named) who
    where p.n > 0 or t.n > 0 or g.n > 0 or a.n > 0
  ), ranked as (
    select b.*,
           row_number() over (order by b.points desc, b.last_submission desc, b.user_id asc)::integer as rank
    from base b
  ), eligible as (
    select r.*
    from ranked r
    where page_cursor is null
       or r.points < after_points
       or (r.points = after_points and r.last_submission < after_last)
       or (r.points = after_points and r.last_submission = after_last and r.user_id > after_user)
    order by r.points desc, r.last_submission desc, r.user_id asc
    limit take_n + 1
  ), page_rows as (
    select * from eligible
    order by points desc, last_submission desc, user_id asc
    limit take_n
  )
  select jsonb_build_object(
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', p.user_id,
        'display_name', p.display_name,
        'avatar', p.avatar,
        'points', p.points,
        'submissions', p.submissions,
        'tapes', p.tapes,
        'segments', p.segments,
        'posts', p.posts,
        'comments', p.comments,
        'last_submission', p.last_submission,
        'rank', p.rank
      ) order by p.rank) from page_rows p
    ), '[]'::jsonb),
    'total_count', (select count(*)::integer from base),
    'has_more', (select count(*) > take_n from eligible),
    'next_cursor', case when (select count(*) > take_n from eligible) then (
      select jsonb_build_object(
        'v', 2, 'kind', 'leaderboard', 'snapshot_at', snapshot_at,
        'points', p.points, 'last_submission', p.last_submission,
        'user_id', p.user_id
      ) from page_rows p order by p.rank desc limit 1
    ) else null end,
    'snapshot_at', snapshot_at
  ) into answer;
  return answer;
end;
$$;
create or replace function public.member_profile(target uuid)
returns table (id uuid, display_name text, username text, avatar text, joined_at timestamp with time zone, last_active_at timestamp with time zone, state text, mutuals integer, submissions integer, rank integer, ciphers_used integer, roles text[], fav_ciphers text[], friends integer, is_admin boolean, reactions_received integer, top_phrase_reactions integer)
language sql
stable
security definer
set search_path = 'public'
as $$
  with earned as (
    -- the points of leaderboard_top_page, and the date it puts members with as many points in order by
    select s.user_id, 1 as points, 1 as phrases, s.created_at as at from public.phrase_submissions s
    union all
    select t.added_by, 100, 0, t.created_at from public.movie_tapes t where t.added_by is not null and t.earns
    union all
    select g.user_id, 2, 0, g.created_at from public.movie_segments g
    union all
    select a.user_id, a.points, 0, date_trunc('day', a.created_at) from public.point_awards a join public.profiles v on v.id = a.user_id
     where a.taken_back is null and (v.public_profile or v.id = auth.uid())
  ),
  ranked as (
    select e.user_id, sum(e.phrases)::int as n,
           row_number() over (order by sum(e.points) desc, max(e.at) desc, e.user_id)::int as rnk
    from earned e
    group by e.user_id
  ),
  phrase_counts as (
    select submission_id, count(*)::int as n
    from public.phrase_reactions
    group by submission_id
  ),
  react as (
    select s.user_id,
           coalesce(sum(pc.n), 0)::int as total,
           coalesce(max(pc.n), 0)::int as top
    from public.phrase_submissions s
    left join phrase_counts pc on pc.submission_id = s.id
    group by s.user_id
  )
  select m.id, m.display_name, m.username, m.avatar, m.joined_at,
         case when m.show_online then m.last_active_at end,
         public.friend_state(auth.uid(), m.id),
         case when m.show_mutuals then public.friend_mutual_count(auth.uid(), m.id) else 0 end,
         coalesce(r.n, 0),
         r.rnk,
         (select count(distinct s2.cipher)::int
            from public.phrase_submissions s2
           where s2.user_id = m.id and s2.cipher is not null),
         m.roles,
         m.fav_ciphers,
         case when m.show_friend_count then (
           select count(*)::int from public.friendships f
            where f.status = 'accepted' and m.id in (f.user_a, f.user_b)
         ) else null end,
         coalesce((select p2.is_admin from public.profiles p2 where p2.id = m.id), false),
         coalesce(react.total, 0),
         coalesce(react.top, 0)
  from public.member_cards m
  left join ranked r on r.user_id = m.id
  left join react on react.user_id = m.id
  where m.id = target
    and (m.public_profile or m.id = auth.uid());
$$;

-- ---------------------------------------------------------------------
-- 10. A like on a shared find reaches the member who found it
-- ---------------------------------------------------------------------

create or replace function cyphers_internal.like_the_find()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  f uuid;
  o uuid;
begin
  if tg_op = 'INSERT' then
    select x.find_id, s.user_id into f, o
      from public.sync_extras x join public.phrase_submissions s on s.id = x.find_id
     where x.post_id = new.post_id;
    if f is null or o = new.user_id or public.is_blocked(o, new.user_id) then return null; end if;
    insert into public.phrase_reactions (submission_id, user_id, reaction) values (f, new.user_id, 'heart')
    on conflict (submission_id, user_id, reaction) do nothing;
    -- remembered when the heart came from here, or from another post with the same find
    if found or exists (select 1 from cyphers_internal.find_hearts h where h.find_id = f and h.user_id = new.user_id) then
      insert into cyphers_internal.find_hearts (post_id, user_id, find_id) values (new.post_id, new.user_id, f) on conflict do nothing;
    end if;
  elsif exists (select 1 from public.posts p where p.id = old.post_id) then      -- the like was taken back, not swept away with the post
    delete from cyphers_internal.find_hearts h where h.post_id = old.post_id and h.user_id = old.user_id returning h.find_id into f;
    if f is not null and not exists (select 1 from cyphers_internal.find_hearts h where h.find_id = f and h.user_id = old.user_id) then
      delete from public.phrase_reactions r where r.submission_id = f and r.user_id = old.user_id and r.reaction = 'heart';
    end if;
  end if;
  return null;
exception when others then
  raise warning 'like_the_find: %', sqlerrm;      -- the like itself stands
  return null;
end $$;
revoke all on function cyphers_internal.like_the_find() from public, anon, authenticated;
drop trigger if exists z_like_the_find on public.sync_likes;
create trigger z_like_the_find after insert or delete on public.sync_likes
  for each row execute function cyphers_internal.like_the_find();
-- Who likes what on Sync is not shown to people the liker blocked, so neither is its heart in the Log.
-- (The site reads hearts through functions that count them all; this is for somebody asking for the rows.)
alter policy reactions_select_all on public.phrase_reactions using (public.member_content_visible(user_id, false));

-- When the heart itself goes, so does the memory of where it came from: one given again by hand is the member's own.
create or replace function cyphers_internal.heart_forgotten()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from cyphers_internal.find_hearts h where h.find_id = old.submission_id and h.user_id = old.user_id;
  return null;
end $$;
revoke all on function cyphers_internal.heart_forgotten() from public, anon, authenticated;
drop trigger if exists z_heart_forgotten on public.phrase_reactions;
create trigger z_heart_forgotten after delete on public.phrase_reactions
  for each row when (old.reaction = 'heart') execute function cyphers_internal.heart_forgotten();

-- ---------------------------------------------------------------------
-- 11. Reports of comments, and videos in the admins' list
-- ---------------------------------------------------------------------

alter table public.content_reports drop constraint if exists content_reports_kind_check;
alter table public.content_reports add constraint content_reports_kind_check check (kind in (
  'post', 'note', 'phrase', 'profile', 'movie_tape', 'movie_segment', 'movie_comment', 'comment', 'story_comment'));

create or replace function public.content_report(report_kind text, target uuid, why text default 'other', more text default null)
returns text
language plpgsql
security definer
set search_path = 'public'
as $$
declare
  me      uuid := (select auth.uid());
  author  uuid;
  words   text;
  aname   text;
begin
  if me is null then raise exception 'Log in to report'; end if;
  if not public.account_active(me) then raise exception 'This account cannot send reports'; end if;
  if why not in ('spam', 'harassment', 'hateful', 'sexual', 'minor', 'graphic', 'impersonation', 'misinformation', 'other') then
    raise exception 'Unknown reason';
  end if;
  if more is not null and char_length(more) > 500 then raise exception 'Keep the note under 500 characters'; end if;

  if report_kind = 'post' then
    select p.user_id, p.body || coalesce(E'\n[photo] ' || p.photo_url, '')
             || coalesce(E'\n[video] ' || (select k.path from public.sync_extras x join public.sync_clips k on k.id = x.clip_id where x.post_id = p.id), '')
      into author, words
      from public.posts p where p.id = target and public.member_content_visible(p.user_id, true);
  elsif report_kind = 'note' then
    select n.user_id,
           n.body
             || coalesce(E'\n[phrase] ' || n.phrase || coalesce(' (' || n.cipher || ' ' || n.value::text || ')', ''), '')
             || E'\n[on] ' || n.headline
      into author, words
      from public.headline_notes n where n.id = target and public.member_content_visible(n.user_id, false);
  elsif report_kind = 'phrase' then
    select s.user_id, s.phrase || coalesce(' (' || s.cipher || ' ' || s.value::text || ')', '')
      into author, words
      from public.phrase_submissions s where s.id = target;
  elsif report_kind = 'profile' then
    select p.id, coalesce(p.username, p.discord_username, 'Member') || E'\n[links] ' || coalesce(p.links::text, '[]')
      into author, words
      from public.profiles p where p.id = target and public.member_content_visible(p.id, false);
  elsif report_kind = 'movie_tape' then
    select t.added_by,
           t.title || coalesce(' (' || t.year::text || ')', '') || coalesce(E'\n' || t.blurb, '') || E'\n[film] ' || t.wiki
      into author, words
      from public.movie_tapes t where t.id = target;
  elsif report_kind = 'movie_segment' then
    select g.user_id,
           g.title || E'\n' || g.what
             || E'\n[sells] ' || g.message
             || coalesce(E'\n[source] ' || g.source_url, '')
             || E'\n[film] ' || g.wiki
      into author, words
      from public.movie_segments g where g.id = target and public.member_content_visible(g.user_id, false);
  elsif report_kind = 'movie_comment' then
    select c.user_id, c.body || E'\n[film] ' || c.wiki
      into author, words
      from public.movie_comments c where c.id = target and public.member_content_visible(c.user_id, false);
  elsif report_kind = 'comment' then
    select c.user_id, c.body || coalesce(E'\n[photo] ' || c.photo_url, '') || E'\n[post] ' || c.post_id::text
      into author, words
      from public.sync_comments c join public.posts p on p.id = c.post_id
     where c.id = target and public.member_content_visible(c.user_id, false) and public.member_content_visible(p.user_id, true);
  elsif report_kind = 'story_comment' then
    select c.user_id, c.body || E'\n[story] ' || c.story_id::text
      into author, words
      from public.story_comments c
     where c.id = target and public.member_content_visible(c.user_id, false)
       and (cyphers_internal.story_open_to_me(c.story_id)).id is not null;
  else
    raise exception 'Unknown kind';
  end if;

  -- a tape outlives the account that added it, so it may have no author and still be there
  if author is null and (report_kind <> 'movie_tape' or words is null) then raise exception 'That is no longer there'; end if;
  if author = me then raise exception 'That is your own'; end if;

  if exists (select 1 from public.content_reports r
              where r.kind = report_kind and r.target_id = target and r.reporter_id = me and r.status = 'pending') then
    return 'duplicate';
  end if;
  if (select count(*) from public.content_reports r
       where r.reporter_id = me and r.created_at > now() - interval '1 hour') >= 10 then
    return 'limit';
  end if;

  select coalesce(p.username, p.discord_username, 'Member') into aname from public.profiles p where p.id = author;

  -- a double click races the check above: the second insert is a duplicate, not an error
  insert into public.content_reports (kind, target_id, author_id, author_name, snapshot, reporter_id, reason, detail)
  values (report_kind, target, author, aname, left(words, 4000), me, why, nullif(btrim(coalesce(more, '')), ''))
  on conflict (kind, target_id, reporter_id) where status = 'pending' do nothing;
  if not found then return 'duplicate'; end if;
  return 'ok';
end;
$$;
create or replace function public.admin_content_decide(report_kind text, target uuid, decision text)
returns table (photo_path text, author_id uuid)
language plpgsql
security definer
set search_path = 'public'
as $$
declare
  me      uuid := public.admin_require();
  author  uuid;
  reasons text[];
  photo   text;
  film    text;
  n       integer;
  base    constant text := 'https://YOUR-PROJECT-REF.supabase.co/storage/v1/object/public/avatars/';
begin
  if decision not in ('removed', 'dismissed') then raise exception 'Unknown decision'; end if;
  if report_kind not in ('post', 'note', 'phrase', 'profile', 'movie_tape', 'movie_segment', 'movie_comment', 'comment', 'story_comment') then
    raise exception 'Unknown kind';
  end if;

  select array_agg(distinct r.reason), (array_agg(r.author_id order by r.created_at desc))[1]
    into reasons, author
    from public.content_reports r
   where r.kind = report_kind and r.target_id = target and r.status = 'pending';
  if reasons is null then raise exception 'Already decided'; end if;

  update public.content_reports r
     set status = decision, decided_at = now(), decided_by = me
   where r.kind = report_kind and r.target_id = target and r.status = 'pending';
  -- another admin decided it in the meantime: their decision stands
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Already decided'; end if;

  if decision = 'removed' then
    if report_kind = 'post' then
      -- the yes its video once got goes with it: it cannot be put up again
      update public.sync_clips k set state = 'refused', decided_at = now(), decided_by = me
       where k.id = (select x.clip_id from public.sync_extras x where x.post_id = target);
      delete from public.posts p where p.id = target returning p.photo_url into photo;
    elsif report_kind = 'note' then
      delete from public.headline_notes n where n.id = target;
    elsif report_kind = 'phrase' then
      delete from public.phrase_submissions s where s.id = target;
    elsif report_kind = 'movie_tape' then
      select t.wiki into film from public.movie_tapes t where t.id = target for update;
      if film is not null then perform public.movie_film_drop(film, me); end if;
    elsif report_kind = 'movie_segment' then
      delete from public.movie_segments g where g.id = target;
    elsif report_kind = 'movie_comment' then
      delete from public.movie_comments c where c.id = target;
    elsif report_kind = 'comment' then
      delete from public.sync_comments c where c.id = target returning c.photo_url into photo;
    elsif report_kind = 'story_comment' then
      delete from public.story_comments c where c.id = target;
    else
      update public.profiles p set links = '[]'::jsonb where p.id = target;
    end if;
  end if;

  perform public.admin_log('content:' || report_kind || ':' || decision, author,
    jsonb_build_object('target', target, 'reasons', reasons));

  -- only a file in the author's own folder of the public bucket is handed back
  if photo is not null and author is not null and left(photo, char_length(base)) = base
     and substr(photo, char_length(base) + 1) like author::text || '/%' then
    return query select substr(photo, char_length(base) + 1), author;
  else
    return query select null::text, author;
  end if;
end;
$$;

-- a list of its own, as Movies has, so that an Admin page from before this never meets a kind it cannot show
create or replace function public.admin_comment_queue(lim integer default 100)
returns table (kind text, target_id uuid, author_id uuid, author_name text, author_status text, snapshot text, still_there boolean, reasons text[], details text[], report_count integer, first_report timestamp with time zone)
language plpgsql
stable
security definer
set search_path = 'public'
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
             where x.status = 'pending' and x.kind in ('comment', 'story_comment')) r
     group by r.kind, r.target_id
  )
  select g.k, g.t, g.aid, g.aname, p.status, g.snap,
         case g.k
           when 'comment' then exists (select 1 from public.sync_comments x where x.id = g.t)
           else exists (select 1 from public.story_comments x where x.id = g.t)
         end,
         g.rs, g.ds, g.n, g.first_at
    from g
    left join public.profiles p on p.id = g.aid
   order by g.late, g.child desc, g.first_at
   limit least(greatest(coalesce(lim, 100), 1), 200);
end;
$$;
revoke all on function public.admin_comment_queue(integer) from public, anon, authenticated;
grant execute on function public.admin_comment_queue(integer) to authenticated;

create or replace function public.report_ping_queue()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  j jsonb := to_jsonb(new);
  k text;
  r text;
begin
  begin
    if tg_table_name = 'picture_reviews' then
      k := case when j->>'source' = 'held' then 'held:' else 'picture:' end || coalesce(j->>'kind', '');
      r := case when j->>'source' = 'held' then 'held' else j->>'reason' end;
    elsif tg_table_name = 'story_reports' then
      k := 'story';
      r := j->>'reason';
    elsif tg_table_name = 'content_reports' then
      -- 'movie_tape' as 'movie-tape': the check below knows a dash, not an underscore
      k := 'content:' || replace(coalesce(j->>'kind', ''), '_', '-');
      r := j->>'reason';
    elsif tg_table_name = 'project_reports' then
      k := 'project';
      r := j->>'reason';
    elsif tg_table_name = 'reports' then
      k := case when j->>'forum_message_id' is not null then 'forum' else 'chat' end;
      r := j->>'reason';
    elsif tg_table_name = 'sync_extras' then
      -- a member's video waits to be looked at (an administrator's own does not):
      -- rung for once, however often its post is deleted and made again
      update public.sync_clips c set told = true where c.id::text = j->>'clip_id' and c.state = 'waiting' and not c.told;
      if not found then return null; end if;
      k := 'held:clip';
      r := 'held';
    else
      return null;
    end if;
    -- fixed words only: anything a member could have typed becomes 'other'
    r := lower(coalesce(r, 'other'));
    if r !~ '^[a-z-]{1,24}$' then r := 'other'; end if;
    if k !~ '^[a-z:-]{1,32}$' then k := 'other'; end if;
    insert into public.report_pings (kind, reason) values (k, r);
  exception when others then
    raise warning 'report_ping_queue: %', sqlerrm;
    return null;
  end;

  begin
    perform net.http_post(
      url := 'https://YOUR-SITE.example/api/cron/report-pings',
      body := '{}'::jsonb,
      headers := '{"content-type": "application/json"}'::jsonb,
      timeout_milliseconds := 5000
    );
  exception when others then
    raise warning 'report_ping_queue (ping): %', sqlerrm;
  end;
  return null;
end;
$$;
drop trigger if exists report_ping_queue on public.sync_extras;
create trigger report_ping_queue after insert on public.sync_extras
  for each row when (new.kind = 'clip') execute function public.report_ping_queue();

-- ---------------------------------------------------------------------
-- 12. Movies: the type of a film, and its trailer
-- ---------------------------------------------------------------------

alter table public.movie_tapes add column if not exists type text;
alter table public.movie_tapes add column if not exists trailer text;
alter table public.movie_tapes drop constraint if exists movie_tapes_type_check;
alter table public.movie_tapes add constraint movie_tapes_type_check
  check (type is null or type in ('action', 'war', 'spy', 'scifi', 'comedy', 'family', 'drama', 'horror', 'documentary'));
alter table public.movie_tapes drop constraint if exists movie_tapes_trailer_check;
alter table public.movie_tapes add constraint movie_tapes_trailer_check
  check (trailer is null or trailer ~ '^[A-Za-z0-9_-]{11}$');

create or replace function public.movie_tape_add(member uuid, facts jsonb)
returns jsonb
language plpgsql
security definer
set search_path = 'public'
as $$
declare
  film  text := facts ->> 'wiki';
  named text := facts ->> 'title';
  maker text := facts ->> 'director';
  about text := facts ->> 'blurb';
  t     public.movie_tapes;
begin
  if film is null then raise exception 'A film is known by its Wikipedia title, and there is none'; end if;
  if not exists (select 1 from public.profiles p where p.id = member) then raise exception 'That account is not there any more'; end if;
  perform public.account_check(member);

  select * into t from public.movie_tapes m where m.wiki = film or m.imdb = facts ->> 'imdb' order by m.wiki = film desc limit 1;
  if found then return to_jsonb(t) || jsonb_build_object('is_new', false); end if;

  if exists (select 1 from public.movie_removed r where r.wiki = film or r.imdb = facts ->> 'imdb') and not public.is_admin(member) then
    raise exception 'An administrator took that film off the shelves';
  end if;
  if not (select c.ok from public.movie_words_check(named, array['hate']) c) then
    raise exception 'That title cannot go on the shelves';
  end if;
  if not (select c.ok from public.movie_words_check(maker, array['personal', 'link', 'hate']) c) then maker := null; end if;
  if not (select c.ok from public.movie_words_check(replace(about, named, '')) c) then about := null; end if;

  perform public.movie_pace(member, 'films', 10, 10);

  insert into public.movie_tapes (wiki, title, year, director, minutes, imdb, poster, blurb, shelf, type, trailer, added_by, earns)
  values (film, named, (facts ->> 'year')::integer, maker, (facts ->> 'minutes')::integer,
          facts ->> 'imdb', facts ->> 'poster', about, facts ->> 'shelf', facts ->> 'type', facts ->> 'trailer', member, coalesce((facts ->> 'earns')::boolean, true))
  on conflict do nothing   -- on the film, its id or its IMDb number
  returning * into t;
  if found then
    delete from public.movie_removed r where r.wiki = film or r.imdb = facts ->> 'imdb';   -- put back by an administrator
    return to_jsonb(t) || jsonb_build_object('is_new', true);
  end if;

  -- somebody else put the same film up in the same moment: theirs stands
  select * into t from public.movie_tapes m where m.wiki = film or m.imdb = facts ->> 'imdb' order by m.wiki = film desc limit 1;
  if not found then raise exception 'That film was just taken down. Try again'; end if;
  return to_jsonb(t) || jsonb_build_object('is_new', false);
end;
$$;

notify pgrst, 'reload schema';

commit;

-- ---------------------------------------------------------------------
-- Undo. This takes away what members made with it: the videos, link cards,
-- shared finds, story comments, photos in chats and the points of posts and
-- comments. Copy the lines without the marks in front, and first put back the
-- functions named below as they stand in the files they were in before:
--   20260820140000  forum_messages_list
--   20261216020000  avatars_room_for
--   20261217040000  avatars_room_for_member
--   20261217160000  pictures_orphan_list
--   20261223120000  points_of, leaderboard_top_page, member_profile, content_report, admin_content_decide, report_ping_queue, movie_tape_add
--   20261223180000  check_sync_text, bell_full, social_notifications_list, social_unread_count
--
-- drop trigger if exists z_like_the_find on public.sync_likes;
-- drop trigger if exists a_reaction_rules on public.message_reactions;
-- drop trigger if exists a_reaction_rules on public.forum_message_reactions;
-- drop trigger if exists report_keeps_photo on public.reports;
-- drop trigger if exists comment_photo on public.sync_comments;
-- drop trigger if exists z_withdrawn on public.stories;
-- drop trigger if exists z_earn on public.posts;
-- drop trigger if exists z_unearn on public.posts;
-- drop trigger if exists z_earn on public.stories;
-- drop trigger if exists z_unearn on public.stories;
-- drop trigger if exists z_earn on public.sync_comments;
-- drop trigger if exists z_unearn on public.sync_comments;
-- drop trigger if exists z_earn on public.movie_comments;
-- drop trigger if exists z_unearn on public.movie_comments;
-- drop trigger if exists z_earn on public.headline_notes;
-- drop trigger if exists z_unearn on public.headline_notes;
-- drop trigger if exists z_heart_forgotten on public.phrase_reactions;
-- alter table public.posts drop constraint if exists posts_photo_plain;
-- drop index if exists public.message_reactions_member, public.forum_message_reactions_member;
-- alter policy reactions_select_all on public.phrase_reactions using (true);
-- drop policy if exists chat_photos_read on storage.objects;
-- drop policy if exists clips_read on storage.objects;
-- delete from public.posts where char_length(btrim(body)) = 0 and photo_url is null;
-- delete from public.sync_comments where body !~ '[^[:space:]]';
-- delete from public.message_reactions where reaction not in ('heart', 'like', 'laugh', 'ccru');
-- delete from public.forum_message_reactions where reaction not in ('heart', 'like', 'laugh', 'ccru');
-- delete from public.social_notifications where kind in ('sync_find', 'sync_clip_up', 'sync_clip_refused', 'story_comment', 'points');
-- delete from public.content_reports where kind in ('comment', 'story_comment');
-- delete from public.movie_post_log where what in ('story comments', 'posts', 'link pictures');
-- drop table if exists public.sync_extras, public.link_cards, public.sync_clips, public.story_comments, public.message_photos, public.point_awards, cyphers_internal.find_hearts cascade;
-- alter table public.posts drop constraint posts_not_empty, drop column extra, add constraint posts_not_empty CHECK (((char_length(btrim(body)) > 0) OR (photo_url IS NOT NULL)));
-- alter table public.sync_comments drop constraint sync_comments_body_check, drop column photo_url, add constraint sync_comments_body_check CHECK ((((length(body) >= 1) AND (length(body) <= 500)) AND (body ~ '[^[:space:]]'::text)));
-- alter table public.reports drop column photo_path;
-- alter table public.movie_tapes drop column type, drop column trailer;
-- alter table public.message_reactions drop constraint message_reactions_kind, add constraint message_reactions_kind CHECK ((reaction = ANY (ARRAY['heart'::text, 'like'::text, 'laugh'::text, 'ccru'::text])));
-- alter table public.forum_message_reactions drop constraint forum_message_reactions_kind, add constraint forum_message_reactions_kind CHECK ((reaction = ANY (ARRAY['heart'::text, 'like'::text, 'laugh'::text, 'ccru'::text])));
-- alter table public.movie_post_log drop constraint movie_post_log_what_check, add constraint movie_post_log_what_check CHECK ((what = ANY (ARRAY['films'::text, 'segments'::text, 'comments'::text, 'reposts'::text])));
-- alter table public.content_reports drop constraint content_reports_kind_check, add constraint content_reports_kind_check CHECK ((kind = ANY (ARRAY['post'::text, 'note'::text, 'phrase'::text, 'profile'::text, 'movie_tape'::text, 'movie_segment'::text, 'movie_comment'::text])));
-- alter table public.social_notifications drop constraint social_notifications_kind_check, add constraint social_notifications_kind_check CHECK ((kind = ANY (ARRAY['project_approved'::text, 'project_declined'::text, 'project_removed'::text, 'credit_request'::text, 'credit_confirmed'::text, 'credit_declined'::text, 'stream_approved'::text, 'stream_declined'::text, 'stream_cancelled'::text, 'stream_invite'::text, 'invite_accepted'::text, 'invite_declined'::text, 'project_submitted'::text, 'stream_submitted'::text, 'friend_received'::text, 'friend_sent'::text, 'friend_accepted'::text, 'sync_like'::text, 'sync_comment'::text, 'sync_repost'::text, 'sync_quote'::text, 'sync_reply'::text, 'sync_mention'::text])));
-- drop function if exists public.sync_post(text,text,jsonb,uuid,jsonb,text,uuid), public.sync_extras_of(uuid[]), public.link_card_put(jsonb), public.link_picture_room(uuid), public.clip_start(uuid,text,bigint,numeric,integer,integer), public.clip_ready(uuid,uuid,bigint), public.clip_can_watch(text), public.admin_clip_queue(integer), public.admin_clip_decide(uuid,text), public.story_comments_list(uuid), public.story_comment_add(uuid,text), public.story_comment_remove(uuid), public.one_emoji(text), public.chat_photo_can_see(text), public.admin_report_photo(uuid), public.chat_photo_room(uuid), public.chat_photo_send(text,uuid,text,text,uuid,uuid[],integer,integer), public.loose_ends_tidy(), public.bell_list(integer), public.bell_unread(), public.admin_comment_queue(integer);
-- drop function if exists cyphers_internal.check_comment_photo(), cyphers_internal.story_open_to_me(uuid), cyphers_internal.message_reaction_rules(), cyphers_internal.report_keeps_photo(), cyphers_internal.points_line(uuid,timestamptz,boolean), cyphers_internal.earn(), cyphers_internal.unearn(), cyphers_internal.like_the_find(), cyphers_internal.heart_forgotten();
--
-- The buckets chat-photos and clips stay: empty them in the dashboard first.
-- ---------------------------------------------------------------------
