-- =====================================================================
-- The Log (a member's numerology journal), saved to the member's account
--
-- Until now the Log lived only in the browser (localStorage key
-- cyphers.log.v1): a cleared browser or a second device meant the whole
-- journal was gone or missing. It now has a table of the member's own rows,
-- written by the browser the same way as the Dex, kept dates and saved
-- reports (src/lib/account-lists/, see 20261214070000_dex_dates_reports.sql).
-- On sign-in the browser's copy and the account's copy are merged, the
-- newer entry winning, so a journal kept before this ran is carried into
-- the account the first time (the one-time import). A copy that belongs to
-- another account on a shared device is never pushed (src/lib/local-owner.ts).
--
--   log_entries   one row per sighting: when it was seen (the member's own
--                 wall-clock time, as typed, no zone), what was seen, the
--                 number in it, its kind, where, a note and a mood
--
-- Only the member reads or writes their own rows; nothing else exposes them.
-- The cap of 3,000 rows per member matches what the browser keeps.
-- Deleting the account removes the rows (the user_id cascades from profiles,
-- which cascades from auth.users).
--
-- Non-destructive: creates one table and its trigger, policy and grants.
-- Needs 20261214070000 to have run first (it defines account_list_cap).
-- Run it BEFORE the code that uses it goes live, so no member ever keeps a
-- journal while the table is absent (the browser claims such a journal for
-- its member anyway, but a shared device cannot carry it over).
-- Run once in the SQL editor of the shared Supabase project. Safe to re-run.
-- =====================================================================

do $$
begin
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'account_list_cap') then
    raise exception 'Run 20261214070000_dex_dates_reports.sql first: it defines public.account_list_cap().';
  end if;
end $$;

-- ---- table ------------------------------------------------------------

create table if not exists public.log_entries (
  user_id uuid not null references public.profiles(id) on delete cascade,
  id text not null check (char_length(id) between 1 and 40),
  -- local time as the member saw it, YYYY-MM-DDTHH:MM (the shape of a datetime-local field)
  seen_at text not null check (seen_at ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$'),
  what text not null default '' check (char_length(what) <= 200),
  n bigint check (n is null or n between 0 and 9999999999),
  kind text not null default 'note' check (kind in ('clock', 'number', 'date', 'phrase', 'dream', 'note')),
  place text not null default '' check (char_length(place) <= 120),
  note text not null default '' check (char_length(note) <= 4000),
  mood text not null default '' check (mood in ('', 'good', 'mixed', 'hard')),
  added_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- ---- cap: rows per member ---------------------------------------------
-- The browser keeps at most 3,000 entries. The before-insert trigger lets a
-- row that is already there (same id) through, so a full Log can still be
-- edited; only a 3,001st new entry is refused.

drop trigger if exists log_entries_cap on public.log_entries;
create trigger log_entries_cap before insert on public.log_entries
  for each row execute function public.account_list_cap('3000', 'id');

-- ---- access: the member's own rows only --------------------------------

alter table public.log_entries enable row level security;

drop policy if exists log_entries_own on public.log_entries;
create policy log_entries_own on public.log_entries
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- The project's default privileges give every new table to anon and
-- authenticated in full; take that back first, then grant only what the
-- policy above allows. anon gets nothing.
revoke all on public.log_entries from anon, authenticated;
grant select, insert, update, delete on public.log_entries to authenticated;

comment on table public.log_entries is 'A member''s Log: the numerology journal, one row per sighting. Own rows only. Synced from the browser (cyphers.log.v1).';
