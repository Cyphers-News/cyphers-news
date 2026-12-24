-- =====================================================================
-- Livestream booking, guests and show notes.
-- stream_invite as written here is mended in
-- 20261216010000_member_standing_fix.sql.
--
-- Additive: four new tables (stream_slots, streams, stream_invites,
-- stream_notes) and their functions, plus three changes to what the
-- Discover migration (20261215030000) made:
--   * social_notifications gets a stream_id column;
--   * its kind check is dropped and added again as a longer list (the six
--     Discover kinds plus six stream kinds); no row is touched;
--   * social_notifications_list is dropped and created again with two more
--     result columns (stream_id, stream_title): a function's result
--     columns can only change that way. It keeps its grants.
-- Nothing else existing is dropped or altered. Safe to run more than once.
--
-- How it fits together
--   * An admin publishes free slots on /moderation (admin_stream_slot_add)
--     and can cancel one (its booking is cancelled and the host told).
--   * A member picks an open slot and pitches a title and a few lines
--     (stream_request). That holds the slot as 'requested' until an admin
--     approves or declines it (admin_stream_decide); declining frees it.
--   * The host invites up to six members (stream_invite), who accept or
--     decline. Accepted guests are shown on the schedule; pending and
--     declined invites are seen only by the host, the guest and admins.
--   * The host and accepted guests share show notes: a checklist and a
--     notes thread (stream_notes_*). Nobody else can read them.
--   * The stream plays on the Cyphers YouTube channel. An admin marks it
--     live with the video's id (admin_stream_live), which lights up the
--     page with the youtube-nocookie player, and ends it afterwards.
--   * Members never touch the tables directly: RLS on, no grants. Every
--     read and write goes through the functions below.
-- =====================================================================

-- 1. Slots an admin publishes
create table if not exists public.stream_slots (
  id           uuid primary key default gen_random_uuid(),
  starts_at    timestamptz not null,
  ends_at      timestamptz not null,
  note         text check (note is null or char_length(note) <= 200),
  created_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  cancelled_at timestamptz,
  constraint stream_slots_length check (ends_at > starts_at and ends_at <= starts_at + interval '6 hours')
);
create index if not exists stream_slots_upcoming on public.stream_slots (starts_at) where cancelled_at is null;

alter table public.stream_slots enable row level security;
revoke all on public.stream_slots from public, anon, authenticated;

