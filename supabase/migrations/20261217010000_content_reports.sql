-- =====================================================================
-- Reports for posts, headline notes, published phrases and profiles
--
-- Until now members could report chat messages, lodge posts, pictures,
-- Discover projects and stories, but not an update (post), a headline
-- note, a published phrase or a profile's name and links. This adds one
-- queue for all four.
--
-- What this adds
--   * public.content_reports  one row per member per thing reported, with a
--                             copy of the words as they were when reported,
--                             so deleting a post does not delete the evidence
--   * content_report          members: report something they can see
--   * admin_content_queue     admins: what waits, grouped per thing
--   * admin_content_decide    admins: 'removed' deletes the post, note or
--                             phrase (for a profile: clears its links);
--                             'dismissed' keeps it. Logged either way.
--
-- A post's photo is not deleted here: the decide function hands back its
-- path and /api/admin/content deletes the file with the service key, as the
-- picture and story queues do.
--
-- Members have no access to the table: only these functions touch it.
-- Additive only. Safe to run more than once.
-- Undo: drop the four functions and the table (end of file).
-- =====================================================================

create table if not exists public.content_reports (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('post', 'note', 'phrase', 'profile')),
  target_id   uuid not null,                      -- posts.id, headline_notes.id, phrase_submissions.id, or the member's id
  author_id   uuid references auth.users (id) on delete set null,
  author_name text,                               -- as it was when reported
  snapshot    text not null check (char_length(snapshot) <= 4000),
  reporter_id uuid references auth.users (id) on delete set null,
  reason      text not null check (reason in ('spam', 'harassment', 'hateful', 'sexual', 'minor', 'graphic', 'impersonation', 'misinformation', 'other')),
  detail      text check (detail is null or char_length(detail) <= 500),
  status      text not null default 'pending' check (status in ('pending', 'removed', 'dismissed')),
  created_at  timestamptz not null default now(),
  decided_at  timestamptz,
  decided_by  uuid references auth.users (id) on delete set null
);
-- One report per member per thing while it waits; once it is decided they may
-- report it again (a profile's links can change after a dismissal).
create unique index if not exists content_reports_one_pending
  on public.content_reports (kind, target_id, reporter_id) where status = 'pending';
create index if not exists content_reports_pending on public.content_reports (kind, target_id) where status = 'pending';
create index if not exists content_reports_by_reporter on public.content_reports (reporter_id, created_at desc);

alter table public.content_reports enable row level security;
revoke all on public.content_reports from public, anon, authenticated;

-- 1. Report something you can see. Returns 'ok', 'duplicate' or 'limit'.
create or replace function public.content_report(
  report_kind text, target uuid, why text default 'other', more text default null)
returns text
language plpgsql
security definer
set search_path = public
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
  else
    raise exception 'Unknown kind';
  end if;

  if author is null then raise exception 'That is no longer there'; end if;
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
revoke all on function public.content_report(text, uuid, text, text) from public, anon, authenticated;
grant execute on function public.content_report(text, uuid, text, text) to authenticated;

-- 2. Admins: what waits, one row per thing, anything about a child first,
--    then the oldest report first. still_there says whether the author has
--    since deleted it.
create or replace function public.admin_content_queue(lim integer default 100)
returns table (
  kind text, target_id uuid, author_id uuid, author_name text, author_status text,
  snapshot text, still_there boolean, reasons text[], details text[],
  report_count integer, first_report timestamptz)
language plpgsql
stable
security definer
set search_path = public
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
           bool_or(r.reason = 'minor') as child
      from public.content_reports r
     where r.status = 'pending'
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
   order by g.child desc, g.first_at
   limit least(greatest(coalesce(lim, 100), 1), 200);
end;
$$;
revoke all on function public.admin_content_queue(integer) from public, anon, authenticated;
grant execute on function public.admin_content_queue(integer) to authenticated;

-- 3. Admins: decide. 'removed' deletes the post, note or phrase, or clears a
--    profile's links, and hands back the post photo's storage path (if any)
--    and the author; 'dismissed' keeps it. Logged either way.
create or replace function public.admin_content_decide(report_kind text, target uuid, decision text)
returns table (photo_path text, author_id uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  me      uuid := public.admin_require();
  author  uuid;
  reasons text[];
  photo   text;
  n       integer;
  base    constant text := 'https://YOUR-PROJECT-REF.supabase.co/storage/v1/object/public/avatars/';
begin
  if decision not in ('removed', 'dismissed') then raise exception 'Unknown decision'; end if;
  if report_kind not in ('post', 'note', 'phrase', 'profile') then raise exception 'Unknown kind'; end if;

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
      delete from public.posts p where p.id = target returning p.photo_url into photo;
    elsif report_kind = 'note' then
      delete from public.headline_notes n where n.id = target;
    elsif report_kind = 'phrase' then
      delete from public.phrase_submissions s where s.id = target;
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
revoke all on function public.admin_content_decide(text, uuid, text) from public, anon, authenticated;
grant execute on function public.admin_content_decide(text, uuid, text) to authenticated;

-- Undo:
--   drop function if exists public.admin_content_decide(text, uuid, text);
--   drop function if exists public.admin_content_queue(integer);
--   drop function if exists public.content_report(text, uuid, text, text);
--   drop table if exists public.content_reports;
