-- =====================================================================
-- Discord pings for new reports
--
-- An administrator is told on Discord when something is reported.
-- Every new report (pictures, stories, updates, notes, phrases, profiles,
-- Discover projects, chat and lodge messages), and every picture the
-- upload check holds for review, now:
--   1. adds one line to public.report_pings: what kind of thing, and the
--      reason's key (fixed words only; anything else becomes 'other'), and
--   2. pings /api/cron/report-pings on the site through pg_net.
-- That route reads the waiting lines with the service key, claims them
-- (report_pings_claim) and posts one short message to the Discord webhook
-- set on the server as DISCORD_REPORTS_WEBHOOK; if Discord does not take it,
-- it hands them back (report_pings_unclaim) for the next ping.
--
-- The ping carries nothing and no secret: calling the route can only make
-- waiting lines go out a moment early. No picture, name, email or text a
-- member wrote is stored here or sent. The Admin page stays the full list;
-- a lost ping never loses a report.
--
-- Nothing here can stop a report being saved: both steps catch their own
-- errors. Until the route is there, pings simply miss and
-- the lines wait; the first ping after that sends them.
--
-- Turns on the pg_net extension (Supabase's own, the one Database
-- Webhooks use). Supabase itself lets the API roles run its functions;
-- that is safe because the net schema is not served by the API (the
-- Data API exposes public and graphql_public only, checked 16 Dec 2026).
-- Keep net out of the exposed schemas.
--
-- Non-destructive: one table, three functions, five triggers added.
-- Undo: see the end of this file.
-- =====================================================================

create extension if not exists pg_net;


-- ---- The waiting lines ------------------------------------------------------
create table if not exists public.report_pings (
  id         bigint generated always as identity primary key,
  kind       text not null check (kind ~ '^[a-z:-]{1,32}$'),     -- e.g. 'picture:post', 'held:avatar', 'story', 'chat'
  reason     text not null check (reason ~ '^[a-z-]{1,24}$'),    -- a report menu's key, 'held', or 'other'
  created_at timestamptz not null default now(),
  sent_at    timestamptz
);
comment on table public.report_pings is
  'Discord pings waiting to go to the admin (20261217170000). Fixed words only. Server only.';
create index if not exists report_pings_waiting on public.report_pings (id) where sent_at is null;
alter table public.report_pings enable row level security;
revoke all on public.report_pings from public, anon, authenticated;


-- ---- Queue a line and ping the site -----------------------------------------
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
      k := 'content:' || coalesce(j->>'kind', '');
      r := j->>'reason';
    elsif tg_table_name = 'project_reports' then
      k := 'project';
      r := j->>'reason';
    elsif tg_table_name = 'reports' then
      k := case when j->>'forum_message_id' is not null then 'forum' else 'chat' end;
      r := j->>'reason';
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
revoke all on function public.report_ping_queue() from public, anon, authenticated;

drop trigger if exists report_ping_queue on public.picture_reviews;
create trigger report_ping_queue after insert on public.picture_reviews
  for each row execute function public.report_ping_queue();
drop trigger if exists report_ping_queue on public.story_reports;
create trigger report_ping_queue after insert on public.story_reports
  for each row execute function public.report_ping_queue();
drop trigger if exists report_ping_queue on public.content_reports;
create trigger report_ping_queue after insert on public.content_reports
  for each row execute function public.report_ping_queue();
drop trigger if exists report_ping_queue on public.project_reports;
create trigger report_ping_queue after insert on public.project_reports
  for each row execute function public.report_ping_queue();
drop trigger if exists report_ping_queue on public.reports;
create trigger report_ping_queue after insert on public.reports
  for each row execute function public.report_ping_queue();


-- ---- The route claims waiting lines, and hands them back if Discord fails ----
create or replace function public.report_pings_claim()
returns table (id bigint, kind text, reason text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.report_pings p where p.sent_at < now() - interval '7 days';
  return query
    update public.report_pings p
       set sent_at = now()
     where p.id in (
       select w.id from public.report_pings w
        where w.sent_at is null
        order by w.id
        limit 50
        for update skip locked)
    returning p.id, p.kind, p.reason;
end;
$$;
revoke all on function public.report_pings_claim() from public, anon, authenticated;
grant execute on function public.report_pings_claim() to service_role;

create or replace function public.report_pings_unclaim(ids bigint[])
returns void
language sql
security definer
set search_path = ''
as $$
  update public.report_pings p set sent_at = null where p.id = any (ids);
$$;
revoke all on function public.report_pings_unclaim(bigint[]) from public, anon, authenticated;
grant execute on function public.report_pings_unclaim(bigint[]) to service_role;

notify pgrst, 'reload schema';


-- ---- Undo ------------------------------------------------------------------
-- drop trigger if exists report_ping_queue on public.picture_reviews;
-- drop trigger if exists report_ping_queue on public.story_reports;
-- drop trigger if exists report_ping_queue on public.content_reports;
-- drop trigger if exists report_ping_queue on public.project_reports;
-- drop trigger if exists report_ping_queue on public.reports;
-- drop function if exists public.report_ping_queue();
-- drop function if exists public.report_pings_claim();
-- drop function if exists public.report_pings_unclaim(bigint[]);
-- drop table if exists public.report_pings;   -- only waiting pings, nothing else
-- (pg_net can stay on; to turn it off: Database > Extensions in the dashboard)
