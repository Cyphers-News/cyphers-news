-- =====================================================================
-- Stories hardening.
--
-- Needs 20261216020000_social_stories.sql.
-- After it runs, story photos can only be stored by the server, so a copy
-- of the site without SUPABASE_SECRET_KEY (local development) can no
-- longer post photo stories. Words-only stories still work there.
--
-- What changes
--   H1  Members can no longer write, overwrite or delete files in their
--       own <member>/stories/ folder directly. Before, a member could skip
--       the upload route's checks (and the explicit-picture check) by
--       uploading straight to the bucket, swap a story's photo after
--       posting it, or swap or delete a reported photo before a moderator
--       looked. Story photos are now stored and deleted by the server only
--       (/api/upload/image, /api/stories/delete, /api/admin/stories, the
--       daily clean-up). Avatars, headers, post photos and covers are not
--       changed here: 20261217090000_avatars_bucket_lock.sql does those.
--       avatars_room_for_member: the per-member file caps, for the server.
--   M1  stories_feed hands no photo URL for a held story, and the server
--       moves a held or author-withdrawn story's photo into the private
--       picture-review bucket (story_photo_state tells it when).
--   M2  "Involves a child" reports: at most 3 a day per member, so one
--       member cannot hide everyone's stories. Admins now see who reported
--       and how many of their earlier story reports were dismissed. Both
--       read story_report_log, which the daily clean-up does not empty
--       when it deletes expired stories (their reports go with them).
--   L3  story_post takes only a photo uploaded in the last 6 hours, so an
--       old file that survived a removal cannot be posted again.
--   L4  The posting limit counts from a log that deleting does not empty.
--   L6  stories_sweep_done hands back the paths of the rows it deleted, so
--       the clean-up deletes only those photos.
--   L2  job_runs: the clean-up records each successful run; /moderation
--       warns when the last one is over 36 hours old.
--   Info: story_delete and admin_story_decide lock the story row (no race
--       with a report or a second admin); story_report locks it too; the
--       feed is empty for an account that is not in good standing; a
--       "Keep it" decision no longer copies the story's words into the
--       admin log; story_held's parameter is written out in full.
--
-- Two functions change their result columns (admin_story_queue gains
-- reporters; admin_story_decide gains kept_path and kept_live;
-- stories_sweep_done returns paths, not a count), so those three are
-- dropped and made again, with the same grants.
--
-- Non-destructive: no rows or files are deleted by this file. Three small
-- tables added (story_post_log, story_report_log, job_runs), none readable
-- by members. Safe to run more than once.
-- Undo: see the end of this file.
-- =====================================================================

-- 1. Storage: members keep their own folder, minus stories/.
--    Each policy is only remade if it is there now, so running this after
--    the bucket lock does not bring back the insert or update policy.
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
        and (storage.foldername(name))[2] is distinct from 'stories'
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
        and (storage.foldername(name))[2] is distinct from 'stories'
      )
      with check (
        bucket_id = 'avatars'
        and (storage.foldername(name))[1] = (select auth.uid())::text
        and (storage.foldername(name))[2] is distinct from 'stories'
      );
  end if;

  if exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'avatars_delete_own_folder') then
    drop policy "avatars_delete_own_folder" on storage.objects;
    create policy "avatars_delete_own_folder"
      on storage.objects for delete
      to authenticated
      using (
        bucket_id = 'avatars'
        and (storage.foldername(name))[1] = (select auth.uid())::text
        and (storage.foldername(name))[2] is distinct from 'stories'
      );
  end if;
end
$pol$;

-- 2. The per-member file caps, for the server's upload route. The same
--    branches as avatars_room_for, for a named member, and the path must be
--    in that member's own folder.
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
              then (select count(*) from mine where mine.sub = 'posts') < 40
            when (storage.foldername(avatars_room_for_member.path))[2] = 'covers'
              then (select count(*) from mine where mine.sub = 'covers') < 20
            when (storage.foldername(avatars_room_for_member.path))[2] = 'stories'
              then (select count(*) from mine where mine.sub = 'stories') < 30
            else (select count(*) from mine
                   where mine.sub is distinct from 'posts'
                     and mine.sub is distinct from 'covers'
                     and mine.sub is distinct from 'stories') < 10
          end
     );
$$;
revoke all on function public.avatars_room_for_member(uuid, text) from public, anon, authenticated;
grant execute on function public.avatars_room_for_member(uuid, text) to service_role;

