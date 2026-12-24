-- =====================================================================
-- The Dex, kept dates and saved reports, saved to the member's account
--
-- Until now these three lived only in the browser (localStorage keys
-- cyphers.dex.v1, cyphers.dates.v1 and cyphers.reports.v1): a cleared
-- browser, the calculator's old "Reset" twice, or a second device meant
-- they were gone or missing. Each now has a table of the member's own
-- rows, written by the browser (src/lib/account-lists/). On sign-in the
-- browser's copy and the account's copy are merged, the newer entry
-- winning, so whatever was kept in the browser before this ran is carried
-- into the account the first time (the one-time import). A copy that
-- belongs to another account on a shared device is never pushed
-- (src/lib/local-owner.ts).
--
--   dex_entries    one row per number caught: the number, a title, notes
--   kept_dates     one row per date kept on the Dates page, with its label
--   saved_reports  one row per report saved, as the plain text shown
--
-- Only the member reads or writes their own rows; nothing else exposes them.
-- Each table has a cap on rows per member, matching what the browser keeps,
-- so nobody can fill the database through them.
--
-- Run once in the SQL editor of the shared Supabase project. Safe to re-run.
-- =====================================================================

-- ---- tables -----------------------------------------------------------

create table if not exists public.dex_entries (
  user_id uuid not null references public.profiles(id) on delete cascade,
  n bigint not null check (n between 0 and 9999999),
  title text not null default '' check (char_length(title) <= 80),
  notes text not null default '' check (char_length(notes) <= 4000),
  added_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, n)
);

create table if not exists public.kept_dates (
  user_id uuid not null references public.profiles(id) on delete cascade,
  id text not null check (char_length(id) between 1 and 64),
  day text not null check (day ~ '^-?[0-9]{4,6}-[0-9]{2}-[0-9]{2}$'),
  label text not null default '' check (char_length(label) <= 80),
  added_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.saved_reports (
  user_id uuid not null references public.profiles(id) on delete cascade,
  id text not null check (char_length(id) between 1 and 40),
  kind text not null check (char_length(kind) between 1 and 40),
  title text not null default '' check (char_length(title) <= 200),
  subtitle text not null default '' check (char_length(subtitle) <= 400),
  body text not null default '' check (char_length(body) <= 60000),
  saved_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- ---- caps: rows per member --------------------------------------------
-- The browser keeps at most 2,000 Dex entries and 200 reports; dates get 500.
-- The browser saves with an upsert, and a before-insert trigger fires for an
-- upsert that ends as an update too, so a row that is already there (same
-- key, named by the second argument) always passes: a full Dex can still be
-- edited.

create or replace function public.account_list_cap()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  cap int := tg_argv[0]::int;
  key text := tg_argv[1];
  held int;
  already boolean;
begin
  execute format('select count(*), coalesce(bool_or(%I::text = $2), false) from public.%I where user_id = $1', key, tg_table_name)
    into held, already
    using new.user_id, to_jsonb(new) ->> key;
  if held >= cap and not already then
    raise exception 'You can keep at most % of these.', cap using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
revoke all on function public.account_list_cap() from public, anon, authenticated;

drop trigger if exists dex_entries_cap on public.dex_entries;
create trigger dex_entries_cap before insert on public.dex_entries
  for each row execute function public.account_list_cap('2000', 'n');

drop trigger if exists kept_dates_cap on public.kept_dates;
create trigger kept_dates_cap before insert on public.kept_dates
  for each row execute function public.account_list_cap('500', 'id');

drop trigger if exists saved_reports_cap on public.saved_reports;
create trigger saved_reports_cap before insert on public.saved_reports
  for each row execute function public.account_list_cap('200', 'id');

-- ---- access: the member's own rows only --------------------------------

alter table public.dex_entries enable row level security;
alter table public.kept_dates enable row level security;
alter table public.saved_reports enable row level security;

drop policy if exists dex_entries_own on public.dex_entries;
create policy dex_entries_own on public.dex_entries
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists kept_dates_own on public.kept_dates;
create policy kept_dates_own on public.kept_dates
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists saved_reports_own on public.saved_reports;
create policy saved_reports_own on public.saved_reports
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- The project's default privileges give every new table to anon and
-- authenticated in full; take that back first, then grant only what the
-- policies above allow. anon gets nothing.
revoke all on public.dex_entries from anon, authenticated;
revoke all on public.kept_dates from anon, authenticated;
revoke all on public.saved_reports from anon, authenticated;
grant select, insert, update, delete on public.dex_entries to authenticated;
grant select, insert, update, delete on public.kept_dates to authenticated;
grant select, insert, update, delete on public.saved_reports to authenticated;

comment on table public.dex_entries is 'A member''s Dex: numbers caught, each with a title and notes. Own rows only. Synced from the browser (cyphers.dex.v1).';
comment on table public.kept_dates is 'Dates a member kept on the Dates page, with a label. Own rows only. Synced from the browser (cyphers.dates.v1).';
comment on table public.saved_reports is 'Reports a member saved, as plain text. Own rows only. Synced from the browser (cyphers.reports.v1).';
