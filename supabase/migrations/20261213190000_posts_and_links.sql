-- Profile links and member updates.
--
-- Links: a jsonb column on the member's own profiles row, an array of
-- {label, url}, at most 8, each url https. Written by the member (column
-- grant, as every editable profile column has), read by visitors through
-- member_profile_extras, which gains the column.
--
-- Updates: one table, public.posts. A post is a line of text, a photo, or
-- both, by one member. Every member reads every post (as with published
-- phrases); a member inserts and deletes only their own. The photo file goes
-- in the existing avatars bucket under the member's own folder, in posts/
-- (<uid>/posts/<time>.webp), which the avatar housekeeping leaves alone, so
-- storage needs no change.
--
-- Run once in the SQL editor of the shared Supabase project.

alter table public.profiles
  add column if not exists links jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_links_shape') then
    alter table public.profiles
      add constraint profiles_links_shape
      check (jsonb_typeof(links) = 'array' and jsonb_array_length(links) <= 8);
  end if;
end $$;

grant update (links) on public.profiles to authenticated;

-- member_profile_extras gains links; a function's columns cannot change in
-- place, so it is dropped and made again with the same rules.
drop function if exists public.member_profile_extras(uuid);
create function public.member_profile_extras(target uuid)
returns table (banner_url text, featured_phrase uuid, pinned_phrases uuid[], links jsonb)
language sql
stable
security definer
set search_path = public
as $$
  select p.banner_url, p.featured_phrase, p.pinned_phrases, p.links
  from public.profiles p
  where p.id = target
    and exists (select 1 from public.member_profile(target));
$$;
revoke all on function public.member_profile_extras(uuid) from public;
grant execute on function public.member_profile_extras(uuid) to authenticated;

-- Updates
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null default '' check (char_length(body) <= 1000),
  photo_url text check (photo_url is null or photo_url like 'https://%'),
  created_at timestamptz not null default now(),
  constraint posts_not_empty check (char_length(btrim(body)) > 0 or photo_url is not null)
);
create index if not exists posts_created_at_idx on public.posts (created_at desc);
create index if not exists posts_user_created_idx on public.posts (user_id, created_at desc);

alter table public.posts enable row level security;

drop policy if exists posts_read on public.posts;
create policy posts_read on public.posts for select to authenticated using (true);
drop policy if exists posts_insert_own on public.posts;
create policy posts_insert_own on public.posts for insert to authenticated with check (user_id = auth.uid());
drop policy if exists posts_delete_own on public.posts;
create policy posts_delete_own on public.posts for delete to authenticated using (user_id = auth.uid());

grant select, insert, delete on public.posts to authenticated;
