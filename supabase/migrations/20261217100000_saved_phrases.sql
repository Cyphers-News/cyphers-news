-- =====================================================================
-- Phrases saved from others, saved to the member's account
--
-- The Log's Saved tab is a switch: "Your own" is the
-- member's calculator history, and "From others" is the phrases they pressed
-- Save on, on someone else's published phrase or one from the phrase
-- database. Before this, Save put the phrase into the calculator history,
-- so the two were mixed and nothing said which was which. The saved list
-- lives in the browser (localStorage key cyphers.saved-phrases.v1) and is
-- written to this table the same way as the Dex, kept dates, saved reports
-- and the Log (src/lib/account-lists/, see 20261214070000_dex_dates_reports.sql).
-- On sign-in the browser's copy and the account's copy are merged, so a list
-- saved before this ran is carried into the account the first time. A copy
-- that belongs to another account on a shared device is never pushed
-- (src/lib/local-owner.ts).
--
--   saved_phrases   one row per saved phrase: the phrase, its lower-case
--                   key (one row per phrase whatever its case), whose it was
--                   (a member's display name as it was when saved, or
--                   "Phrase database"), and when it was saved
--
-- Only the member reads or writes their own rows; nothing else exposes them.
-- The cap of 2,000 rows per member matches what the browser keeps.
-- Deleting the account removes the rows (the user_id cascades from profiles,
-- which cascades from auth.users).
--
-- Non-destructive: creates one table and its trigger, policy and grants.
-- Needs 20261214070000 to have run first (it defines account_list_cap).
-- Run once in the SQL editor of the shared Supabase project. Safe to re-run.
-- =====================================================================

do $$
begin
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'account_list_cap') then
    raise exception 'Run 20261214070000_dex_dates_reports.sql first: it defines public.account_list_cap().';
  end if;
end $$;

-- ---- table ------------------------------------------------------------

create table if not exists public.saved_phrases (
  user_id uuid not null references public.profiles(id) on delete cascade,
  phrase_key text not null check (char_length(phrase_key) between 1 and 500 and phrase_key = lower(phrase_key)),
  phrase text not null check (char_length(phrase) between 1 and 500),
  saved_from text not null default '' check (char_length(saved_from) <= 80),
  added_at timestamptz not null default now(),
  primary key (user_id, phrase_key)
);

-- ---- cap: rows per member ---------------------------------------------
-- The browser keeps at most 2,000 saved phrases. The before-insert trigger
-- lets a row that is already there (same key) through; only a 2,001st new
-- phrase is refused.

drop trigger if exists saved_phrases_cap on public.saved_phrases;
create trigger saved_phrases_cap before insert on public.saved_phrases
  for each row execute function public.account_list_cap('2000', 'phrase_key');

-- ---- access: the member's own rows only --------------------------------

alter table public.saved_phrases enable row level security;

drop policy if exists saved_phrases_own on public.saved_phrases;
create policy saved_phrases_own on public.saved_phrases
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- The project's default privileges give every new table to anon and
-- authenticated in full; take that back first, then grant only what the
-- policy above allows. anon gets nothing.
revoke all on public.saved_phrases from anon, authenticated;
grant select, insert, update, delete on public.saved_phrases to authenticated;

comment on table public.saved_phrases is 'Phrases a member saved from others (the Log''s Saved tab, From others). Own rows only. Synced from the browser (cyphers.saved-phrases.v1).';
