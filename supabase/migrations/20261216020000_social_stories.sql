-- =====================================================================
-- Stories.
--
-- 24-hour status and photo posts, shown as a rail of rings on Sync and on
-- Livestream.
--
-- What this adds
--   * public.stories        one status or photo, up for 24 hours
--   * public.story_reports  members' reports, which admins work through on
--                           /moderation (a Stories section)
--   * 10 functions: story_can_see and story_held (internal), stories_feed,
--     story_post, story_delete, story_report, admin_story_queue,
--     admin_story_decide, stories_sweep_list and stories_sweep_done (the
--     daily clean-up, service key only).
--
-- What it changes (one existing function, widened, nothing dropped)
--   * avatars_room_for: story photos get their own folder (<member>/stories/)
--     and their own cap of 30, so stories never eat into the room for
--     avatars, headers, post photos or covers. The other branches are
--     exactly as 20261215030000_social_discover.sql left them.
--
-- How it fits together
--   * A photo goes through /api/upload/image (kind "story": sniffed,
--     rebuilt as WebP without metadata, explicit-image check, borderline
--     refused), stored in the member's own stories/ folder. story_post then
--     takes the photo's address, checks it is that member's own upload, and
--     checks the words against the chat rules (mod_check).
--   * Who sees a story: its author; their friends; and, when the story is
--     for "Members" and the profile is public, every signed-in member.
--     Never across a block, and never a suspended or banned member's.
--   * After 24 hours a story stops showing at once (stories_feed checks the
--     time). Once a day, /api/cron/stories deletes the old rows and their
--     photos with the server's service key, plus any story photo left a day
--     with no story (an upload that was never posted).
--   * A reported story is kept, photo and all, until an admin decides, and
--     hides from everyone but its author once three members report it, or
--     one reports it as involving a child. If its author deletes it while a
--     report waits, it is hidden but kept for the moderator.
--
-- Members have no access to either table: only these functions touch them.
-- Additive apart from avatars_room_for. Safe to run more than once.
-- =====================================================================

-- 1. Stories
create table if not exists public.stories (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  body        text check (body is null or char_length(body) between 1 and 200),
  photo_path  text unique
              check (photo_path is null or photo_path ~ '^[0-9a-f-]{36}/stories/[A-Za-z0-9._-]+\.webp$'),
  bg          text not null default 'night' check (bg in ('night', 'ice', 'silver', 'gold', 'rose', 'sea')),
  audience    text not null default 'members' check (audience in ('members', 'friends')),
  withdrawn   boolean not null default false,   -- deleted by its author while a report waited
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '24 hours',
  check (body is not null or photo_path is not null),
  check (photo_path is null or split_part(photo_path, '/', 1) = user_id::text)
);
create index if not exists stories_live on public.stories (expires_at desc);
create index if not exists stories_by_member on public.stories (user_id, created_at desc);

alter table public.stories enable row level security;
revoke all on public.stories from public, anon, authenticated;

-- 2. Reports of a story
create table if not exists public.story_reports (
  id          uuid primary key default gen_random_uuid(),
  story_id    uuid not null references public.stories (id) on delete cascade,
  reporter_id uuid not null references auth.users (id) on delete cascade,
  reason      text not null check (reason in ('sexual', 'minor', 'graphic', 'hateful', 'impersonation', 'other')),
  detail      text check (detail is null or char_length(detail) <= 500),
  status      text not null default 'pending' check (status in ('pending', 'removed', 'dismissed')),
  created_at  timestamptz not null default now(),
  decided_at  timestamptz,
  decided_by  uuid references auth.users (id) on delete set null,
  unique (story_id, reporter_id)
);
create index if not exists story_reports_pending on public.story_reports (story_id) where status = 'pending';
create index if not exists story_reports_by_reporter on public.story_reports (reporter_id, created_at desc);

alter table public.story_reports enable row level security;
revoke all on public.story_reports from public, anon, authenticated;

