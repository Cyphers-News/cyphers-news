-- =====================================================================
-- Fix: tagging or inviting ANOTHER member.
--
-- account_active(uid) answers only about the caller themself (or for an
-- admin): asked about anyone else it returns false, on purpose, so members
-- cannot probe each other's account status. Two functions asked it about
-- someone else, so for every member who is not an admin they always refused:
--   * project_submit (Discover, 20261215030000): crediting another member
--     as the maker always said "That member cannot be tagged";
--   * stream_invite (Livestream, 20261216000000): every invite said
--     "That member cannot be invited".
-- Admins never saw it, because the guard lets admins through.
--
-- This adds member_in_good_standing(uid), the same status rule as
-- account_active without the caller check, callable only from inside
-- these definer functions (no grants: members cannot call it to probe),
-- and re-creates the two functions with that one line changed. Their
-- bodies are otherwise unchanged. account_active itself is unchanged.
--
-- Not destructive: no table, column or row is touched. To undo, run the
-- two functions' definitions from their original migrations again and
-- drop member_in_good_standing.
-- =====================================================================

create or replace function public.member_in_good_standing(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select p.status = 'active'
        or (p.status = 'suspended' and p.status_until is not null and p.status_until < now())
      from public.profiles p where p.id = uid
  ), false);
$$;
revoke all on function public.member_in_good_standing(uuid) from public, anon, authenticated;

-- Discover: credit another member as a project's maker
create or replace function public.project_submit(
  title text, url text, category text, description text default null, cover_url text default null,
  made_by_me boolean default true, developer_member uuid default null,
  developer_name text default null, developer_url text default null)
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

  -- the name, the description and the maker's name all meet the chat rules
  foreach piece in array array_remove(array[t, d, dname], null) loop
    select * into chk from public.mod_check(piece);
    if not chk.ok then
      insert into public.moderation_events (user_id, category, reason, action, length)
        values (me, chk.category, chk.note, 'rejected', length(piece));
      raise exception 'Not shared: %', coalesce(chk.note, 'it broke a chat rule');
    end if;
  end loop;

  insert into public.projects (title, url, description, category, cover_url, submitter_id,
                               developer_member_id, developer_name, developer_url, developer_confirmed)
  values (t, link, d, project_submit.category, cover, me, dmem, dname, durl, coalesce(dmem = me, false))
  returning id into new_id;
  return new_id;
end;
$$;
revoke all on function public.project_submit(text, text, text, text, text, boolean, uuid, text, text) from public, anon, authenticated;
grant execute on function public.project_submit(text, text, text, text, text, boolean, uuid, text, text) to authenticated;

-- Livestream: a host invites a member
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
  if not exists (select 1 from public.profiles p where p.id = guest) or not public.member_in_good_standing(guest) then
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