-- 3. A log of story posts that deleting a story does not empty (L4).
create table if not exists public.story_post_log (
  user_id uuid not null references auth.users (id) on delete cascade,
  at      timestamptz not null default now()
);
create index if not exists story_post_log_recent on public.story_post_log (user_id, at desc);
alter table public.story_post_log enable row level security;
revoke all on public.story_post_log from public, anon, authenticated;

-- 3b. A log of story reports and their outcomes (M2). story_reports rows go
--     when their story is deleted, so limits and "dismissed before" counted
--     from them would reset every day. One row per report sent (outcome
--     null) and one per report decided (outcome 'removed' or 'dismissed').
--     Goes with the reporter's account; trimmed by the daily clean-up.
create table if not exists public.story_report_log (
  reporter_id uuid not null references auth.users (id) on delete cascade,
  reason      text not null,
  outcome     text check (outcome in ('removed', 'dismissed')),
  at          timestamptz not null default now()
);
create index if not exists story_report_log_recent on public.story_report_log (reporter_id, at desc);
alter table public.story_report_log enable row level security;
revoke all on public.story_report_log from public, anon, authenticated;

-- 4. Scheduled jobs: when each last ran to the end (L2).
create table if not exists public.job_runs (
  name  text primary key check (char_length(name) <= 40),
  ok_at timestamptz not null default now()
);
alter table public.job_runs enable row level security;
revoke all on public.job_runs from public, anon, authenticated;

create or replace function public.job_ran(job text)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.job_runs (name, ok_at) values (job_ran.job, now())
  on conflict (name) do update set ok_at = excluded.ok_at;
$$;
revoke all on function public.job_ran(text) from public, anon, authenticated;
grant execute on function public.job_ran(text) to service_role;

create or replace function public.admin_job_runs()
returns table (name text, ok_at timestamptz, hours_since numeric)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.admin_require();
  return query
  select j.name, j.ok_at, round((extract(epoch from now() - j.ok_at) / 3600)::numeric, 1)
    from public.job_runs j order by j.name;
end;
$$;
revoke all on function public.admin_job_runs() from public, anon, authenticated;
grant execute on function public.admin_job_runs() to authenticated;

-- 5. story_held: the same rule, its parameter written out in full.
create or replace function public.story_held(story uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.story_reports q
                  where q.story_id = story_held.story and q.status = 'pending' and q.reason = 'minor')
      or (select count(*) from public.story_reports q
           where q.story_id = story_held.story and q.status = 'pending') >= 3;
$$;
revoke all on function public.story_held(uuid) from public, anon, authenticated;

-- 6. The feed: nothing for an account that is not in good standing; held is
--    worked out once per story; a held story (only ever your own here) comes
--    back without its photo, which the server has moved somewhere private.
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
  if me is null or not public.account_active(me) then return; end if;
  return query
  select s.id, s.user_id, mc.display_name, mc.avatar,
         s.user_id <> me and public.are_friends(me, s.user_id),
         s.user_id = me,
         s.body,
         case when s.photo_path is null or h.held then null
              else 'https://YOUR-PROJECT-REF.supabase.co/storage/v1/object/public/avatars/' || s.photo_path end,
         s.bg, s.audience, s.created_at, s.expires_at,
         h.held
    from public.stories s
    cross join lateral (select public.story_held(s.id) as held) h
    left join public.member_cards mc on mc.id = s.user_id
   where s.expires_at > now()
     and not s.withdrawn
     and public.story_can_see(s.user_id, s.audience)
     and (s.user_id = me or not h.held)
   order by s.created_at desc
   limit least(greatest(coalesce(lim, 200), 1), 300);
end;
$$;
revoke all on function public.stories_feed(integer) from public, anon, authenticated;
grant execute on function public.stories_feed(integer) to authenticated;

-- 7. Post a story. As before, plus: the photo must have been uploaded in the
--    last 6 hours (L3), and the 3-a-minute and 30-a-day limits count from
--    story_post_log, which deleting a story does not empty (L4).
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
    if not exists (select 1 from storage.objects o
                    where o.bucket_id = 'avatars' and o.name = path
                      and o.created_at > now() - interval '6 hours') then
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
  if (select count(*) from public.story_post_log l
       where l.user_id = me and l.at > now() - interval '1 minute') >= 3 then
    raise exception 'Slow down a little';
  end if;
  if (select count(*) from public.story_post_log l
       where l.user_id = me and l.at > now() - interval '1 day') >= 30 then
    raise exception 'That is a lot of stories for one day. Try again tomorrow';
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
  insert into public.story_post_log (user_id) values (me);
  return new_id;