-- 3. Internal: may the signed-in member see a story by this author, for this audience?
create or replace function public.story_can_see(author uuid, aud text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select author = (select auth.uid())
      or (
        (select auth.uid()) is not null
        and public.member_content_visible(author, false)   -- no block either way
        and public.member_in_good_standing(author)
        and (
          public.are_friends((select auth.uid()), author)
          or (aud = 'members'
              and coalesce((select p.public_profile from public.profiles p where p.id = author), true))
        )
      );
$$;
revoke all on function public.story_can_see(uuid, text) from public, anon, authenticated;

-- 4. Internal: is a story hidden while a moderator looks? Three members
--    reported it, or one said it involves a child.
create or replace function public.story_held(story uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.story_reports q
                  where q.story_id = story and q.status = 'pending' and q.reason = 'minor')
      or (select count(*) from public.story_reports q
           where q.story_id = story and q.status = 'pending') >= 3;
$$;
revoke all on function public.story_held(uuid) from public, anon, authenticated;

-- 5. The stories a member can see now, newest first. Their own come back
--    even when held, with held = true, so the page can say so.
create or replace function public.stories_feed(lim integer default 200)
returns table (
  id uuid, user_id uuid, author_name text, author_avatar text, friend boolean, mine boolean,
  body text, photo_url text, bg text, audience text, created_at timestamptz, expires_at timestamptz, held boolean)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then return; end if;
  return query
  select s.id, s.user_id, mc.display_name, mc.avatar,
         s.user_id <> me and public.are_friends(me, s.user_id),
         s.user_id = me,
         s.body,
         case when s.photo_path is null then null
              else 'https://YOUR-PROJECT-REF.supabase.co/storage/v1/object/public/avatars/' || s.photo_path end,
         s.bg, s.audience, s.created_at, s.expires_at,
         public.story_held(s.id)
    from public.stories s
    left join public.member_cards mc on mc.id = s.user_id
   where s.expires_at > now()
     and not s.withdrawn
     and public.story_can_see(s.user_id, s.audience)
     and (s.user_id = me or not public.story_held(s.id))
   order by s.created_at desc
   limit least(greatest(coalesce(lim, 200), 1), 300);
end;
$$;
revoke all on function public.stories_feed(integer) from public, anon, authenticated;
grant execute on function public.stories_feed(integer) to authenticated;

-- 6. Post a story: words, a photo, or both. The photo must already be the
--    member's own upload in their stories/ folder (the upload route checked
--    and cleaned it). Ten up at once at most.
create or replace function public.story_post(
  words text default null, photo text default null,
  background text default 'night', who text default 'members')
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  me     uuid := (select auth.uid());
  base   constant text := 'https://YOUR-PROJECT-REF.supabase.co/storage/v1/object/public/avatars/';
  clean  text;
  path   text;
  chk    record;
  new_id uuid;
begin
  if me is null then raise exception 'Log in first'; end if;
  perform public.account_check(me);

  clean := nullif(btrim(regexp_replace(coalesce(words, ''), '[^\S\r\n]+', ' ', 'g')), '');
  if clean is not null and char_length(clean) > 200 then raise exception 'Keep it under 200 characters'; end if;

  photo := nullif(btrim(coalesce(photo, '')), '');
  if photo is not null then
    if photo !~ ('^https://YOUR-PROJECT-REF\.supabase\.co/storage/v1/object/public/avatars/'
                 || me::text || '/stories/[A-Za-z0-9._-]+\.webp$') then
      raise exception 'Upload the photo here first';
    end if;
    path := substr(photo, char_length(base) + 1);
    if not exists (select 1 from storage.objects o where o.bucket_id = 'avatars' and o.name = path) then
      raise exception 'Upload the photo here first';
    end if;
    if exists (select 1 from public.stories s where s.photo_path = path) then
      raise exception 'That photo is a story already';
    end if;
  end if;

  if clean is null and path is null then raise exception 'Add a photo or write something'; end if;
  if coalesce(background, 'night') not in ('night', 'ice', 'silver', 'gold', 'rose', 'sea') then
    raise exception 'Unknown background';
  end if;
  if coalesce(who, 'members') not in ('members', 'friends') then raise exception 'Unknown audience'; end if;

  if (select count(*) from public.stories s
       where s.user_id = me and s.expires_at > now() and not s.withdrawn) >= 10 then
    raise exception 'You have 10 stories up already. Delete one first';
  end if;
  if (select count(*) from public.stories s
       where s.user_id = me and s.created_at > now() - interval '1 minute') >= 3 then
    raise exception 'Slow down a little';
  end if;

  if clean is not null then
    select * into chk from public.mod_check(clean);
    if not chk.ok then
      insert into public.moderation_events (user_id, category, reason, action, length)
        values (me, chk.category, chk.note, 'rejected', char_length(clean));
      raise exception 'Not posted: %', coalesce(chk.note, 'it broke a chat rule');
    end if;
  end if;

  insert into public.stories (user_id, body, photo_path, bg, audience)
  values (me, clean, path, coalesce(background, 'night'), coalesce(who, 'members'))
  returning stories.id into new_id;
  return new_id;
