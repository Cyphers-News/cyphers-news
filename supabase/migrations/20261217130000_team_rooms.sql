-- =====================================================================
-- Team (Encoder pack): rooms where friends write one draft together.
--
-- A room is a shared Encrypt draft: a title, what it is (lyrics, poem,
-- paper...), the numbers to hit, the cyphers it is counted in, and the
-- text. Its owner invites friends; each invite is pending, accepted or
-- declined, so the owner sees who took up the project. While people have
-- the room open, the page asks every few seconds whether anything changed
-- (team_poll), which also lights up who is there now. Every save keeps a
-- version; the last 50 versions can be read and brought back.
--
--   team_rooms          one row per room: the draft itself and its version
--   team_members        who is in a room: owner, editor or viewer, and
--                       whether they were invited, accepted or declined
--   team_room_versions  the room's history, newest 50 kept
--
-- How it is locked
--   * The three tables have row level security on and NO policies and NO
--     grants for anon or authenticated: nobody reads or writes them
--     directly. Every read and write goes through the functions below,
--     which run as the owner (SECURITY DEFINER) and check the caller first.
--     (Default privileges give new tables to anon and authenticated in
--     full; the revoke below takes that back, as 20261215020000 does.)
--   * Reading a room, its people or its history: accepted members only.
--     Someone invited sees only the room's title and who owns it.
--   * Saving: accepted editors and the owner. A save names the version it
--     started from; if someone saved in between, it is refused as a
--     conflict and the page is told the newer version, so no one's words
--     are overwritten without them seeing it.
--   * Inviting: the owner only, friends only, not across a block, and only
--     members in good standing. 12 people a room, 20 rooms owned each,
--     10 new rooms and 40 invites a day each, 1,200 saves an hour each.
--   * The same safety rules as chat (mod_check) run on every save: without
--     them a room would be a private channel between members that chat's
--     rules never see. A refused save is logged in moderation_events (at
--     most once a minute per member) and the text stays in the browser.
--   * Who is there now respects show_online: a member who hides their
--     online status never shows as there.
--   * Invites do NOT go through the notifications table: its trigger
--     feeds the original calculator's inbox, which breaks on new kinds
--     (13 Dec). The page shows invites itself, and team_invite_count()
--     gives the Chat bubble its number.
--   * Deleting an account removes the rooms it owns and its place in
--     other rooms (everything cascades from profiles). Text it wrote in
--     someone else's room stays in that room, as with any shared draft;
--     its versions keep the words with no name on them.
--
-- Not destructive: creates three tables, their indexes and the functions
-- below. Touches no existing table, row, policy or function. Safe to run
-- more than once (create if not exists / create or replace).
--
-- Undo (removes every room, member and version):
--   drop function if exists public.team_invite_count(), public.team_rooms_mine(),
--     public.team_room_get(uuid), public.team_room_people(uuid), public.team_poll(uuid),
--     public.team_history(uuid), public.team_version_get(uuid, integer),
--     public.team_room_create(text, text, integer[], text[], text),
--     public.team_room_save(uuid, integer, text, text, integer[], text[], text),
--     public.team_invite(uuid, uuid, text), public.team_answer(uuid, boolean),
--     public.team_leave(uuid), public.team_remove(uuid, uuid),
--     public.team_set_role(uuid, uuid, text), public.team_room_delete(uuid),
--     public.team_role_of(uuid, uuid), public.team_clean_title(text),
--     public.team_clean_kind(text), public.team_clean_targets(integer[]),
--     public.team_clean_cyphers(text[]);
--   drop table if exists public.team_room_versions, public.team_members, public.team_rooms;
--
-- Run once in the SQL editor of the Supabase project.
-- =====================================================================

do $$
begin
  if to_regprocedure('public.member_in_good_standing(uuid)') is null then
    raise exception 'Run 20261216010000_member_standing_fix.sql first: it defines public.member_in_good_standing().';
  end if;
  if to_regprocedure('public.are_friends(uuid,uuid)') is null
     or to_regprocedure('public.is_blocked(uuid,uuid)') is null
     or to_regprocedure('public.account_check(uuid)') is null
     or to_regprocedure('public.mod_check(text)') is null
     or to_regclass('public.moderation_events') is null
     or to_regclass('public.member_cards') is null then
    raise exception 'The friends, blocks, account, moderation or member card pieces are missing.';
  end if;