-- 2. Streams: a booking is a stream whose status is 'requested'
create table if not exists public.streams (
  id          uuid primary key default gen_random_uuid(),
  slot_id     uuid not null references public.stream_slots (id) on delete cascade,
  host_id     uuid not null references public.profiles (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 90),
  pitch       text check (pitch is null or char_length(pitch) <= 600),
  status      text not null default 'requested'
              check (status in ('requested', 'approved', 'declined', 'cancelled', 'live', 'ended')),
  reason      text check (reason is null or char_length(reason) <= 300),
  youtube_id  text check (youtube_id is null or youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  decided_by  uuid references auth.users (id) on delete set null,
  decided_at  timestamptz,
  live_at     timestamptz,
  ended_at    timestamptz,
  created_at  timestamptz not null default now()
);
-- one live booking per slot: the first member to pick it holds it
create unique index if not exists streams_one_per_slot on public.streams (slot_id) where status in ('requested', 'approved', 'live');
create index if not exists streams_host on public.streams (host_id, created_at desc);
create index if not exists streams_open on public.streams (status) where status in ('requested', 'approved', 'live');

alter table public.streams enable row level security;
revoke all on public.streams from public, anon, authenticated;

-- 3. Guests
create table if not exists public.stream_invites (
  stream_id   uuid not null references public.streams (id) on delete cascade,
  guest_id    uuid not null references public.profiles (id) on delete cascade,
  status      text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at  timestamptz not null default now(),
  answered_at timestamptz,
  primary key (stream_id, guest_id)
);
create index if not exists stream_invites_guest on public.stream_invites (guest_id, created_at desc);

alter table public.stream_invites enable row level security;
revoke all on public.stream_invites from public, anon, authenticated;

-- 4. Show notes: checklist items and a notes thread
create table if not exists public.stream_notes (
  id         uuid primary key default gen_random_uuid(),
  stream_id  uuid not null references public.streams (id) on delete cascade,
  author_id  uuid references public.profiles (id) on delete set null,
  kind       text not null check (kind in ('note', 'item')),
  body       text not null check (char_length(body) between 1 and 500),
  done       boolean not null default false,
  done_by    uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists stream_notes_stream on public.stream_notes (stream_id, created_at);
create index if not exists stream_notes_author on public.stream_notes (author_id, created_at desc);

alter table public.stream_notes enable row level security;
revoke all on public.stream_notes from public, anon, authenticated;

-- 5. Social notifications learn about streams
alter table public.social_notifications add column if not exists stream_id uuid references public.streams (id) on delete cascade;
alter table public.social_notifications drop constraint if exists social_notifications_kind_check;
alter table public.social_notifications add constraint social_notifications_kind_check check (kind in (
  'project_approved', 'project_declined', 'project_removed', 'credit_request', 'credit_confirmed', 'credit_declined',
  'stream_approved', 'stream_declined', 'stream_cancelled', 'stream_invite', 'invite_accepted', 'invite_declined'));
create index if not exists social_notifications_stream on public.social_notifications (stream_id) where stream_id is not null;

drop function if exists public.social_notifications_list(integer);
create function public.social_notifications_list(lim integer default 50)
returns table (
  id uuid, kind text, project_id uuid, project_title text, actor_id uuid, actor_name text,
  actor_avatar text, detail text, read_at timestamptz, created_at timestamptz,
  stream_id uuid, stream_title text)
language sql
stable
security definer
set search_path = public
as $$
  select n.id, n.kind, n.project_id, p.title, n.actor_id, ac.display_name, ac.avatar, n.detail, n.read_at, n.created_at,
         n.stream_id, s.title
    from public.social_notifications n
    left join public.projects p on p.id = n.project_id
    left join public.streams s on s.id = n.stream_id
    left join public.member_cards ac on ac.id = n.actor_id
   where n.user_id = (select auth.uid())
   order by n.created_at desc
   limit least(greatest(coalesce(lim, 50), 1), 100);
$$;
revoke all on function public.social_notifications_list(integer) from public, anon, authenticated;
grant execute on function public.social_notifications_list(integer) to authenticated;

-- 6. Internal: the host, an accepted guest, or an admin
create or replace function public.stream_crew(stream uuid, uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select uid is not null and (
       exists (select 1 from public.streams s where s.id = stream and s.host_id = uid)
    or exists (select 1 from public.stream_invites i where i.stream_id = stream and i.guest_id = uid and i.status = 'accepted')
    or coalesce(public.is_admin(uid), false));
$$;
revoke all on function public.stream_crew(uuid, uuid) from public, anon, authenticated;

-- 7. Admins publish a slot. Returns its id.
create or replace function public.admin_stream_slot_add(starts timestamptz, minutes integer, label text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  me     uuid := public.admin_require();
  finish timestamptz;
  clean  text := nullif(btrim(coalesce(label, '')), '');
  new_id uuid;
begin
  if starts is null or starts < now() + interval '15 minutes' then raise exception 'Pick a time in the future'; end if;
  if starts > now() + interval '180 days' then raise exception 'Slots can be at most six months ahead'; end if;
  if minutes is null or minutes < 15 or minutes > 360 then raise exception 'A slot is 15 minutes to 6 hours long'; end if;
  if clean is not null and char_length(clean) > 200 then raise exception 'Keep the note under 200 characters'; end if;
  finish := starts + make_interval(mins => minutes);
  if exists (select 1 from public.stream_slots s
              where s.cancelled_at is null and s.starts_at < finish and s.ends_at > starts) then
    raise exception 'That overlaps another slot';
  end if;
  insert into public.stream_slots (starts_at, ends_at, note, created_by) values (starts, finish, clean, me)
  returning id into new_id;
  perform public.admin_log('stream:slot-add', me, jsonb_build_object('slot', new_id, 'starts', starts, 'minutes', minutes));
  return new_id;
end;
$$;
revoke all on function public.admin_stream_slot_add(timestamptz, integer, text) from public, anon, authenticated;
grant execute on function public.admin_stream_slot_add(timestamptz, integer, text) to authenticated;

-- 8. Admins cancel a slot; a booking on it is cancelled and its people told
create or replace function public.admin_stream_slot_cancel(slot uuid, why text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me    uuid := public.admin_require();
  st    public.streams;
  clean text := nullif(btrim(coalesce(why, '')), '');
begin
  if clean is not null and char_length(clean) > 300 then raise exception 'Keep the reason under 300 characters'; end if;
  if not exists (select 1 from public.stream_slots s where s.id = slot and s.cancelled_at is null) then
    raise exception 'No such slot';
  end if;
  select * into st from public.streams s where s.slot_id = slot and s.status in ('requested', 'approved', 'live');
  if found then
    if st.status = 'live' then raise exception 'That stream is live: end it first'; end if;
    update public.streams set status = 'cancelled', reason = coalesce(clean, 'The slot was cancelled'),
           decided_by = me, decided_at = now()
     where id = st.id;
    insert into public.social_notifications (user_id, actor_id, kind, stream_id, detail)
    values (st.host_id, null, 'stream_cancelled', st.id, coalesce(clean, 'The slot was cancelled'));
    insert into public.social_notifications (user_id, actor_id, kind, stream_id, detail)
    select i.guest_id, st.host_id, 'stream_cancelled', st.id, coalesce(clean, 'The slot was cancelled')
      from public.stream_invites i where i.stream_id = st.id and i.status <> 'declined';
  end if;
  update public.stream_slots set cancelled_at = now() where id = slot;
  perform public.admin_log('stream:slot-cancel', me, jsonb_build_object('slot', slot, 'stream', st.id, 'why', clean));
end;
$$;
revoke all on function public.admin_stream_slot_cancel(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_stream_slot_cancel(uuid, text) to authenticated;

-- 9. Members: the open slots, at least an hour ahead
create or replace function public.stream_slots_open()
returns table (id uuid, starts_at timestamptz, ends_at timestamptz, note text)
language sql
stable
security definer
set search_path = public
as $$
  select s.id, s.starts_at, s.ends_at, s.note
    from public.stream_slots s
   where (select auth.uid()) is not null
     and s.cancelled_at is null
     and s.starts_at > now() + interval '1 hour'
     and not exists (select 1 from public.streams t
                      where t.slot_id = s.id and t.status in ('requested', 'approved', 'live'))
   order by s.starts_at
   limit 200;
$$;
revoke all on function public.stream_slots_open() from public, anon, authenticated;
grant execute on function public.stream_slots_open() to authenticated;

-- 10. A member books a slot with a pitch. Returns the stream's id.
create or replace function public.stream_request(slot uuid, headline text, about text default null)
returns uuid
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

  foreach piece in array array_remove(array[t, d], null) loop
    select * into chk from public.mod_check(piece);
    if not chk.ok then
      insert into public.moderation_events (user_id, category, reason, action, length)
        values (me, chk.category, chk.note, 'rejected', length(piece));
      raise exception 'Not sent: %', coalesce(chk.note, 'it broke a chat rule');
    end if;
  end loop;

  begin
    insert into public.streams (slot_id, host_id, title, pitch) values (slot, me, t, d)
    returning id into new_id;
  exception when unique_violation then
    raise exception 'Someone just booked that slot. Pick another';
  end;
  return new_id;
end;
$$;
revoke all on function public.stream_request(uuid, text, text) from public, anon, authenticated;
grant execute on function public.stream_request(uuid, text, text) to authenticated;

-- 11. The host cancels their own booking before it goes live
create or replace function public.stream_cancel(stream uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := (select auth.uid());
  st public.streams;
begin
  if me is null then raise exception 'Log in first'; end if;
  select * into st from public.streams s where s.id = stream and s.host_id = me;
  if not found then raise exception 'That is not your stream'; end if;
  if st.status not in ('requested', 'approved') then raise exception 'That stream cannot be cancelled now'; end if;
  update public.streams set status = 'cancelled' where id = st.id;
  insert into public.social_notifications (user_id, actor_id, kind, stream_id)
  select i.guest_id, me, 'stream_cancelled', st.id
    from public.stream_invites i where i.stream_id = st.id and i.status <> 'declined';
end;
$$;
revoke all on function public.stream_cancel(uuid) from public, anon, authenticated;
grant execute on function public.stream_cancel(uuid) to authenticated;

-- 12. Members: what is live and what is coming up, with accepted guests
create or replace function public.stream_schedule()
returns table (
  id uuid, title text, pitch text, host_id uuid, host_name text, host_avatar text,
  starts_at timestamptz, ends_at timestamptz, status text, youtube_id text, guests jsonb)
language sql
stable
security definer
set search_path = public
as $$
  select s.id, s.title, s.pitch, s.host_id, hc.display_name, hc.avatar, l.starts_at, l.ends_at, s.status,
         case when s.status = 'live' then s.youtube_id end,
         coalesce((select jsonb_agg(jsonb_build_object('id', gc.id, 'name', gc.display_name, 'avatar', gc.avatar)
                                    order by i.answered_at)
                     from public.stream_invites i
                     join public.member_cards gc on gc.id = i.guest_id
                    where i.stream_id = s.id and i.status = 'accepted'), '[]'::jsonb)
    from public.streams s
    join public.stream_slots l on l.id = s.slot_id
    left join public.member_cards hc on hc.id = s.host_id
   where (select auth.uid()) is not null
     and (s.status = 'live' or (s.status = 'approved' and l.ends_at > now()))
     and public.member_content_visible(s.host_id)
   order by (s.status = 'live') desc, l.starts_at
   limit 30;
$$;
revoke all on function public.stream_schedule() from public, anon, authenticated;
grant execute on function public.stream_schedule() to authenticated;

-- 13. Mine: streams I host (with every invite and its answer), and streams
--     I am invited to (with the accepted guests only)
create or replace function public.stream_mine()
returns table (
  id uuid, title text, pitch text, status text, reason text, starts_at timestamptz, ends_at timestamptz,
  is_host boolean, my_invite text, host_id uuid, host_name text, host_avatar text, guests jsonb)
language sql
stable
security definer
set search_path = public
as $$
  select s.id, s.title, s.pitch, s.status, s.reason, l.starts_at, l.ends_at,
         s.host_id = (select auth.uid()), mi.status, s.host_id, hc.display_name, hc.avatar,
         coalesce((select jsonb_agg(jsonb_build_object('id', gc.id, 'name', gc.display_name, 'avatar', gc.avatar, 'status', i.status)
                                    order by i.created_at)
                     from public.stream_invites i
                     join public.member_cards gc on gc.id = i.guest_id
                    where i.stream_id = s.id and (s.host_id = (select auth.uid()) or i.status = 'accepted')), '[]'::jsonb)
    from public.streams s
    join public.stream_slots l on l.id = s.slot_id
    left join public.member_cards hc on hc.id = s.host_id
    left join public.stream_invites mi on mi.stream_id = s.id and mi.guest_id = (select auth.uid())
   where (select auth.uid()) is not null
     and l.ends_at > now() - interval '30 days'
     and (s.host_id = (select auth.uid())
          or (mi.guest_id is not null and mi.status <> 'declined' and s.status in ('requested', 'approved', 'live')))
   order by l.starts_at
   limit 50;
$$;
revoke all on function public.stream_mine() from public, anon, authenticated;
grant execute on function public.stream_mine() to authenticated;

-- 14. The host invites a member
create or replace function public.stream_invite(stream uuid, guest uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := (select auth.uid());
  st public.streams;
begin
  if me is null then raise exception 'Log in first'; end if;
  perform public.account_check(me);
  select * into st from public.streams s where s.id = stream and s.host_id = me;
  if not found then raise exception 'That is not your stream'; end if;
  if st.status not in ('requested', 'approved') then raise exception 'Invites are closed for that stream'; end if;
  if guest is null or guest = me then raise exception 'Pick someone else to invite'; end if;
  if not exists (select 1 from public.profiles p where p.id = guest) or not public.account_active(guest) then
    raise exception 'That member cannot be invited';
  end if;
  if exists (select 1 from public.blocks b
              where (b.blocker_id = me and b.blocked_id = guest)
                 or (b.blocker_id = guest and b.blocked_id = me)) then
    raise exception 'That member cannot be invited';
  end if;
  if (select count(*) from public.stream_invites i where i.stream_id = st.id and i.status <> 'declined') >= 6 then
    raise exception 'A stream can have up to 6 guests';
  end if;
  if (select count(*) from public.stream_invites i join public.streams s on s.id = i.stream_id
       where s.host_id = me and i.created_at > now() - interval '1 hour') >= 20 then
    raise exception 'That is a lot of invites for one hour. Try again later';
  end if;
  insert into public.stream_invites (stream_id, guest_id) values (st.id, guest)
  on conflict (stream_id, guest_id) do nothing;
  if not found then raise exception 'Already invited'; end if;
  insert into public.social_notifications (user_id, actor_id, kind, stream_id) values (guest, me, 'stream_invite', st.id);
end;
$$;
revoke all on function public.stream_invite(uuid, uuid) from public, anon, authenticated;
grant execute on function public.stream_invite(uuid, uuid) to authenticated;

-- 15. The host takes an invite back (an unread invite notice goes with it)
create or replace function public.stream_uninvite(stream uuid, guest uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Log in first'; end if;
  if not exists (select 1 from public.streams s where s.id = stream and s.host_id = me) then
    raise exception 'That is not your stream';
  end if;
  delete from public.stream_invites i where i.stream_id = stream and i.guest_id = guest;
  if not found then raise exception 'That member is not invited'; end if;
  delete from public.social_notifications n
   where n.user_id = guest and n.stream_id = stream and n.kind = 'stream_invite' and n.read_at is null;
end;
$$;
revoke all on function public.stream_uninvite(uuid, uuid) from public, anon, authenticated;
grant execute on function public.stream_uninvite(uuid, uuid) to authenticated;

-- 16. A guest accepts or declines (or steps down after accepting)
create or replace function public.stream_invite_respond(stream uuid, accept boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me   uuid := (select auth.uid());
  host uuid;
begin
  if me is null then raise exception 'Log in first'; end if;
  select s.host_id into host from public.streams s where s.id = stream and s.status in ('requested', 'approved');
  if host is null then raise exception 'That stream is not open for guests'; end if;
  update public.stream_invites i
     set status = case when accept then 'accepted' else 'declined' end, answered_at = now()
   where i.stream_id = stream and i.guest_id = me
     and (case when accept then i.status = 'pending' else i.status in ('pending', 'accepted') end);
  if not found then raise exception 'That invite is not open'; end if;
  update public.social_notifications n set read_at = coalesce(n.read_at, now())
   where n.user_id = me and n.stream_id = stream and n.kind = 'stream_invite';
  insert into public.social_notifications (user_id, actor_id, kind, stream_id)
  values (host, me, case when accept then 'invite_accepted' else 'invite_declined' end, stream);
end;
$$;
revoke all on function public.stream_invite_respond(uuid, boolean) from public, anon, authenticated;
grant execute on function public.stream_invite_respond(uuid, boolean) to authenticated;

-- 17. Show notes: read (the crew only; anyone else gets nothing)
create or replace function public.stream_notes_list(stream uuid)
returns table (id uuid, kind text, body text, done boolean, author_id uuid, author_name text, author_avatar text, created_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select n.id, n.kind, n.body, n.done, n.author_id, ac.display_name, ac.avatar, n.created_at
    from public.stream_notes n
    left join public.member_cards ac on ac.id = n.author_id
   where n.stream_id = stream
     and public.stream_crew(stream, (select auth.uid()))
   order by n.created_at
   limit 300;
$$;
revoke all on function public.stream_notes_list(uuid) from public, anon, authenticated;
grant execute on function public.stream_notes_list(uuid) to authenticated;

-- 18. Show notes: add a checklist item or a note
create or replace function public.stream_note_add(stream uuid, sort text, words text)
returns uuid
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
  select * into chk from public.mod_check(clean);
  if not chk.ok then
    insert into public.moderation_events (user_id, category, reason, action, length)
      values (me, chk.category, chk.note, 'rejected', length(clean));
    raise exception 'Not added: %', coalesce(chk.note, 'it broke a chat rule');
  end if;
  insert into public.stream_notes (stream_id, author_id, kind, body) values (stream, me, sort, clean)
  returning id into new_id;
  return new_id;
end;
$$;
revoke all on function public.stream_note_add(uuid, text, text) from public, anon, authenticated;
grant execute on function public.stream_note_add(uuid, text, text) to authenticated;

-- 19. Show notes: tick or untick a checklist item
create or replace function public.stream_note_toggle(note uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me  uuid := (select auth.uid());
  sid uuid;
begin
  if me is null then raise exception 'Log in first'; end if;
  select n.stream_id into sid from public.stream_notes n where n.id = note and n.kind = 'item';
  if sid is null or not public.stream_crew(sid, me) then raise exception 'No such checklist item'; end if;
  update public.stream_notes n
     set done = not n.done, done_by = case when n.done then null else me end
   where n.id = note;
end;
$$;
revoke all on function public.stream_note_toggle(uuid) from public, anon, authenticated;
grant execute on function public.stream_note_toggle(uuid) to authenticated;

-- 20. Show notes: delete (its author, the host, or an admin)
create or replace function public.stream_note_delete(note uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Log in first'; end if;
  delete from public.stream_notes n
   where n.id = note
     and (n.author_id = me
          or exists (select 1 from public.streams s where s.id = n.stream_id and s.host_id = me)
          or coalesce(public.is_admin(me), false));
  if not found then raise exception 'You cannot delete that'; end if;
end;
$$;
revoke all on function public.stream_note_delete(uuid) from public, anon, authenticated;
grant execute on function public.stream_note_delete(uuid) to authenticated;

-- 21. Admins: upcoming slots, with what is booked on each
create or replace function public.admin_stream_slots()
returns table (id uuid, starts_at timestamptz, ends_at timestamptz, note text, stream_id uuid, stream_title text,
               stream_status text, host_name text)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.admin_require();
  return query
  select l.id, l.starts_at, l.ends_at, l.note, s.id, s.title, s.status, hc.display_name
    from public.stream_slots l
    left join public.streams s on s.slot_id = l.id and s.status in ('requested', 'approved', 'live')
    left join public.member_cards hc on hc.id = s.host_id
   where l.cancelled_at is null and l.ends_at > now() - interval '12 hours'
   order by l.starts_at
   limit 200;
end;
$$;
revoke all on function public.admin_stream_slots() from public, anon, authenticated;
grant execute on function public.admin_stream_slots() to authenticated;

-- 22. Admins: bookings waiting for a yes, and approved or live streams
create or replace function public.admin_stream_queue()
returns table (id uuid, title text, pitch text, status text, host_id uuid, host_name text, starts_at timestamptz,
               ends_at timestamptz, youtube_id text, guest_count integer, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.admin_require();
  return query
  select s.id, s.title, s.pitch, s.status, s.host_id, coalesce(hc.display_name, 'Member'), l.starts_at, l.ends_at,
         s.youtube_id,
         (select count(*)::integer from public.stream_invites i where i.stream_id = s.id and i.status = 'accepted'),
         s.created_at
    from public.streams s
    join public.stream_slots l on l.id = s.slot_id
    left join public.member_cards hc on hc.id = s.host_id
   where s.status = 'live'
      or (s.status in ('requested', 'approved') and l.ends_at > now() - interval '12 hours')
   order by (s.status = 'requested') desc, l.starts_at
   limit 100;
end;
$$;
revoke all on function public.admin_stream_queue() from public, anon, authenticated;
grant execute on function public.admin_stream_queue() to authenticated;

-- 23. Admins: approve or decline a booking
create or replace function public.admin_stream_decide(stream uuid, decision text, why text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me    uuid := public.admin_require();
  st    public.streams;
  clean text := nullif(btrim(coalesce(why, '')), '');
begin
  if decision not in ('approved', 'declined') then raise exception 'Unknown decision'; end if;
  if clean is not null and char_length(clean) > 300 then raise exception 'Keep the reason under 300 characters'; end if;
  select * into st from public.streams s where s.id = stream;
  if not found then raise exception 'No such stream'; end if;
  if st.status <> 'requested' then raise exception 'Already decided'; end if;

  update public.streams set status = decision, reason = clean, decided_by = me, decided_at = now() where id = st.id;
  insert into public.social_notifications (user_id, actor_id, kind, stream_id, detail)
  values (st.host_id, null, 'stream_' || decision, st.id, clean);
  if decision = 'declined' then
    insert into public.social_notifications (user_id, actor_id, kind, stream_id)
    select i.guest_id, st.host_id, 'stream_cancelled', st.id
      from public.stream_invites i where i.stream_id = st.id and i.status <> 'declined';
  end if;
  perform public.admin_log('stream:' || decision, st.host_id, jsonb_build_object('stream', st.id, 'title', st.title, 'why', clean));
end;
$$;
revoke all on function public.admin_stream_decide(uuid, text, text) from public, anon, authenticated;
grant execute on function public.admin_stream_decide(uuid, text, text) to authenticated;

-- 24. Admins: the stream is on air, with its YouTube video id (or a new id)
create or replace function public.admin_stream_live(stream uuid, video text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := public.admin_require();
  st public.streams;
begin
  if video is null or video !~ '^[A-Za-z0-9_-]{11}$' then raise exception 'That is not a YouTube video id'; end if;
  select * into st from public.streams s where s.id = stream;
  if not found or st.status not in ('approved', 'live') then raise exception 'Only an approved stream can go live'; end if;
  update public.streams set status = 'live', youtube_id = video, live_at = coalesce(live_at, now()) where id = st.id;
  perform public.admin_log('stream:live', st.host_id, jsonb_build_object('stream', st.id, 'video', video));
end;
$$;
revoke all on function public.admin_stream_live(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_stream_live(uuid, text) to authenticated;

-- 25. Admins: the stream is over
create or replace function public.admin_stream_end(stream uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := public.admin_require();
  st public.streams;
begin
  select * into st from public.streams s where s.id = stream;
  if not found or st.status <> 'live' then raise exception 'That stream is not live'; end if;
  update public.streams set status = 'ended', ended_at = now() where id = st.id;
  perform public.admin_log('stream:end', st.host_id, jsonb_build_object('stream', st.id));
end;
$$;
revoke all on function public.admin_stream_end(uuid) from public, anon, authenticated;
grant execute on function public.admin_stream_end(uuid) to authenticated;