end;
$$;
revoke all on function public.story_post(text, text, text, text) from public, anon, authenticated;
grant execute on function public.story_post(text, text, text, text) to authenticated;

-- 8. Take your own story down. As before, with the row locked, so a report
--    arriving at the same moment is either seen (the story is kept for the
--    moderator) or waits until the story is gone.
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
  select * into r from public.stories s where s.id = story_delete.story and s.user_id = me for update;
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

-- 9. Report a story. As before, with the row locked against a delete at the
--    same moment, and at most 3 "involves a child" reports a day per member
--    (M2). Returns 'ok', 'duplicate' or 'limit'.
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
  select * into r from public.stories s
   where s.id = story_report.story and s.expires_at > now() and not s.withdrawn
   for share;
  if not found or not public.story_can_see(r.user_id, r.audience) then raise exception 'That story is no longer up'; end if;
  if r.user_id = me then raise exception 'That is your own story'; end if;
  if why not in ('sexual', 'minor', 'graphic', 'hateful', 'impersonation', 'other') then raise exception 'Unknown reason'; end if;
  if more is not null and char_length(more) > 500 then raise exception 'Keep the note under 500 characters'; end if;

  if exists (select 1 from public.story_reports q where q.story_id = r.id and q.reporter_id = me) then
    return 'duplicate';
  end if;
  -- counted from the log: deleting a story deletes its reports
  if (select count(*) from public.story_report_log l
       where l.reporter_id = me and l.outcome is null and l.at > now() - interval '1 hour') >= 10 then
    return 'limit';
  end if;
  if why = 'minor' and (select count(*) from public.story_report_log l
                         where l.reporter_id = me and l.outcome is null and l.reason = 'minor'
                           and l.at > now() - interval '1 day') >= 3 then
    return 'limit';
  end if;

  insert into public.story_reports (story_id, reporter_id, reason, detail)
  values (r.id, me, why, nullif(btrim(coalesce(more, '')), ''))
  on conflict (story_id, reporter_id) do nothing;
  if not found then return 'duplicate'; end if;
  insert into public.story_report_log (reporter_id, reason) values (me, why);
  return 'ok';
end;
$$;
revoke all on function public.story_report(uuid, text, text) from public, anon, authenticated;
grant execute on function public.story_report(uuid, text, text) to authenticated;

-- 10. For the server: where a story's photo is and whether it should be
--     private now (held, or withdrawn by its author while a report waits).
create or replace function public.story_photo_state(story uuid)
returns table (photo_path text, author_id uuid, hide boolean)
language sql
stable
security definer
set search_path = public
as $$
  select s.photo_path, s.user_id,
         exists (select 1 from public.story_reports q where q.story_id = s.id and q.status = 'pending')
         and (s.withdrawn or public.story_held(s.id))
    from public.stories s
   where s.id = story_photo_state.story;
$$;
revoke all on function public.story_photo_state(uuid) from public, anon, authenticated;
grant execute on function public.story_photo_state(uuid) to service_role;

-- 11. Admins: the queue, now with who reported (and how many of their
--     earlier story reports were dismissed).
drop function if exists public.admin_story_queue(integer);
create function public.admin_story_queue(lim integer default 100)
returns table (
  id uuid, user_id uuid, owner_name text, owner_status text, body text, photo_url text,
  bg text, audience text, withdrawn boolean, created_at timestamptz, expires_at timestamptz,
  reasons text[], details text[], report_count integer, first_report timestamptz, reporters text[])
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
         min(q.created_at),
         array_agg(
           coalesce(rp.username, rp.discord_username, 'Member')
           || coalesce(' (' || nullif((select count(*) from public.story_report_log d
                                        where d.reporter_id = q.reporter_id and d.outcome = 'dismissed'), 0)::text
                       || ' dismissed before)', '')
           order by q.created_at)
    from public.story_reports q
    join public.stories s on s.id = q.story_id
    left join public.profiles p on p.id = s.user_id
    left join public.profiles rp on rp.id = q.reporter_id
   where q.status = 'pending'
   group by s.id, p.id
   order by bool_or(q.reason = 'minor') desc, min(q.created_at)
   limit least(greatest(coalesce(lim, 100), 1), 200);
end;
$$;
revoke all on function public.admin_story_queue(integer) from public, anon, authenticated;
grant execute on function public.admin_story_queue(integer) to authenticated;