end;
$$;
revoke all on function public.story_post(text, text, text, text) from public, anon, authenticated;
grant execute on function public.story_post(text, text, text, text) to authenticated;

-- 7. Take your own story down. Returns the photo's path for the page to
--    delete from your folder, or null when there is none to delete: no
--    photo, or a report is waiting (then the story is hidden from everyone
--    and kept, photo and all, for the moderator).
create or replace function public.story_delete(story uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := (select auth.uid());
  r  public.stories;
begin
  if me is null then raise exception 'Log in first'; end if;
  select * into r from public.stories s where s.id = story and s.user_id = me;
  if not found then raise exception 'No such story'; end if;
  if exists (select 1 from public.story_reports q where q.story_id = r.id and q.status = 'pending') then
    update public.stories s set withdrawn = true where s.id = r.id;
    return null;
  end if;
  delete from public.stories s where s.id = r.id;
  return r.photo_path;
end;
$$;
revoke all on function public.story_delete(uuid) from public, anon, authenticated;
grant execute on function public.story_delete(uuid) to authenticated;

-- 8. Report a story you can see. Returns 'ok', 'duplicate' (you reported
--    it already) or 'limit' (ten reports in the last hour).
create or replace function public.story_report(story uuid, why text default 'other', more text default null)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := (select auth.uid());
  r  public.stories;
begin
  if me is null then raise exception 'Log in to report a story'; end if;
  if not public.account_active(me) then raise exception 'This account cannot send reports'; end if;
  select * into r from public.stories s where s.id = story and s.expires_at > now() and not s.withdrawn;
  if not found or not public.story_can_see(r.user_id, r.audience) then raise exception 'That story is no longer up'; end if;
  if r.user_id = me then raise exception 'That is your own story'; end if;
  if why not in ('sexual', 'minor', 'graphic', 'hateful', 'impersonation', 'other') then raise exception 'Unknown reason'; end if;
  if more is not null and char_length(more) > 500 then raise exception 'Keep the note under 500 characters'; end if;

  if exists (select 1 from public.story_reports q where q.story_id = r.id and q.reporter_id = me) then
    return 'duplicate';
  end if;
  if (select count(*) from public.story_reports q
       where q.reporter_id = me and q.created_at > now() - interval '1 hour') >= 10 then
    return 'limit';
  end if;

  insert into public.story_reports (story_id, reporter_id, reason, detail)
  values (r.id, me, why, nullif(btrim(coalesce(more, '')), ''));
  return 'ok';
end;
$$;
revoke all on function public.story_report(uuid, text, text) from public, anon, authenticated;
grant execute on function public.story_report(uuid, text, text) to authenticated;

-- 9. Admins: reported stories waiting for a decision, one row per story,
--    anything about a child first, then the oldest report first.
create or replace function public.admin_story_queue(lim integer default 100)
returns table (
  id uuid, user_id uuid, owner_name text, owner_status text, body text, photo_url text,
  bg text, audience text, withdrawn boolean, created_at timestamptz, expires_at timestamptz,
  reasons text[], details text[], report_count integer, first_report timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.admin_require();
  return query
  select s.id, s.user_id, coalesce(p.username, p.discord_username, 'Member'), p.status, s.body,
         case when s.photo_path is null then null
              else 'https://YOUR-PROJECT-REF.supabase.co/storage/v1/object/public/avatars/' || s.photo_path end,
         s.bg, s.audience, s.withdrawn, s.created_at, s.expires_at,
         array_agg(distinct q.reason),
         array_remove(array_agg(q.detail order by q.created_at), null),
         count(*)::integer,
         min(q.created_at)
    from public.story_reports q
    join public.stories s on s.id = q.story_id
    left join public.profiles p on p.id = s.user_id
   where q.status = 'pending'
   group by s.id, p.id
   order by bool_or(q.reason = 'minor') desc, min(q.created_at)
   limit least(greatest(coalesce(lim, 100), 1), 200);
end;
$$;
revoke all on function public.admin_story_queue(integer) from public, anon, authenticated;
grant execute on function public.admin_story_queue(integer) to authenticated;

-- 10. Admins: decide. 'removed' deletes the story and hands back its photo
--     path and author, so /api/admin/stories can delete the file with the
--     service key; 'dismissed' clears the reports and the story shows again
--     (until its 24 hours are up). Logged either way, with the words and
--     reasons, so the decision outlives the story.
create or replace function public.admin_story_decide(story uuid, decision text)
returns table (photo_path text, author_id uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  me      uuid := public.admin_require();
  r       public.stories;
  reasons text[];
begin
  if decision not in ('removed', 'dismissed') then raise exception 'Unknown decision'; end if;
  select * into r from public.stories s where s.id = story;
  if not found then raise exception 'No such story'; end if;
  select array_agg(distinct q.reason) into reasons
    from public.story_reports q where q.story_id = r.id and q.status = 'pending';
  if reasons is null then raise exception 'Already decided'; end if;

  update public.story_reports q
     set status = decision, decided_at = now(), decided_by = me
   where q.story_id = r.id and q.status = 'pending';
  perform public.admin_log('story:' || decision, r.user_id,
    jsonb_build_object('story', r.id, 'reasons', reasons, 'words', r.body, 'photo', r.photo_path is not null));

  if decision = 'removed' then
    delete from public.stories s where s.id = r.id;
    return query select r.photo_path, r.user_id;
  else
    return query select null::text, r.user_id;
  end if;
end;
$$;
revoke all on function public.admin_story_decide(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_story_decide(uuid, text) to authenticated;

-- 11. The daily clean-up, for the server's service key only
--     (/api/cron/stories). The list: stories past their 24 hours, or taken
--     down by their author, with no report waiting (story set), and story
--     photos left a day with no story (story null). The route deletes the
--     rows with stories_sweep_done first, then the files: a file that fails
--     to go is picked up again the next day as a leftover.
create or replace function public.stories_sweep_list(lim integer default 500)
returns table (story uuid, path text)
language sql
stable
security definer
set search_path = public
as $$
  (select s.id, s.photo_path
     from public.stories s
    where (s.expires_at < now() or s.withdrawn)
      and not exists (select 1 from public.story_reports q where q.story_id = s.id and q.status = 'pending')
    order by s.expires_at
    limit least(greatest(coalesce(lim, 500), 1), 1000))
  union all
  (select null::uuid, o.name
     from storage.objects o
    where o.bucket_id = 'avatars'
      and (storage.foldername(o.name))[2] = 'stories'
      and o.created_at < now() - interval '1 day'
      and not exists (select 1 from public.stories s where s.photo_path = o.name)
    limit least(greatest(coalesce(lim, 500), 1), 1000));
$$;
revoke all on function public.stories_sweep_list(integer) from public, anon, authenticated;
grant execute on function public.stories_sweep_list(integer) to service_role;

create or replace function public.stories_sweep_done(ids uuid[])
returns integer
language sql
security definer
set search_path = public
as $$
  with gone as (
    delete from public.stories s
     where s.id = any(ids)
       and (s.expires_at < now() or s.withdrawn)
       and not exists (select 1 from public.story_reports q where q.story_id = s.id and q.status = 'pending')
    returning 1
  )
  select count(*)::integer from gone;
$$;
revoke all on function public.stories_sweep_done(uuid[]) from public, anon, authenticated;
grant execute on function public.stories_sweep_done(uuid[]) to service_role;

-- 12. Story photos get their own folder (<member>/stories/) and their own
--     cap of 30. Ten can be up at once, and yesterday's wait for the daily
--     clean-up, so 30 leaves room. The other branches are exactly as they were.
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
              then (select count(*) from mine where mine.sub = 'posts') < 40
            when (storage.foldername(path))[2] = 'covers'
              then (select count(*) from mine where mine.sub = 'covers') < 20
            when (storage.foldername(path))[2] = 'stories'
              then (select count(*) from mine where mine.sub = 'stories') < 30
            else (select count(*) from mine
                   where mine.sub is distinct from 'posts'
                     and mine.sub is distinct from 'covers'
                     and mine.sub is distinct from 'stories') < 10
          end
     );
$$;
revoke all on function public.avatars_room_for(text) from public, anon, authenticated;
grant execute on function public.avatars_room_for(text) to authenticated;