end $$;


-- ---- 1. tables ------------------------------------------------------------

create table if not exists public.team_rooms (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.profiles (id) on delete cascade,
  title       text not null check (char_length(btrim(title)) between 1 and 80),
  kind        text not null default 'lyrics'
                check (kind in ('lyrics', 'poem', 'paper', 'name', 'message', 'other')),
  targets     integer[] not null default '{}' check (cardinality(targets) <= 6),
  cyphers     text[] not null default '{}' check (cardinality(cyphers) <= 8),
  body        text not null default '' check (char_length(body) <= 20000),
  version     integer not null default 1 check (version >= 1),
  updated_by  uuid references public.profiles (id) on delete set null,
  updated_at  timestamptz not null default now(),
  created_at  timestamptz not null default now()
);

create index if not exists team_rooms_owner_idx on public.team_rooms (owner_id, created_at desc);

create table if not exists public.team_members (
  room_id      uuid not null references public.team_rooms (id) on delete cascade,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  role         text not null default 'editor' check (role in ('owner', 'editor', 'viewer')),
  status       text not null default 'invited' check (status in ('invited', 'accepted', 'declined')),
  invited_by   uuid references public.profiles (id) on delete set null,
  invited_at   timestamptz not null default now(),
  answered_at  timestamptz,
  last_seen_at timestamptz,
  -- the hourly save cap: when this member's current hour began, and saves in it
  saves_since  timestamptz,
  saves        integer not null default 0,
  primary key (room_id, user_id)
);

create index if not exists team_members_user_idx on public.team_members (user_id, status);
create index if not exists team_members_inviter_idx on public.team_members (invited_by, invited_at desc);
create unique index if not exists team_members_one_owner on public.team_members (room_id) where role = 'owner';

create table if not exists public.team_room_versions (
  room_id    uuid not null references public.team_rooms (id) on delete cascade,
  version    integer not null,
  title      text not null,
  kind       text not null,
  targets    integer[] not null default '{}',
  cyphers    text[] not null default '{}',
  body       text not null check (char_length(body) <= 20000),
  saved_by   uuid references public.profiles (id) on delete set null,
  -- one person's saves within two minutes of each other make one version
  started_at timestamptz not null default now(),
  saved_at   timestamptz not null default now(),
  primary key (room_id, version)
);

alter table public.team_rooms enable row level security;
alter table public.team_members enable row level security;
alter table public.team_room_versions enable row level security;

-- No policies on purpose: with RLS on and no policy, a direct read or write
-- finds nothing. And no grants: the functions below are the only way in.
revoke all on public.team_rooms, public.team_members, public.team_room_versions from public, anon, authenticated;

comment on table public.team_rooms is 'Team (Encoder): a draft friends write together. Read and written only through the team_* functions.';
comment on table public.team_members is 'Team (Encoder): who is in a room, their role, and their invite. Read and written only through the team_* functions.';
comment on table public.team_room_versions is 'Team (Encoder): a room''s last 50 versions. Read only through team_history and team_version_get.';


-- ---- 2. helpers (not callable from the app) ---------------------------------

-- The caller's role in a room if they have accepted, else null.
create or replace function public.team_role_of(room uuid, uid uuid)
returns text
language sql stable security definer set search_path = public
as $$
  -- re-checked on every call (pre-launch review, 16 Dec): a member banned or
  -- suspended after joining, or one who has since blocked the owner or been
  -- blocked by them, loses the room until that changes
  select tm.role from public.team_members tm
    join public.team_rooms tr on tr.id = tm.room_id
  where tm.room_id = room and tm.user_id = uid and tm.status = 'accepted'
    and public.member_in_good_standing(uid)
    and (tm.role = 'owner' or not public.is_blocked(uid, tr.owner_id));
$$;

create or replace function public.team_clean_title(raw text)
returns text
language plpgsql immutable set search_path = public
as $$
declare
  clean text := btrim(regexp_replace(coalesce(raw, ''), '\s+', ' ', 'g'));
begin
  if length(clean) = 0 then raise exception 'Give the room a name'; end if;
  if length(clean) > 80 then raise exception 'Too long: 80 characters at most for a name'; end if;
  return clean;
end;
$$;

create or replace function public.team_clean_kind(raw text)
returns text
language sql immutable set search_path = public
as $$
  select case when raw in ('lyrics', 'poem', 'paper', 'name', 'message', 'other') then raw else 'other' end;
