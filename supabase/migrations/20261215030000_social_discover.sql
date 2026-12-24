-- =====================================================================
-- Discover and Social notifications.
--
-- Additive only: four new tables, a dozen new functions, and one existing
-- function widened (avatars_room_for, so project covers get a folder and
-- cap of their own). Nothing existing is dropped, and no existing table is
-- altered. Safe to run more than once.
--
-- How it fits together
--   * A member shares a project (project_submit): a title, an https link, a
--     category, a line or two, an optional cover, and who made it: the
--     member themself, another member (tagged), or someone who is not a
--     member (a name and an optional link). It waits as 'pending'.
--   * An admin approves, declines or later removes it on /moderation
--     (admin_project_queue, admin_project_decide). Every decision is in
--     admin_audit through admin_log.
--   * Approved projects are public (project_list, visitors included). The
--     card says "Made by X · Shared by Y" when the two differ. A tagged
--     member is told once the project is approved, and confirms or declines
--     the credit (project_credit_respond); until they confirm, their name
--     is not shown as the maker. Declining takes their tag off.
--   * Anyone signed in can report an approved project (project_report);
--     reported projects come back to the admin queue.
--   * Social notifications live in their own table, never in the
--     calculator's notification tables (their readers crash on kinds they
--     do not know). The site's bell reads social_unread_count.
--
-- Members never touch the tables directly: no grants, no policies, apart
-- from reading the category list. Every write goes through the functions
-- below, which check sign-in, account standing, the chat rules (mod_check),
-- rate limits and every field's shape.
-- =====================================================================

-- 1. Categories: a short fixed list, admins edit it in the SQL editor
create table if not exists public.project_categories (
  slug     text primary key check (slug ~ '^[a-z][a-z-]{1,23}$'),
  label    text not null check (char_length(label) between 1 and 40),
  position integer not null default 0,
  active   boolean not null default true
);
insert into public.project_categories (slug, label, position) values
  ('tools', 'Tools', 1), ('art', 'Art', 2), ('music', 'Music', 3), ('games', 'Games', 4),
  ('research', 'Research', 5), ('apps', 'Apps', 6), ('other', 'Other', 7)
on conflict (slug) do nothing;

alter table public.project_categories enable row level security;
drop policy if exists project_categories_read on public.project_categories;
create policy project_categories_read on public.project_categories for select to anon, authenticated using (active);
revoke all on public.project_categories from public, anon, authenticated;
grant select on public.project_categories to anon, authenticated;

-- 2. Projects
create table if not exists public.projects (
  id                  uuid primary key default gen_random_uuid(),
  title               text not null check (char_length(title) between 1 and 80),
  url                 text not null check (char_length(url) <= 2048 and url ~ '^https://'),
  description         text check (description is null or char_length(description) <= 400),
  category            text not null references public.project_categories (slug),
  cover_url           text check (cover_url is null or char_length(cover_url) <= 2048),
  submitter_id        uuid not null references public.profiles (id) on delete cascade,
  developer_member_id uuid references public.profiles (id) on delete set null,
  developer_name      text check (developer_name is null or char_length(developer_name) between 1 and 80),
  developer_url       text check (developer_url is null or (char_length(developer_url) <= 2048 and developer_url ~ '^https://')),
  developer_confirmed boolean not null default false,
  status              text not null default 'pending' check (status in ('pending', 'approved', 'declined', 'removed')),
  reason              text check (reason is null or char_length(reason) <= 300),
  decided_by          uuid references auth.users (id) on delete set null,
  decided_at          timestamptz,
  created_at          timestamptz not null default now()
);
create index if not exists projects_shown on public.projects (category, decided_at desc) where status = 'approved';
create index if not exists projects_pending on public.projects (created_at) where status = 'pending';
create index if not exists projects_submitter on public.projects (submitter_id, created_at desc);
create index if not exists projects_developer on public.projects (developer_member_id) where developer_member_id is not null;

alter table public.projects enable row level security;
revoke all on public.projects from public, anon, authenticated;
-- no policies: read and written only through the functions below

