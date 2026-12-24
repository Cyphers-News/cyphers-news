-- =====================================================================
-- Hourly caps on reports and phrase reactions.
--
-- member_report already refuses a second report of the same member within
-- an hour, but one account could still report hundreds of different
-- members an hour, burying real reports. Phrase reactions had no cap at
-- all. These two triggers add a ceiling far above normal use:
--   * reports (chat, lodge and member reports): 20 an hour per member
--   * phrase reactions: 300 an hour per member
-- The site and the original calculator share these tables, so both get the
-- same caps; a member who hits one sees the message below.
--
-- Non-destructive: two indexes, two trigger functions, two triggers.
-- Safe to run more than once.
-- Undo:
--   drop trigger if exists reports_hourly_cap on public.reports;
--   drop trigger if exists phrase_reactions_hourly_cap on public.phrase_reactions;
--   drop function if exists public.reports_hourly_cap();
--   drop function if exists public.phrase_reactions_hourly_cap();
--   drop index if exists public.reports_by_reporter_recent;
--   drop index if exists public.phrase_reactions_by_member_recent;
-- =====================================================================

create index if not exists reports_by_reporter_recent on public.reports (reporter_id, created_at desc);
create index if not exists phrase_reactions_by_member_recent on public.phrase_reactions (user_id, created_at desc);

create or replace function public.reports_hourly_cap()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.reporter_id is not null
     and (select count(*) from public.reports r
           where r.reporter_id = new.reporter_id and r.created_at > now() - interval '1 hour') >= 20 then
    raise exception 'That is a lot of reports for one hour. Try again later';
  end if;
  return new;
end;
$$;
revoke all on function public.reports_hourly_cap() from public, anon, authenticated;

drop trigger if exists reports_hourly_cap on public.reports;
create trigger reports_hourly_cap
  before insert on public.reports
  for each row execute function public.reports_hourly_cap();

create or replace function public.phrase_reactions_hourly_cap()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (select count(*) from public.phrase_reactions x
       where x.user_id = new.user_id and x.created_at > now() - interval '1 hour') >= 300 then
    raise exception 'That is a lot of reactions for one hour. Try again later';
  end if;
  return new;
end;
$$;
revoke all on function public.phrase_reactions_hourly_cap() from public, anon, authenticated;

drop trigger if exists phrase_reactions_hourly_cap on public.phrase_reactions;
create trigger phrase_reactions_hourly_cap
  before insert on public.phrase_reactions
  for each row execute function public.phrase_reactions_hourly_cap();
