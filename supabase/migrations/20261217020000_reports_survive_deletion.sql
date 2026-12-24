-- =====================================================================
-- Reports survive the reported member deleting their account.
--
-- Until now public.reports.reported_id and reporter_id cascaded from
-- auth.users, so a member who was reported could wipe every report against
-- them (and the copy of the reported message, message_body / forum_body)
-- by deleting their account, and a harasser could come back under a new
-- name with a clean slate.
--
-- After this file:
--   * deleting an account keeps the reports about it and the reports it
--     made; the account's id in them becomes null
--   * just before the account goes, its name is copied into the reports
--     about it (reported_name) and the reports it made (reporter_name), so a
--     moderator still knows who it was
--   * the copy step can never stop an account being deleted: if it fails,
--     the account is deleted anyway and only the names are missing
--
-- Privacy: this keeps a deleted member's reported words and name for
-- moderation. The Privacy page says so.
-- The admin report list (admin_reports, from the calculator repo) looks up
-- names with a sub-select, so a report whose member is gone shows an empty
-- name there; the copied name is in the reports table for now.
--
-- Non-destructive: two foreign keys relaxed, two columns and one trigger
-- added. Safe to run more than once.
-- Undo: see the end of this file. (Undo cannot bring back reports whose
-- ids were set to null; it only restores the cascade for the future.)
-- =====================================================================

alter table public.reports add column if not exists reported_name text;
alter table public.reports add column if not exists reporter_name text;

alter table public.reports alter column reported_id drop not null;
alter table public.reports alter column reporter_id drop not null;

-- Drop every foreign key on reported_id / reporter_id, whatever it is called,
-- so no cascading one is left behind, then add the set-null ones.
do $fk$
declare
  c record;
begin
  for c in
    select con.conname
      from pg_constraint con
      join pg_attribute a on a.attrelid = con.conrelid and a.attnum = any (con.conkey)
     where con.conrelid = 'public.reports'::regclass
       and con.contype = 'f'
       and array_length(con.conkey, 1) = 1
       and a.attname in ('reported_id', 'reporter_id')
  loop
    execute format('alter table public.reports drop constraint %I', c.conname);
  end loop;
end
$fk$;

alter table public.reports
  add constraint reports_reported_id_fkey foreign key (reported_id) references auth.users (id) on delete set null;
alter table public.reports
  add constraint reports_reporter_id_fkey foreign key (reporter_id) references auth.users (id) on delete set null;

-- Copy the name in just before the account row goes. Never blocks the delete.
create or replace function public.reports_keep_names()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  nm text;
begin
  begin
    select coalesce(p.username, p.discord_username) into nm from public.profiles p where p.id = old.id;
    if nm is not null then
      update public.reports r set reported_name = coalesce(r.reported_name, nm) where r.reported_id = old.id;
      update public.reports r set reporter_name = coalesce(r.reporter_name, nm) where r.reporter_id = old.id;
    end if;
  exception when others then
    null; -- the names are a nicety; the account is deleted regardless
  end;
  return old;
end;
$$;
revoke all on function public.reports_keep_names() from public, anon, authenticated;

-- Created only if missing, never dropped and made again: auth.users belongs to
-- supabase_auth_admin, and dropping a trigger on it needs its owner, while
-- creating one needs only the TRIGGER privilege the SQL editor has. So a
-- second run of this file leaves the trigger alone instead of failing.
do $t$
begin
  if not exists (
    select 1 from pg_trigger
     where tgrelid = 'auth.users'::regclass and tgname = 'reports_keep_names' and not tgisinternal
  ) then
    create trigger reports_keep_names
      before delete on auth.users
      for each row execute function public.reports_keep_names();
  end if;
end
$t$;

-- Undo (for the future only):
--   drop trigger if exists reports_keep_names on auth.users;   -- may need the dashboard (Database > Triggers): auth.users is not the editor's own table
--   drop function if exists public.reports_keep_names();
--   delete from public.reports where reported_id is null or reporter_id is null;   -- destructive: back it up first
--   alter table public.reports drop constraint if exists reports_reported_id_fkey;
--   alter table public.reports add constraint reports_reported_id_fkey foreign key (reported_id) references auth.users (id) on delete cascade;
--   alter table public.reports drop constraint if exists reports_reporter_id_fkey;
--   alter table public.reports add constraint reports_reporter_id_fkey foreign key (reporter_id) references auth.users (id) on delete cascade;
--   alter table public.reports alter column reported_id set not null;
--   alter table public.reports alter column reporter_id set not null;