-- 3. Reports of an approved project
create table if not exists public.project_reports (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects (id) on delete cascade,
  reporter_id uuid references auth.users (id) on delete set null,
  reason      text not null check (reason in ('spam', 'scam', 'sexual', 'hateful', 'not-theirs', 'broken', 'other')),
  detail      text check (detail is null or char_length(detail) <= 500),
  created_at  timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users (id) on delete set null
);
create unique index if not exists project_reports_once on public.project_reports (project_id, reporter_id);
create index if not exists project_reports_open on public.project_reports (project_id) where resolved_at is null;

alter table public.project_reports enable row level security;
revoke all on public.project_reports from public, anon, authenticated;

-- 4. Social notifications (their own table: see the note at the top)
create table if not exists public.social_notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  actor_id   uuid references public.profiles (id) on delete set null,
  kind       text not null check (kind in ('project_approved', 'project_declined', 'project_removed',
                                           'credit_request', 'credit_confirmed', 'credit_declined')),
  project_id uuid references public.projects (id) on delete cascade,
  detail     text check (detail is null or char_length(detail) <= 300),
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists social_notifications_inbox on public.social_notifications (user_id, created_at desc);
create index if not exists social_notifications_unread on public.social_notifications (user_id) where read_at is null;

alter table public.social_notifications enable row level security;
revoke all on public.social_notifications from public, anon, authenticated;

-- 5. Project covers get their own folder (<member>/covers/) and their own
--    cap of 20, so sharing projects never eats into the room for avatars
--    and headers. The other two branches are exactly as they were.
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
            else (select count(*) from mine where mine.sub is distinct from 'posts' and mine.sub is distinct from 'covers') < 10
          end
     );
$$;
revoke all on function public.avatars_room_for(text) from public, anon, authenticated;
grant execute on function public.avatars_room_for(text) to authenticated;

-- 6. A member shares a project. Returns its id.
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
    if not exists (select 1 from public.profiles p where p.id = developer_member) or not public.account_active(developer_member) then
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

