-- =====================================================================
-- Picture review queue and picture reports.
--
-- Additive only: one new private bucket, one new table, five new functions.
-- Nothing existing is altered or dropped. Safe to run more than once.
--
-- How it fits together
--   * /api/upload/image checks every picture. A borderline avatar or
--     profile header (not clearly fine, not clearly against the rules) is
--     held: the server, with its service key, stores it in the private
--     `picture-review` bucket and adds a row here with source 'held'.
--     Nothing about it is public until an admin approves it.
--   * Any member can report another member's avatar, header or post photo
--     with picture_report(); that adds a row with source 'report'.
--   * Admins work through both on the site's /moderation page, which reads
--     admin_picture_queue() and acts through /api/admin/pictures: approve
--     (copy to the public bucket and set it on the profile), remove (clear
--     it from the profile or post and delete the file), or dismiss.
--
-- Members have no access to the table or the private bucket at all: only
-- the server's service key and these functions (admins only, apart from
-- picture_report) touch them.
-- =====================================================================

-- 1. The private bucket for held pictures. No storage policies are made for
--    it, so members cannot list, read or write it; the service key can.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('picture-review', 'picture-review', false, 2097152, array['image/webp'])
on conflict (id) do update
   set public = false, file_size_limit = 2097152, allowed_mime_types = array['image/webp'];

-- 2. The queue
create table if not exists public.picture_reviews (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,   -- whose picture
  kind        text not null check (kind in ('avatar', 'banner', 'post')),
  source      text not null check (source in ('held', 'report')),
  review_path text check (review_path is null or char_length(review_path) <= 300),  -- held: in picture-review
  picture_url text check (picture_url is null or char_length(picture_url) <= 2048), -- reported: the public address
  post_id     uuid references public.posts (id) on delete cascade,
  reporter_id uuid references auth.users (id) on delete set null,
  reason      text check (reason is null or reason in ('sexual', 'minor', 'graphic', 'hateful', 'impersonation', 'other')),
  detail      text check (detail is null or char_length(detail) <= 500),
  scores      jsonb,
  status      text not null default 'pending' check (status in ('pending', 'approved', 'removed', 'dismissed')),
  created_at  timestamptz not null default now(),
  decided_at  timestamptz,
  decided_by  uuid references auth.users (id) on delete set null,
  check ((source = 'held' and review_path is not null) or (source = 'report' and picture_url is not null))
);

create index if not exists picture_reviews_pending on public.picture_reviews (created_at) where status = 'pending';
create index if not exists picture_reviews_user on public.picture_reviews (user_id);
create unique index if not exists picture_reviews_one_report
  on public.picture_reviews (reporter_id, picture_url) where source = 'report';

alter table public.picture_reviews enable row level security;
revoke all on public.picture_reviews from public, anon, authenticated;
-- no policies: members reach it only through the functions below

-- 3. A member reports a picture.
--    Returns 'ok', 'duplicate' (already reported by them) or 'limit'.
create or replace function public.picture_report(
  target uuid, picture_kind text, url text, post uuid default null,
  why text default 'other', more text default null)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := (select auth.uid());
  current_url text;
begin
  if me is null then raise exception 'Log in to report a picture'; end if;
  if not public.account_active(me) then raise exception 'This account cannot send reports'; end if;
  if target = me then raise exception 'That is your own picture'; end if;
  if picture_kind not in ('avatar', 'banner', 'post') then raise exception 'Unknown picture'; end if;
  if why not in ('sexual', 'minor', 'graphic', 'hateful', 'impersonation', 'other') then raise exception 'Unknown reason'; end if;
  if more is not null and char_length(more) > 500 then raise exception 'Keep the note under 500 characters'; end if;

  -- the picture must be the one the member is showing right now
  if picture_kind = 'avatar' then
    select p.avatar_url into current_url from public.profiles p where p.id = target;
  elsif picture_kind = 'banner' then
    select p.banner_url into current_url from public.profiles p where p.id = target;
  else
    select po.photo_url into current_url from public.posts po where po.id = post and po.user_id = target;
  end if;
  if current_url is null or current_url <> url then raise exception 'That picture is no longer shown'; end if;

  if exists (select 1 from public.picture_reviews r where r.reporter_id = me and r.picture_url = url and r.source = 'report') then
    return 'duplicate';
  end if;
  if (select count(*) from public.picture_reviews r
       where r.reporter_id = me and r.source = 'report' and r.created_at > now() - interval '1 hour') >= 10 then
    return 'limit';
  end if;

  insert into public.picture_reviews (user_id, kind, source, picture_url, post_id, reporter_id, reason, detail)
  values (target, picture_kind, 'report', url, case when picture_kind = 'post' then post end, me, why, nullif(btrim(more), ''));
  return 'ok';