$$;

-- Numbers to hit: no repeats, first order kept, 1 to 9,999,999, six at most
-- (the same rules as parseTargets in src/lib/encrypt/drafts.ts).
create or replace function public.team_clean_targets(raw integer[])
returns integer[]
language plpgsql immutable set search_path = public
as $$
declare
  kept integer[];
begin
  select coalesce(array_agg(s.x order by s.o), '{}') into kept
  from (
    select u.x, min(u.o) as o
    from unnest(coalesce(raw, '{}'::integer[])) with ordinality as u(x, o)
    where u.x is not null
    group by u.x
  ) s;
  if cardinality(kept) > 6 then raise exception 'Six numbers to hit at most'; end if;
  if exists (select 1 from unnest(kept) as y(n) where y.n < 1 or y.n > 9999999) then
    raise exception 'Numbers to hit go from 1 to 9,999,999';
  end if;
  return kept;
end;
$$;

-- Cypher names: trimmed, no repeats, first order kept, 60 characters each, eight at most.
create or replace function public.team_clean_cyphers(raw text[])
returns text[]
language plpgsql immutable set search_path = public
as $$
declare
  kept text[];
begin
  select coalesce(array_agg(s.x order by s.o), '{}') into kept
  from (
    select btrim(u.c) as x, min(u.o) as o
    from unnest(coalesce(raw, '{}'::text[])) with ordinality as u(c, o)
    where u.c is not null and btrim(u.c) <> ''
    group by btrim(u.c)
  ) s;
  if cardinality(kept) > 8 then raise exception 'Eight cyphers a room at most'; end if;
  if exists (select 1 from unnest(kept) as y(n) where char_length(y.n) > 60) then
    raise exception 'A cypher name is too long: 60 characters at most';
  end if;
  return kept;
end;
$$;

revoke all on function public.team_role_of(uuid, uuid) from public, anon, authenticated;
revoke all on function public.team_clean_title(text) from public, anon, authenticated;
revoke all on function public.team_clean_kind(text) from public, anon, authenticated;
revoke all on function public.team_clean_targets(integer[]) from public, anon, authenticated;
revoke all on function public.team_clean_cyphers(text[]) from public, anon, authenticated;


-- ---- 3. making, saving and deleting a room ---------------------------------

create or replace function public.team_room_create(
  new_title text,
  new_kind text default 'lyrics',
  new_targets integer[] default '{}',
  new_cyphers text[] default '{}',
  new_body text default ''
)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  me    uuid := auth.uid();
  t     text;
  k     text;
  tg    integer[];
  cy    text[];
  b     text := coalesce(new_body, '');
  chk   record;
  owned integer;
  made  integer;
  rid   uuid;
begin
  if me is null then raise exception 'Not signed in'; end if;
  perform public.account_check(me);

  t  := public.team_clean_title(new_title);
  k  := public.team_clean_kind(new_kind);
  tg := public.team_clean_targets(new_targets);
  cy := public.team_clean_cyphers(new_cyphers);
  if char_length(b) > 20000 then raise exception 'Too long: 20,000 characters at most'; end if;

  select count(*) into owned from public.team_rooms tr where tr.owner_id = me;
  if owned >= 20 then raise exception 'Twenty rooms each at most: delete one first'; end if;
  select count(*) into made from public.team_rooms tr
  where tr.owner_id = me and tr.created_at > now() - interval '1 day';
  if made >= 10 then raise exception 'That is enough new rooms for today'; end if;

  select * into chk from public.mod_check(t || E'\n' || array_to_string(cy, E'\n') || E'\n' || b);
  if not chk.ok then
    raise exception 'Not saved: %', coalesce(chk.note, 'it broke a chat rule');
  end if;

  insert into public.team_rooms (owner_id, title, kind, targets, cyphers, body, version, updated_by)
    values (me, t, k, tg, cy, b, 1, me)
    returning id into rid;
  insert into public.team_members (room_id, user_id, role, status, invited_by, answered_at, last_seen_at)
    values (rid, me, 'owner', 'accepted', me, now(), now());
  insert into public.team_room_versions (room_id, version, title, kind, targets, cyphers, body, saved_by)
    values (rid, 1, t, k, tg, cy, b, me);
  return rid;
end;
$$;

