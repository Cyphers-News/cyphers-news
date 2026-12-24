-- Likes on the database's own phrases, as Legion shows them.
--
-- Legion slips phrases from the calculator's phrase database (public/db.txt)
-- in among the members' published ones, with no name on them. A member can
-- like one, as they would react to a published phrase. These phrases are
-- not submissions, so they have no id: a like hangs on the phrase's text.
--
-- One table, public.db_phrase_likes: one row per member per phrase. A member
-- sees and changes only their own rows; everyone signed in learns the
-- counts, and whether they gave one, through db_phrase_like_counts(), which
-- never says who liked what. Visitors get nothing (Legion is for members).
--
-- Run once in the SQL editor of the shared Supabase project. Until it is
-- run, Legion leaves the heart off these phrases and keeps everything else.

create table if not exists public.db_phrase_likes (
  phrase text not null check (char_length(phrase) between 1 and 300),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (phrase, user_id)
);
create index if not exists db_phrase_likes_user_idx on public.db_phrase_likes (user_id, created_at desc);

alter table public.db_phrase_likes enable row level security;

drop policy if exists db_phrase_likes_read_own on public.db_phrase_likes;
create policy db_phrase_likes_read_own on public.db_phrase_likes for select to authenticated using (user_id = auth.uid());
drop policy if exists db_phrase_likes_insert_own on public.db_phrase_likes;
create policy db_phrase_likes_insert_own on public.db_phrase_likes for insert to authenticated with check (user_id = auth.uid());
drop policy if exists db_phrase_likes_delete_own on public.db_phrase_likes;
create policy db_phrase_likes_delete_own on public.db_phrase_likes for delete to authenticated using (user_id = auth.uid());

-- The project's default privileges hand every new table to anon and
-- authenticated in full; take that back first, then grant only what the
-- policies above allow.
revoke all on public.db_phrase_likes from anon, authenticated;
grant select, insert, delete on public.db_phrase_likes to authenticated;

-- How many likes each of these phrases has, and whether the caller gave one.
-- Security definer so it can count everyone's rows, which the policies hide;
-- it returns counts only. At most 100 phrases a call.
create or replace function public.db_phrase_like_counts(phrases text[])
returns table (phrase text, likes integer, mine boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select p.phrase,
         count(l.user_id)::integer as likes,
         coalesce(bool_or(l.user_id = auth.uid()), false) as mine
  from unnest(phrases[1:100]) as p(phrase)
  left join public.db_phrase_likes l on l.phrase = p.phrase
  where auth.uid() is not null
  group by p.phrase
$$;

revoke all on function public.db_phrase_like_counts(text[]) from public, anon;
grant execute on function public.db_phrase_like_counts(text[]) to authenticated;