-- 12. Admins: decide. As before, with the row locked (two admins cannot
--     both decide), and: a "Keep it" no longer copies the words into the
--     admin log; kept_path / kept_live tell /api/admin/stories where a kept
--     story's photo is and whether to put it back on show (the story is
--     still up) or delete it (expired or withdrawn).
drop function if exists public.admin_story_decide(uuid, text);
create function public.admin_story_decide(story uuid, decision text)
returns table (photo_path text, author_id uuid, kept_path text, kept_live boolean)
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
  select * into r from public.stories s where s.id = admin_story_decide.story for update;
  if not found then raise exception 'No such story'; end if;
  select array_agg(distinct q.reason) into reasons
    from public.story_reports q where q.story_id = r.id and q.status = 'pending';
  if reasons is null then raise exception 'Already decided'; end if;

  with decided as (
    update public.story_reports q
       set status = decision, decided_at = now(), decided_by = me
     where q.story_id = r.id and q.status = 'pending'
    returning q.reporter_id, q.reason
  )
  insert into public.story_report_log (reporter_id, reason, outcome)
  select d.reporter_id, d.reason, decision from decided d;
  perform public.admin_log('story:' || decision, r.user_id,
    jsonb_build_object('story', r.id, 'reasons', reasons,
                       'words', case when decision = 'removed' then r.body end,
                       'photo', r.photo_path is not null));

  if decision = 'removed' then
    delete from public.stories s where s.id = r.id;
    return query select r.photo_path, r.user_id, null::text, false;
  else
    return query select null::text, r.user_id, r.photo_path, (not r.withdrawn and r.expires_at > now());
  end if;
end;
$$;
revoke all on function public.admin_story_decide(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_story_decide(uuid, text) to authenticated;

-- 13. The clean-up's delete hands back the photo paths of the rows it
--     actually deleted (L6), and trims the post log to its last two days.
drop function if exists public.stories_sweep_done(uuid[]);
create function public.stories_sweep_done(ids uuid[])
returns table (path text)
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.story_post_log l where l.at < now() - interval '2 days';
  -- report events are only needed for a day's limits; outcomes for a year
  delete from public.story_report_log l
   where (l.outcome is null and l.at < now() - interval '2 days') or l.at < now() - interval '1 year';
  return query
  with gone as (
    delete from public.stories s
     where s.id = any(stories_sweep_done.ids)
       and (s.expires_at < now() or s.withdrawn)
       and not exists (select 1 from public.story_reports q where q.story_id = s.id and q.status = 'pending')
    returning s.photo_path
  )
  select gone.photo_path from gone;
end;
$$;
revoke all on function public.stories_sweep_done(uuid[]) from public, anon, authenticated;
grant execute on function public.stories_sweep_done(uuid[]) to service_role;

-- 14. The clean-up's list also finds private copies with no story (story
--     photos moved to picture-review while held or withdrawn). When an
--     account is deleted its stories go with it, so nothing else would ever
--     delete those copies. Never a file a picture review still points to.
--     Same columns as before, so replaced in place.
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
    where o.bucket_id in ('avatars', 'picture-review')
      and (storage.foldername(o.name))[2] = 'stories'
      and o.created_at < now() - interval '1 day'
      and not exists (select 1 from public.stories s where s.photo_path = o.name)
      and not exists (select 1 from public.picture_reviews r where r.review_path = o.name)
    limit least(greatest(coalesce(lim, 500), 1), 1000));
$$;
revoke all on function public.stories_sweep_list(integer) from public, anon, authenticated;
grant execute on function public.stories_sweep_list(integer) to service_role;

-- Undo (puts Stories back as 20261216020000 left it):
--   * Storage: leave section 1 as it is. It only narrows what members may write.
--   * Re-run sections 4 to 11 of 20261216020000_social_stories.sql (functions
--     story_held .. stories_sweep_done, stories_sweep_list among them); for admin_story_queue,
--     admin_story_decide and stories_sweep_done drop the new ones first:
--       drop function if exists public.admin_story_queue(integer);
--       drop function if exists public.admin_story_decide(uuid, text);
--       drop function if exists public.stories_sweep_done(uuid[]);
--   * drop function if exists public.story_photo_state(uuid);
--   * drop function if exists public.admin_job_runs();
--   * drop function if exists public.job_ran(text);
--   * drop function if exists public.avatars_room_for_member(uuid, text);
--   * drop table if exists public.job_runs;
--   * drop table if exists public.story_post_log;
--   * drop table if exists public.story_report_log;