-- outcome is 'saved' (room_version is the new version), 'conflict' (someone
-- saved first: room_version, last_by and last_at say who and when; fetch the
-- room, show both, and save again from the newer version) or 'refused' (the
-- safety rules said no: why says which).
create or replace function public.team_room_save(
  room uuid,
  expected_version integer,
  new_title text,
  new_kind text,
  new_targets integer[],
  new_cyphers text[],
  new_body text
)
returns table (outcome text, room_version integer, last_by uuid, last_at timestamptz, why text)
language plpgsql security definer set search_path = public
as $$
declare
  me      uuid := auth.uid();
  my_role text;
  t       text;
  k       text;
  tg      integer[];
  cy      text[];
  b       text := coalesce(new_body, '');
  r       public.team_rooms;
  chk     record;
  cnt     integer;
  snap    record;
begin
  if me is null then raise exception 'Not signed in'; end if;
  perform public.account_check(me);
  my_role := public.team_role_of(room, me);
  if my_role is null then raise exception 'You are not in that room'; end if;
  if my_role = 'viewer' then raise exception 'You can read this room but not write in it'; end if;

  t  := public.team_clean_title(new_title);
  k  := public.team_clean_kind(new_kind);
  tg := public.team_clean_targets(new_targets);
  cy := public.team_clean_cyphers(new_cyphers);
  if char_length(b) > 20000 then raise exception 'Too long: 20,000 characters at most'; end if;

  select * into r from public.team_rooms tr where tr.id = room for update;
  if not found then raise exception 'That room is gone'; end if;

  if r.version is distinct from expected_version then
    return query select 'conflict'::text, r.version, r.updated_by, r.updated_at, null::text;
    return;
  end if;

  -- nothing changed: say so without writing
  if r.title = t and r.kind = k and r.targets = tg and r.cyphers = cy and r.body = b then
    return query select 'saved'::text, r.version, r.updated_by, r.updated_at, null::text;
    return;
  end if;

  -- hourly cap; a refused save rolls this back, so the count stops at the cap
  update public.team_members tm
     set saves = case when tm.saves_since is null or tm.saves_since < now() - interval '1 hour'
                      then 1 else tm.saves + 1 end,
         saves_since = case when tm.saves_since is null or tm.saves_since < now() - interval '1 hour'
                            then now() else tm.saves_since end,
         last_seen_at = now()
   where tm.room_id = room and tm.user_id = me
   returning tm.saves into cnt;
  if cnt > 1200 then raise exception 'Slow down a moment: that is a lot of saves for one hour'; end if;

  select * into chk from public.mod_check(t || E'\n' || array_to_string(cy, E'\n') || E'\n' || b);
  if not chk.ok then
    if not exists (
      select 1 from public.moderation_events e
      where e.user_id = me and e.reason like 'team:%' and e.created_at > now() - interval '1 minute'
    ) then
      insert into public.moderation_events (user_id, category, reason, action, length)
        values (me, chk.category, 'team: ' || coalesce(chk.note, ''), 'rejected', char_length(b));
    end if;
    return query select 'refused'::text, r.version, r.updated_by, r.updated_at,
                        coalesce(chk.note, 'it broke a chat rule')::text;
    return;
  end if;

  update public.team_rooms tr
     set title = t, kind = k, targets = tg, cyphers = cy, body = b,
         version = tr.version + 1, updated_by = me, updated_at = now()
   where tr.id = room
   returning tr.* into r;

  -- history: one person's saves within two minutes fold into one version
  select v.version as vno, v.saved_by as by_id, v.started_at as began into snap
    from public.team_room_versions v
   where v.room_id = room
   order by v.version desc
   limit 1;
  if found and snap.by_id = me and snap.began > now() - interval '2 minutes' then
    update public.team_room_versions v
       set version = r.version, title = t, kind = k, targets = tg, cyphers = cy, body = b, saved_at = now()
     where v.room_id = room and v.version = snap.vno;
  else
    insert into public.team_room_versions (room_id, version, title, kind, targets, cyphers, body, saved_by)
      values (room, r.version, t, k, tg, cy, b, me);
  end if;

  delete from public.team_room_versions v
   where v.room_id = room
     and v.version < (
       select min(keep.version) from (
         select v2.version from public.team_room_versions v2
          where v2.room_id = room
          order by v2.version desc
          limit 50
       ) keep
     );

  return query select 'saved'::text, r.version, r.updated_by, r.updated_at, null::text;