-- 7. The showcase: approved projects, newest first, visitors included.
--    A tagged member is named as the maker only once they have confirmed.
create or replace function public.project_list(cat text default null, lim integer default 60, older_than timestamptz default null)
returns table (
  id uuid, title text, url text, description text, category text, cover_url text,
  submitter_id uuid, submitter_name text, submitter_avatar text,
  developer_id uuid, developer_name text, developer_avatar text, developer_url text,
  credit_pending boolean, shown_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.title, p.url, p.description, p.category, p.cover_url,
         p.submitter_id, sc.display_name, sc.avatar,
         case when p.developer_confirmed then p.developer_member_id end,
         case when p.developer_confirmed and p.developer_member_id is not null then dc.display_name else p.developer_name end,
         case when p.developer_confirmed then dc.avatar end,
         p.developer_url,
         (p.developer_member_id is not null and not p.developer_confirmed),
         p.decided_at
    from public.projects p
    left join public.member_cards sc on sc.id = p.submitter_id
    left join public.member_cards dc on dc.id = p.developer_member_id
   where p.status = 'approved'
     and (cat is null or p.category = cat)
     and (older_than is null or p.decided_at < older_than)
     and public.member_content_visible(p.submitter_id)
   order by p.decided_at desc
   limit least(greatest(coalesce(lim, 60), 1), 100);
$$;
revoke all on function public.project_list(text, integer, timestamptz) from public, anon, authenticated;
grant execute on function public.project_list(text, integer, timestamptz) to anon, authenticated;

-- 8. Mine: what I shared (every status, with the admin's reason), and the
--    approved projects that tag me and wait for my answer.
create or replace function public.project_mine()
returns table (
  id uuid, title text, url text, category text, cover_url text, status text, reason text,
  is_submitter boolean, credit_pending boolean, submitter_name text, created_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.title, p.url, p.category, p.cover_url, p.status, p.reason,
         p.submitter_id = (select auth.uid()),
         (p.developer_member_id = (select auth.uid()) and not p.developer_confirmed),
         sc.display_name, p.created_at
    from public.projects p
    left join public.member_cards sc on sc.id = p.submitter_id
   where (select auth.uid()) is not null
     and (p.submitter_id = (select auth.uid())
          or (p.developer_member_id = (select auth.uid()) and not p.developer_confirmed and p.status = 'approved'))
   order by p.created_at desc
   limit 50;
$$;
revoke all on function public.project_mine() from public, anon, authenticated;
grant execute on function public.project_mine() to authenticated;

-- 9. The submitter takes their own project down (any status).
create or replace function public.project_withdraw(project uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if (select auth.uid()) is null then raise exception 'Log in first'; end if;
  delete from public.projects p where p.id = project and p.submitter_id = (select auth.uid());
  if not found then raise exception 'That is not a project you shared'; end if;
end;
$$;
revoke all on function public.project_withdraw(uuid) from public, anon, authenticated;
grant execute on function public.project_withdraw(uuid) to authenticated;

-- 10. A tagged member confirms or declines the credit.
create or replace function public.project_credit_respond(project uuid, accept boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := (select auth.uid());
  p  public.projects;
begin
  if me is null then raise exception 'Log in first'; end if;
  select * into p from public.projects where id = project;
  if not found or p.developer_member_id is distinct from me then raise exception 'That project does not tag you'; end if;
  if p.developer_confirmed then return; end if;

  if accept then
    update public.projects set developer_confirmed = true where id = p.id;
  else
    update public.projects set developer_member_id = null where id = p.id;
  end if;
  update public.social_notifications set read_at = coalesce(read_at, now())
   where user_id = me and project_id = p.id and kind = 'credit_request';
  insert into public.social_notifications (user_id, actor_id, kind, project_id)
  values (p.submitter_id, me, case when accept then 'credit_confirmed' else 'credit_declined' end, p.id);
end;
$$;
revoke all on function public.project_credit_respond(uuid, boolean) from public, anon, authenticated;
grant execute on function public.project_credit_respond(uuid, boolean) to authenticated;

-- 11. Report an approved project. Returns 'ok', 'duplicate' or 'limit'.
create or replace function public.project_report(project uuid, why text default 'other', more text default null)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Log in to report a project'; end if;
  if not public.account_active(me) then raise exception 'This account cannot send reports'; end if;
  if why not in ('spam', 'scam', 'sexual', 'hateful', 'not-theirs', 'broken', 'other') then raise exception 'Unknown reason'; end if;
  if more is not null and char_length(more) > 500 then raise exception 'Keep the note under 500 characters'; end if;
  if not exists (select 1 from public.projects p where p.id = project and p.status = 'approved') then
    raise exception 'That project is not on show';
  end if;
  if exists (select 1 from public.projects p where p.id = project and p.submitter_id = me) then
    raise exception 'That is your own project';
  end if;
  if exists (select 1 from public.project_reports r where r.project_id = project and r.reporter_id = me) then
    return 'duplicate';
  end if;
  if (select count(*) from public.project_reports r where r.reporter_id = me and r.created_at > now() - interval '1 hour') >= 10 then
    return 'limit';
  end if;
  insert into public.project_reports (project_id, reporter_id, reason, detail)
  values (project, me, why, nullif(btrim(more), ''));
  return 'ok';
end;
$$;
revoke all on function public.project_report(uuid, text, text) from public, anon, authenticated;
grant execute on function public.project_report(uuid, text, text) to authenticated;

-- 12. Admins: the queue. 'pending' is what waits for a first check;
--     'reported' is what is on show with reports still open.
create or replace function public.admin_project_queue(status_filter text default 'pending', lim integer default 100)
returns table (
  id uuid, title text, url text, description text, category text, cover_url text,
  submitter_id uuid, submitter_name text, developer_member_id uuid, developer_member_name text,
  developer_name text, developer_url text, status text, report_count integer, reasons text[],
  details text[], created_at timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.admin_require();
  return query
  select p.id, p.title, p.url, p.description, p.category, p.cover_url,
         p.submitter_id, coalesce(sc.display_name, 'Member'), p.developer_member_id, dc.display_name,
         p.developer_name, p.developer_url, p.status,
         coalesce(r.n, 0)::integer, coalesce(r.reasons, '{}'), coalesce(r.details, '{}'), p.created_at
    from public.projects p
    left join public.member_cards sc on sc.id = p.submitter_id
    left join public.member_cards dc on dc.id = p.developer_member_id
    left join lateral (
      select count(*) as n,
             array_agg(distinct pr.reason) as reasons,
             array_remove(array_agg(pr.detail order by pr.created_at), null) as details
        from public.project_reports pr
       where pr.project_id = p.id and pr.resolved_at is null
    ) r on true
   where case when coalesce(status_filter, 'pending') = 'reported'
              then p.status = 'approved' and coalesce(r.n, 0) > 0
              else p.status = 'pending' end
   order by p.created_at
   limit least(greatest(coalesce(lim, 100), 1), 200);
end;
$$;
revoke all on function public.admin_project_queue(text, integer) from public, anon, authenticated;
grant execute on function public.admin_project_queue(text, integer) to authenticated;

-- 13. Admins: decide. 'approved' or 'declined' for a pending project,
--     'removed' or 'kept' (reports dismissed) for one on show.
create or replace function public.admin_project_decide(project uuid, decision text, why text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me   uuid := public.admin_require();
  p    public.projects;
  note text := nullif(btrim(coalesce(why, '')), '');
begin
  if decision not in ('approved', 'declined', 'removed', 'kept') then raise exception 'Unknown decision'; end if;
  if note is not null and char_length(note) > 300 then raise exception 'Keep the reason under 300 characters'; end if;
  select * into p from public.projects where id = project;
  if not found then raise exception 'No such project'; end if;
  if decision in ('approved', 'declined') and p.status <> 'pending' then raise exception 'Already decided'; end if;
  if decision in ('removed', 'kept') and p.status <> 'approved' then raise exception 'That project is not on show'; end if;

  if decision <> 'kept' then
    update public.projects
       set status = decision, reason = note, decided_by = me, decided_at = now()
     where id = p.id;
  end if;
  update public.project_reports set resolved_at = now(), resolved_by = me
   where project_id = p.id and resolved_at is null;

  if decision = 'approved' then
    insert into public.social_notifications (user_id, actor_id, kind, project_id) values (p.submitter_id, null, 'project_approved', p.id);
    if p.developer_member_id is not null and not p.developer_confirmed then
      insert into public.social_notifications (user_id, actor_id, kind, project_id)
      values (p.developer_member_id, p.submitter_id, 'credit_request', p.id);
    end if;
  elsif decision in ('declined', 'removed') then
    insert into public.social_notifications (user_id, actor_id, kind, project_id, detail)
    values (p.submitter_id, null, 'project_' || decision, p.id, note);
  end if;

  perform public.admin_log('project:' || decision, p.submitter_id,
    jsonb_build_object('project', p.id, 'title', p.title, 'why', note));
end;
$$;
revoke all on function public.admin_project_decide(uuid, text, text) from public, anon, authenticated;
grant execute on function public.admin_project_decide(uuid, text, text) to authenticated;

-- 14. Social notifications: the list, the unread count, marking read.
create or replace function public.social_notifications_list(lim integer default 50)
returns table (
  id uuid, kind text, project_id uuid, project_title text, actor_id uuid, actor_name text,
  actor_avatar text, detail text, read_at timestamptz, created_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select n.id, n.kind, n.project_id, p.title, n.actor_id, ac.display_name, ac.avatar, n.detail, n.read_at, n.created_at
    from public.social_notifications n
    left join public.projects p on p.id = n.project_id
    left join public.member_cards ac on ac.id = n.actor_id
   where n.user_id = (select auth.uid())
   order by n.created_at desc
   limit least(greatest(coalesce(lim, 50), 1), 100);
$$;
revoke all on function public.social_notifications_list(integer) from public, anon, authenticated;
grant execute on function public.social_notifications_list(integer) to authenticated;

create or replace function public.social_unread_count()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::integer from public.social_notifications n
   where n.user_id = (select auth.uid()) and n.read_at is null;
$$;
revoke all on function public.social_unread_count() from public, anon, authenticated;
grant execute on function public.social_unread_count() to authenticated;

-- ids null: mark every one read
create or replace function public.social_notifications_read(ids uuid[] default null)
returns void
language sql
security definer
set search_path = public
as $$
  update public.social_notifications n set read_at = now()
   where n.user_id = (select auth.uid()) and n.read_at is null
     and (ids is null or n.id = any (ids));
$$;
revoke all on function public.social_notifications_read(uuid[]) from public, anon, authenticated;
grant execute on function public.social_notifications_read(uuid[]) to authenticated;
