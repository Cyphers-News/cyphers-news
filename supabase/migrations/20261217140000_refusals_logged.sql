-- =====================================================================
-- Four Social functions answer a refusal by the chat rules as a row
--
-- As chat_group_send does since 20261214040000_platform_audit_fixes.sql:
--   project_submit   Discover: share a project   (20261216010000)
--   stream_request   Livestream: book a stream    (20261216000000)
--   stream_note_add  Livestream: a show note      (20261216000000)
--   story_post       Stories: post a story        (20261217040000)
-- A refusal has made_id null and refused saying why, and is kept in
-- moderation_events. Success answers the new id in made_id. A member with 30
-- refusals in the last hour is stopped, the same as in group chat.
-- Nothing else in the four functions changes, and the guard below stops if
-- they are not the versions from the migrations named above (md5 of each
-- function's body).
--
-- src/lib/social/api.ts (callMade) calls these four. It reads both the old
-- answer (the id) and the new one (made_id / refused).
--
-- The return type changes, so each function is dropped and made again
-- in this one script (the SQL editor runs it as one transaction, so there
-- is no moment without them), and its grants are given again.
--
-- Not destructive: no table, column or row is touched.
-- Undo: drop the four functions, then run their definitions and grants
-- from the three migrations named above again.
-- =====================================================================

do $$
declare
  want constant jsonb := '{"project_submit": ["067be1dbd516a1f2527ad8797ccf47ff", "eee4c53fa0458735209acbcfd3a652c5"], "stream_request": ["805d5e41ffe01bc36c11eca3b4393152", "3e990d4f53de2fa9f46dcbd442bb51ca"], "stream_note_add": ["a8e770e4b3d0efafc62c53158a208c6f", "99df3a96a7a94aafe91aa28e424a64c7"], "story_post": ["74b180bf3724787190432e19b94b4929", "01d2e1730e19724e91fe4cd2cf10855c"]}';
  r record;
  seen integer := 0;
begin
  for r in
    select p.proname, md5(replace(replace(p.prosrc, 'YOUR-PROJECT-REF', ''), 'YOUR-SITE.example', '')) as h
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('project_submit', 'stream_request', 'stream_note_add', 'story_post')
  loop
    seen := seen + 1;
    if not ((want -> r.proname) ? r.h) then
      raise exception 'public.% is not the version this was written from (md5 %). Stop and compare before running.', r.proname, r.h;
    end if;
  end loop;
  if seen <> 4 then
    raise exception 'Expected exactly one of each of the four functions, found %', seen;
  end if;
end $$;


-- ---- 1. project_submit (Discover: share a project) ---------------------

drop function if exists public.project_submit(text, text, text, text, text, boolean, uuid, text, text);

create function public.project_submit(
  title text, url text, category text, description text default null, cover_url text default null,
  made_by_me boolean default true, developer_member uuid default null,
  developer_name text default null, developer_url text default null)
returns table (made_id uuid, refused text)
language plpgsql
security definer
set search_path = public
as $$
declare
  me     uuid := (select auth.uid());
  chk    record;
  piece  text;
  t      text;
  d      text;
  link   text;
  cover  text;
  dname  text;
  durl   text;
  dmem   uuid;
  new_id uuid;
begin
  if me is null then raise exception 'Log in to share a project'; end if;
  perform public.account_check(me);

  t := btrim(regexp_replace(coalesce(title, ''), '\s+', ' ', 'g'));
  if length(t) = 0 then raise exception 'Give the project a name'; end if;
  if length(t) > 80 then raise exception 'The name is too long: 80 characters at most'; end if;

  d := nullif(btrim(regexp_replace(coalesce(description, ''), '[^\S\r\n]+', ' ', 'g')), '');
  if d is not null and length(d) > 400 then raise exception 'Keep the description under 400 characters'; end if;

  link := btrim(coalesce(url, ''));
  if length(link) > 2048 or link !~ '^https://[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+(:[0-9]{1,5})?([/?#][^\s<>"]*)?$' then
    raise exception 'The link must be a full https:// address';
  end if;

  if not exists (select 1 from public.project_categories c where c.slug = project_submit.category and c.active) then
    raise exception 'Pick a category';
  end if;

  -- a cover must be one this member uploaded through the site's picture checks
  cover := nullif(btrim(coalesce(cover_url, '')), '');
  if cover is not null and cover !~ ('^https://YOUR-PROJECT-REF\.supabase\.co/storage/v1/object/public/avatars/'
                                      || me::text || '/covers/[A-Za-z0-9._-]+\.webp$') then
    raise exception 'Upload the cover here first';
  end if;

  if coalesce(made_by_me, true) then
    dmem := me;
  elsif developer_member is not null then
    if developer_member = me then raise exception 'Choose "I made it" for your own project'; end if;
    if not exists (select 1 from public.profiles p where p.id = developer_member) or not public.member_in_good_standing(developer_member) then
      raise exception 'That member cannot be tagged';
    end if;
    if exists (select 1 from public.blocks b
                where (b.blocker_id = me and b.blocked_id = developer_member)
                   or (b.blocker_id = developer_member and b.blocked_id = me)) then
      raise exception 'That member cannot be tagged';
    end if;
    dmem := developer_member;
  else
    dname := btrim(regexp_replace(coalesce(developer_name, ''), '\s+', ' ', 'g'));
    if length(dname) = 0 then raise exception 'Say who made it'; end if;
    if length(dname) > 80 then raise exception 'The maker''s name is too long: 80 characters at most'; end if;
    durl := nullif(btrim(coalesce(developer_url, '')), '');
    if durl is not null and (length(durl) > 2048
        or durl !~ '^https://[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+(:[0-9]{1,5})?([/?#][^\s<>"]*)?$') then
      raise exception 'The maker''s link must be a full https:// address';
    end if;
  end if;

  if (select count(*) from public.projects p where p.submitter_id = me and p.status = 'pending') >= 3 then
    raise exception 'You have 3 projects waiting for a check already. Share more once they are through';
  end if;
  if (select count(*) from public.projects p where p.submitter_id = me and p.created_at > now() - interval '1 day') >= 6 then
    raise exception 'That is a lot of projects for one day. Try again tomorrow';
  end if;

  -- a member with 30 refusals in the last hour, on any path, is stopped
  -- here without a log row, so the log grows by about 30 rows an hour at most
  if (select count(*) from public.moderation_events e
       where e.user_id = me and e.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Slow down: too many of your posts were stopped in the last hour';
  end if;

  -- the name, the description and the maker's name all meet the chat rules
  foreach piece in array array_remove(array[t, d, dname], null) loop
    select * into chk from public.mod_check(piece);
    if not chk.ok then
      insert into public.moderation_events (user_id, category, reason, action, length)
        values (me, chk.category, chk.note, 'rejected', length(piece));
      return query select null::uuid, ('Not shared: ' || coalesce(chk.note, 'it broke a chat rule'))::text;
      return;
    end if;
  end loop;

  insert into public.projects (title, url, description, category, cover_url, submitter_id,
                               developer_member_id, developer_name, developer_url, developer_confirmed)
  values (t, link, d, project_submit.category, cover, me, dmem, dname, durl, coalesce(dmem = me, false))
  returning id into new_id;
  return query select new_id, null::text;
end;
$$;

revoke all on function public.project_submit(text, text, text, text, text, boolean, uuid, text, text) from public, anon, authenticated;
grant execute on function public.project_submit(text, text, text, text, text, boolean, uuid, text, text) to authenticated;

-- ---- 2. stream_request (Livestream: book a stream) ---------------------

drop function if exists public.stream_request(uuid, text, text);

create function public.stream_request(slot uuid, headline text, about text default null)
returns table (made_id uuid, refused text)
language plpgsql
security definer
set search_path = public
as $$
declare
  me     uuid := (select auth.uid());
  chk    record;
  piece  text;
  t      text;
  d      text;
  new_id uuid;
begin
  if me is null then raise exception 'Log in to book a stream'; end if;
  perform public.account_check(me);

  t := btrim(regexp_replace(coalesce(headline, ''), '\s+', ' ', 'g'));
  if length(t) = 0 then raise exception 'Give your stream a title'; end if;
  if length(t) > 90 then raise exception 'The title is too long: 90 characters at most'; end if;
  d := nullif(btrim(regexp_replace(coalesce(about, ''), '[^\S\r\n]+', ' ', 'g')), '');
  if d is not null and length(d) > 600 then raise exception 'Keep the pitch under 600 characters'; end if;

  if not exists (select 1 from public.stream_slots s
                  where s.id = slot and s.cancelled_at is null and s.starts_at > now() + interval '1 hour') then
    raise exception 'That slot is no longer open';
  end if;
  if (select count(*) from public.streams s join public.stream_slots l on l.id = s.slot_id
       where s.host_id = me and s.status in ('requested', 'approved') and l.ends_at > now()) >= 2 then
    raise exception 'You have 2 streams booked already. Book another once one is done';
  end if;
  if (select count(*) from public.streams s where s.host_id = me and s.created_at > now() - interval '1 day') >= 5 then
    raise exception 'That is a lot of bookings for one day. Try again tomorrow';
  end if;

  -- a member with 30 refusals in the last hour, on any path, is stopped
  -- here without a log row, so the log grows by about 30 rows an hour at most
  if (select count(*) from public.moderation_events e
       where e.user_id = me and e.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Slow down: too many of your posts were stopped in the last hour';
  end if;

  foreach piece in array array_remove(array[t, d], null) loop
    select * into chk from public.mod_check(piece);
    if not chk.ok then
      insert into public.moderation_events (user_id, category, reason, action, length)
        values (me, chk.category, chk.note, 'rejected', length(piece));
      return query select null::uuid, ('Not sent: ' || coalesce(chk.note, 'it broke a chat rule'))::text;
      return;
    end if;
  end loop;

  begin
    insert into public.streams (slot_id, host_id, title, pitch) values (slot, me, t, d)
    returning id into new_id;
  exception when unique_violation then
    raise exception 'Someone just booked that slot. Pick another';
  end;
  return query select new_id, null::text;
end;
$$;

revoke all on function public.stream_request(uuid, text, text) from public, anon, authenticated;
grant execute on function public.stream_request(uuid, text, text) to authenticated;

-- ---- 3. stream_note_add (Livestream: add a show note) ------------------

drop function if exists public.stream_note_add(uuid, text, text);

create function public.stream_note_add(stream uuid, sort text, words text)
returns table (made_id uuid, refused text)
language plpgsql
security definer
set search_path = public
as $$
declare
  me     uuid := (select auth.uid());
  chk    record;
  clean  text;
  new_id uuid;
begin
  if me is null then raise exception 'Log in first'; end if;
  perform public.account_check(me);
  if sort not in ('note', 'item') then raise exception 'Unknown kind'; end if;
  if not public.stream_crew(stream, me) then raise exception 'Only the host and their guests can plan this stream'; end if;
  if not exists (select 1 from public.streams s where s.id = stream and s.status in ('requested', 'approved', 'live')) then
    raise exception 'That stream is closed';
  end if;
  clean := btrim(regexp_replace(coalesce(words, ''), '[^\S\r\n]+', ' ', 'g'));
  if length(clean) = 0 then raise exception 'Write something first'; end if;
  if length(clean) > 500 then raise exception 'Keep it under 500 characters'; end if;
  if (select count(*) from public.stream_notes n where n.stream_id = stream) >= 300 then
    raise exception 'This stream has 300 notes already';
  end if;
  if (select count(*) from public.stream_notes n where n.author_id = me and n.created_at > now() - interval '1 minute') >= 20 then
    raise exception 'Slow down a little';
  end if;
  -- a member with 30 refusals in the last hour, on any path, is stopped
  -- here without a log row, so the log grows by about 30 rows an hour at most
  if (select count(*) from public.moderation_events e
       where e.user_id = me and e.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Slow down: too many of your posts were stopped in the last hour';
  end if;

  select * into chk from public.mod_check(clean);
  if not chk.ok then
    insert into public.moderation_events (user_id, category, reason, action, length)
      values (me, chk.category, chk.note, 'rejected', length(clean));
    return query select null::uuid, ('Not added: ' || coalesce(chk.note, 'it broke a chat rule'))::text;
    return;
  end if;
  insert into public.stream_notes (stream_id, author_id, kind, body) values (stream, me, sort, clean)
  returning id into new_id;
  return query select new_id, null::text;
end;
$$;

revoke all on function public.stream_note_add(uuid, text, text) from public, anon, authenticated;
grant execute on function public.stream_note_add(uuid, text, text) to authenticated;

-- ---- 4. story_post (Stories: post a story) -----------------------------

drop function if exists public.story_post(text, text, text, text);

create function public.story_post(
  words text default null, photo text default null,
  background text default 'night', who text default 'members')
returns table (made_id uuid, refused text)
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
    -- a member with 30 refusals in the last hour, on any path, is stopped
    -- here without a log row, so the log grows by about 30 rows an hour at most
    if (select count(*) from public.moderation_events e
         where e.user_id = me and e.created_at > now() - interval '1 hour') >= 30 then
      raise exception 'Slow down: too many of your posts were stopped in the last hour';
    end if;

    select * into chk from public.mod_check(clean);
    if not chk.ok then
      insert into public.moderation_events (user_id, category, reason, action, length)
        values (me, chk.category, chk.note, 'rejected', char_length(clean));
      return query select null::uuid, ('Not posted: ' || coalesce(chk.note, 'it broke a chat rule'))::text;
      return;
    end if;
  end if;

  insert into public.stories (user_id, body, photo_path, bg, audience)
  values (me, clean, path, coalesce(background, 'night'), coalesce(who, 'members'))
  returning stories.id into new_id;
  insert into public.story_post_log (user_id) values (me);
  return query select new_id, null::text;
end;
$$;

revoke all on function public.story_post(text, text, text, text) from public, anon, authenticated;
grant execute on function public.story_post(text, text, text, text) to authenticated;