end;
$$;

create or replace function public.team_room_delete(room uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'Not signed in'; end if;
  delete from public.team_rooms tr where tr.id = room and tr.owner_id = me;
  if not found then raise exception 'Only the room''s owner can delete it'; end if;
end;
$$;


-- ---- 4. people: inviting, answering, leaving --------------------------------

create or replace function public.team_invite(room uuid, friend uuid, as_role text default 'editor')
returns text
language plpgsql security definer set search_path = public
as $$
declare
  me     uuid := auth.uid();
  ex     record;
  people integer;
  sent   integer;
begin
  if me is null then raise exception 'Not signed in'; end if;
  perform public.account_check(me);
  if public.team_role_of(room, me) is distinct from 'owner' then
    raise exception 'Only the room''s owner can invite';
  end if;
  if friend is null or friend = me then raise exception 'Pick a friend to invite'; end if;
  if as_role is null or as_role not in ('editor', 'viewer') then
    raise exception 'Invite someone as an editor or a viewer';
  end if;
  if not public.are_friends(me, friend) then raise exception 'You can only invite friends'; end if;
  if public.is_blocked(me, friend) or not public.member_in_good_standing(friend) then
    raise exception 'That member cannot be invited';
  end if;

  select tm.status, tm.answered_at into ex
    from public.team_members tm
   where tm.room_id = room and tm.user_id = friend
   for update;
  if found then
    if ex.status in ('invited', 'accepted') then return ex.status; end if;
    if ex.answered_at > now() - interval '1 day' then
      raise exception 'They said no to this room: you can ask again tomorrow';
    end if;
  end if;

  select count(*) into people from public.team_members tm
   where tm.room_id = room and tm.status in ('invited', 'accepted');
  if people >= 12 then raise exception 'Twelve people a room at most'; end if;

  select count(*) into sent from public.team_members tm
   where tm.invited_by = me and tm.user_id <> me and tm.invited_at > now() - interval '1 day';
  if sent >= 40 then raise exception 'That is enough invites for today'; end if;

  insert into public.team_members as tm (room_id, user_id, role, status, invited_by, invited_at, answered_at)
    values (room, friend, as_role, 'invited', me, now(), null)
  on conflict (room_id, user_id) do update
    set role = excluded.role, status = 'invited', invited_by = excluded.invited_by,
        invited_at = excluded.invited_at, answered_at = null;
  return 'invited';
end;
$$;

create or replace function public.team_answer(room uuid, accept boolean)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  me         uuid := auth.uid();
  room_owner uuid;
begin
  if me is null then raise exception 'Not signed in'; end if;
  perform public.account_check(me);
  select tr.owner_id into room_owner from public.team_rooms tr where tr.id = room;
  if accept and room_owner is not null and public.is_blocked(me, room_owner) then
    raise exception 'You cannot join that room';
  end if;
  update public.team_members tm
     set status = case when accept then 'accepted' else 'declined' end,
         answered_at = now(),
         last_seen_at = case when accept then now() else tm.last_seen_at end
   where tm.room_id = room and tm.user_id = me and tm.status = 'invited';
  if not found then raise exception 'There is no invite to answer'; end if;
  return case when accept then 'accepted' else 'declined' end;
end;
$$;

-- Leave a room, or clear an invite you were sent. The owner deletes the room instead.
create or replace function public.team_leave(room uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'Not signed in'; end if;
  if public.team_role_of(room, me) = 'owner' then
    raise exception 'You own this room: delete it instead';
  end if;
  delete from public.team_members tm where tm.room_id = room and tm.user_id = me;
  if not found then raise exception 'You are not in that room'; end if;
end;
$$;

create or replace function public.team_remove(room uuid, member uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'Not signed in'; end if;
  perform public.account_check(me);
  if public.team_role_of(room, me) is distinct from 'owner' then
    raise exception 'Only the room''s owner can take someone out';
  end if;
  if member is null or member = me then raise exception 'You own this room: delete it instead'; end if;
  delete from public.team_members tm where tm.room_id = room and tm.user_id = member;
  if not found then raise exception 'They are not in this room'; end if;
end;
$$;

create or replace function public.team_set_role(room uuid, member uuid, as_role text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'Not signed in'; end if;
  perform public.account_check(me);
  if public.team_role_of(room, me) is distinct from 'owner' then
    raise exception 'Only the room''s owner can change who writes';
  end if;
  if as_role is null or as_role not in ('editor', 'viewer') then
    raise exception 'Pick editor or viewer';
  end if;
  if member is null or member = me then raise exception 'You own this room'; end if;
  update public.team_members tm set role = as_role
   where tm.room_id = room and tm.user_id = member;
  if not found then raise exception 'They are not in this room'; end if;
end;
$$;


-- ---- 5. reading -------------------------------------------------------------

-- Your rooms and the invites waiting for you, invites first. For an invite
-- only the title, what it is and who owns it are shown.
create or replace function public.team_rooms_mine()
returns table (
  room_id uuid, title text, kind text, my_role text, my_status text,
  owner_id uuid, owner_name text, owner_avatar text,
  room_version integer, last_at timestamptz, invited_at timestamptz,
  people integer, here_now integer
)
language sql stable security definer set search_path = public
as $$
  select tr.id, tr.title, tr.kind, tm.role, tm.status,
         tr.owner_id, mc.display_name, mc.avatar,
         case when tm.status = 'accepted' then tr.version end,
         case when tm.status = 'accepted' then tr.updated_at end,
         tm.invited_at,
         (select count(*)::int from public.team_members x
           where x.room_id = tr.id and x.status = 'accepted'),
         case when tm.status = 'accepted' then
           (select count(*)::int from public.team_members x
              join public.profiles p on p.id = x.user_id
             where x.room_id = tr.id and x.status = 'accepted'
               and x.last_seen_at > now() - interval '30 seconds'
               and (p.show_online or x.user_id = auth.uid()))
         end
    from public.team_members tm
    join public.team_rooms tr on tr.id = tm.room_id
    left join public.member_cards mc on mc.id = tr.owner_id
   where tm.user_id = auth.uid()
     and tm.status in ('invited', 'accepted')
     and not (tm.status = 'invited' and public.is_blocked(auth.uid(), tr.owner_id))
   order by (tm.status = 'invited') desc, tr.updated_at desc
   limit 100;
$$;

create or replace function public.team_invite_count()
returns integer
language sql stable security definer set search_path = public
as $$
  select count(*)::int
    from public.team_members tm
    join public.team_rooms tr on tr.id = tm.room_id
   where tm.user_id = auth.uid() and tm.status = 'invited'
     and not public.is_blocked(auth.uid(), tr.owner_id);
$$;

-- The whole room, for accepted members. No row means you are not in it.
create or replace function public.team_room_get(room uuid)
returns table (
  room_id uuid, title text, kind text, targets integer[], cyphers text[], body text,
  room_version integer, last_by uuid, last_by_name text, last_at timestamptz,
  owner_id uuid, my_role text
)
language sql stable security definer set search_path = public
as $$
  select tr.id, tr.title, tr.kind, tr.targets, tr.cyphers, tr.body,
         tr.version, tr.updated_by, mc.display_name, tr.updated_at,
         tr.owner_id, public.team_role_of(room, auth.uid())
    from public.team_rooms tr
    left join public.member_cards mc on mc.id = tr.updated_by
   where tr.id = room
     and public.team_role_of(room, auth.uid()) is not null;
$$;

-- Who is in a room. Declined invites are shown to the owner only.
create or replace function public.team_room_people(room uuid)
returns table (
  user_id uuid, display_name text, avatar text, role text, status text,
  invited_at timestamptz, answered_at timestamptz, here_now boolean
)
language sql stable security definer set search_path = public
as $$
  select tm.user_id, mc.display_name, mc.avatar, tm.role, tm.status,
         tm.invited_at, tm.answered_at,
         coalesce(tm.status = 'accepted'
                  and tm.last_seen_at > now() - interval '30 seconds'
                  and (p.show_online or tm.user_id = auth.uid()), false)
    from public.team_members tm
    left join public.member_cards mc on mc.id = tm.user_id
    left join public.profiles p on p.id = tm.user_id
   where tm.room_id = room
     and public.team_role_of(room, auth.uid()) is not null
     and (tm.status <> 'declined' or public.team_role_of(room, auth.uid()) = 'owner')
   order by (tm.role = 'owner') desc, (tm.status = 'accepted') desc, tm.invited_at;
$$;

-- Asked every few seconds while the room is open: marks you as there, and
-- says the room's version (fetch the room when it moves) and who is there.
create or replace function public.team_poll(room uuid)
returns table (room_version integer, last_by uuid, last_at timestamptz, here_now uuid[])
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'Not signed in'; end if;
  if public.team_role_of(room, me) is null then raise exception 'You are not in that room'; end if;
  update public.team_members tm set last_seen_at = now()
   where tm.room_id = room and tm.user_id = me
     and (tm.last_seen_at is null or tm.last_seen_at < now() - interval '10 seconds');
  return query
    select tr.version, tr.updated_by, tr.updated_at,
           (select coalesce(array_agg(x.user_id order by x.user_id), '{}'::uuid[])
              from public.team_members x
              join public.profiles p on p.id = x.user_id
             where x.room_id = room and x.status = 'accepted'
               and x.last_seen_at > now() - interval '30 seconds'
               and (p.show_online or x.user_id = me))
      from public.team_rooms tr
     where tr.id = room;
end;
$$;

create or replace function public.team_history(room uuid)
returns table (
  version_no integer, title text, saved_by uuid, saved_by_name text,
  started_at timestamptz, saved_at timestamptz, chars integer
)
language sql stable security definer set search_path = public
as $$
  select v.version, v.title, v.saved_by, mc.display_name, v.started_at, v.saved_at, char_length(v.body)
    from public.team_room_versions v
    left join public.member_cards mc on mc.id = v.saved_by
   where v.room_id = room
     and public.team_role_of(room, auth.uid()) is not null
   order by v.version desc
   limit 50;
$$;

-- One old version, to read or bring back (bring it back by saving it with
-- team_room_save from the room's current version).
create or replace function public.team_version_get(room uuid, version_no integer)
returns table (title text, kind text, targets integer[], cyphers text[], body text, saved_by uuid, saved_at timestamptz)
language sql stable security definer set search_path = public
as $$
  select v.title, v.kind, v.targets, v.cyphers, v.body, v.saved_by, v.saved_at
    from public.team_room_versions v
   where v.room_id = room and v.version = version_no
     and public.team_role_of(room, auth.uid()) is not null;
$$;


-- ---- 6. who may call what ---------------------------------------------------
-- Signed-in members only; anon gets nothing. Each function checks the caller.

revoke all on function public.team_room_create(text, text, integer[], text[], text) from public, anon, authenticated;
revoke all on function public.team_room_save(uuid, integer, text, text, integer[], text[], text) from public, anon, authenticated;
revoke all on function public.team_room_delete(uuid) from public, anon, authenticated;
revoke all on function public.team_invite(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.team_answer(uuid, boolean) from public, anon, authenticated;
revoke all on function public.team_leave(uuid) from public, anon, authenticated;
revoke all on function public.team_remove(uuid, uuid) from public, anon, authenticated;
revoke all on function public.team_set_role(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.team_rooms_mine() from public, anon, authenticated;
revoke all on function public.team_invite_count() from public, anon, authenticated;
revoke all on function public.team_room_get(uuid) from public, anon, authenticated;
revoke all on function public.team_room_people(uuid) from public, anon, authenticated;
revoke all on function public.team_poll(uuid) from public, anon, authenticated;
revoke all on function public.team_history(uuid) from public, anon, authenticated;
revoke all on function public.team_version_get(uuid, integer) from public, anon, authenticated;

grant execute on function public.team_room_create(text, text, integer[], text[], text) to authenticated;
grant execute on function public.team_room_save(uuid, integer, text, text, integer[], text[], text) to authenticated;
grant execute on function public.team_room_delete(uuid) to authenticated;
grant execute on function public.team_invite(uuid, uuid, text) to authenticated;
grant execute on function public.team_answer(uuid, boolean) to authenticated;
grant execute on function public.team_leave(uuid) to authenticated;
grant execute on function public.team_remove(uuid, uuid) to authenticated;
grant execute on function public.team_set_role(uuid, uuid, text) to authenticated;
grant execute on function public.team_rooms_mine() to authenticated;
grant execute on function public.team_invite_count() to authenticated;
grant execute on function public.team_room_get(uuid) to authenticated;
grant execute on function public.team_room_people(uuid) to authenticated;
grant execute on function public.team_poll(uuid) to authenticated;
grant execute on function public.team_history(uuid) to authenticated;
grant execute on function public.team_version_get(uuid, integer) to authenticated;