end;
$$;
revoke all on function public.picture_report(uuid, text, text, uuid, text, text) from public, anon, authenticated;
grant execute on function public.picture_report(uuid, text, text, uuid, text, text) to authenticated;

-- 4. Admins: the queue. Reports of the same picture come back as one row
--    with a count; the oldest first.
create or replace function public.admin_picture_queue(status_filter text default 'pending', lim integer default 100)
returns table (
  id uuid, user_id uuid, owner_name text, owner_status text, kind text, source text,
  review_path text, picture_url text, post_id uuid, reasons text[], details text[],
  report_count integer, scores jsonb, status text, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.admin_require();
  return query
  with grouped as (
    select
      (array_agg(r.id order by r.created_at))[1] as id,
      r.user_id, r.kind, r.source,
      min(r.review_path) as review_path,
      r.picture_url,
      (array_agg(r.post_id order by r.created_at))[1] as post_id,
      array_remove(array_agg(distinct r.reason), null) as reasons,
      array_remove(array_agg(r.detail order by r.created_at), null) as details,
      count(*)::integer as report_count,
      (array_agg(r.scores order by r.created_at))[1] as scores,
      min(r.status) as status,
      min(r.created_at) as created_at
    from public.picture_reviews r
    where r.status = coalesce(status_filter, 'pending')
    group by r.user_id, r.kind, r.source, r.picture_url, case when r.source = 'held' then r.id end
  )
  select g.id, g.user_id, coalesce(p.username, p.discord_username, 'Member'), p.status,
         g.kind, g.source, g.review_path, g.picture_url, g.post_id, g.reasons, g.details,
         g.report_count, g.scores, g.status, g.created_at
    from grouped g
    left join public.profiles p on p.id = g.user_id
   order by (g.reasons && array['minor']) desc, g.created_at
   limit least(greatest(coalesce(lim, 100), 1), 200);
end;
$$;
revoke all on function public.admin_picture_queue(text, integer) from public, anon, authenticated;
grant execute on function public.admin_picture_queue(text, integer) to authenticated;

-- 5. Admins: decide. The file work (copying an approved picture into the
--    public bucket, deleting a removed one) is done by /api/admin/pictures
--    with the service key; this records the decision and changes the rows.
--    `approved_url` is the public address the route copied a held picture to.
--    Returns the picture address that was taken down, if any, so the route
--    can delete the file.
create or replace function public.admin_picture_decide(review uuid, decision text, approved_url text default null)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := public.admin_require();
  r public.picture_reviews;
  taken text;
begin
  if decision not in ('approved', 'removed', 'dismissed') then raise exception 'Unknown decision'; end if;
  select * into r from public.picture_reviews where id = review;
  if not found then raise exception 'No such picture'; end if;
  if r.status <> 'pending' then raise exception 'Already decided'; end if;

  if decision = 'approved' then
    if r.source <> 'held' then raise exception 'Only held pictures are approved'; end if;
    if approved_url is null or not starts_with(approved_url,
         'https://YOUR-PROJECT-REF.supabase.co/storage/v1/object/public/avatars/' || r.user_id::text || '/') then
      raise exception 'The approved picture must be in the member''s own folder';
    end if;
    if r.kind = 'avatar' then
      update public.profiles set avatar_url = approved_url where id = r.user_id;
    elsif r.kind = 'banner' then
      update public.profiles set banner_url = approved_url where id = r.user_id;
    end if;
  elsif decision = 'removed' and r.source = 'report' then
    taken := r.picture_url;
    if r.kind = 'avatar' then
      update public.profiles set avatar_url = null where id = r.user_id and avatar_url = r.picture_url;
    elsif r.kind = 'banner' then
      update public.profiles set banner_url = null where id = r.user_id and banner_url = r.picture_url;
    else
      delete from public.posts where id = r.post_id and photo_url = r.picture_url and btrim(coalesce(body, '')) = '';
      update public.posts set photo_url = null where id = r.post_id and photo_url = r.picture_url;
    end if;
  end if;

  -- every pending report of the same picture shares the decision
  update public.picture_reviews q
     set status = decision, decided_at = now(), decided_by = me
   where q.id = r.id
      or (r.source = 'report' and q.source = 'report' and q.status = 'pending' and q.picture_url = r.picture_url);

  perform public.admin_log('picture:' || decision, r.user_id,
    jsonb_build_object('review', r.id, 'kind', r.kind, 'source', r.source));
  return taken;
end;
$$;
revoke all on function public.admin_picture_decide(uuid, text, text) from public, anon, authenticated;
grant execute on function public.admin_picture_decide(uuid, text, text) to authenticated;
