-- Notes on the news: what a member decoded in a headline.
--
-- One table, public.headline_notes. A note hangs on a headline by the id
-- the wire gives it (a short hash of the article's link, see
-- src/lib/news/headlines.ts), with the headline's words and link kept
-- beside it, so the note still reads once the story has left the wire. A
-- note carries the phrase the member picked out of the headline, the
-- cypher and the value it landed on, and a line of their own; a phrase or
-- a line, at least one. Everyone reads notes, visitors included, since
-- News itself is open; a member writes and deletes only their own. Names
-- beside notes come through member_profile in the app, as posts' do.
--
-- Run once in the SQL editor of the shared Supabase project.

create table if not exists public.headline_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  headline_id text not null check (char_length(headline_id) between 1 and 32),
  headline text not null check (char_length(headline) between 1 and 300),
  link text not null check (link like 'https://%' or link like 'http://%'),
  phrase text check (phrase is null or char_length(phrase) between 1 and 200),
  cipher text check (cipher is null or char_length(cipher) <= 60),
  value integer,
  body text not null default '' check (char_length(body) <= 500),
  created_at timestamptz not null default now(),
  constraint headline_notes_not_empty check (char_length(btrim(body)) > 0 or phrase is not null)
);
create index if not exists headline_notes_headline_idx on public.headline_notes (headline_id, created_at desc);
create index if not exists headline_notes_user_idx on public.headline_notes (user_id, created_at desc);

alter table public.headline_notes enable row level security;

drop policy if exists headline_notes_read on public.headline_notes;
create policy headline_notes_read on public.headline_notes for select to anon, authenticated using (true);
drop policy if exists headline_notes_insert_own on public.headline_notes;
create policy headline_notes_insert_own on public.headline_notes for insert to authenticated with check (user_id = auth.uid());
drop policy if exists headline_notes_delete_own on public.headline_notes;
create policy headline_notes_delete_own on public.headline_notes for delete to authenticated using (user_id = auth.uid());

-- The project's default privileges hand every new table to anon and
-- authenticated in full; take that back first, then grant only what the
-- policies above allow.
revoke all on public.headline_notes from anon, authenticated;
grant select on public.headline_notes to anon, authenticated;
grant insert, delete on public.headline_notes to authenticated;
