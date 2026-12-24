-- Legacy profile: a banner picture, a featured phrase and pinned phrases.
--
-- Three columns on the member's own row in public.profiles (no new table),
-- and one function so other members can read them under the same rules as
-- member_profile: a member who may open your page may see your banner,
-- your featured phrase and your pins; anyone else gets no row.
--
-- The banner file itself goes in the existing avatars bucket, under the
-- member's own folder, in a banner/ subfolder: <uid>/banner/banner-<time>.webp.
-- The bucket's policies already let a member write under their own folder and
-- everyone read, so storage needs no change. The avatar housekeeping lists only
-- the top of the folder, so it leaves banner/ alone.
--
-- Run once in the SQL editor of the shared Supabase project.

alter table public.profiles
  add column if not exists banner_url text,
  add column if not exists featured_phrase uuid,
  add column if not exists pinned_phrases uuid[] not null default '{}';

-- at most six pins (the site shows up to six)
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_pinned_phrases_max') then
    alter table public.profiles
      add constraint profiles_pinned_phrases_max
      check (coalesce(array_length(pinned_phrases, 1), 0) <= 6);
  end if;
end $$;

-- The ids point at phrase_submissions. A withdrawn phrase leaves a dangling
-- id, which the site skips when it renders, so no foreign key is needed.

create or replace function public.member_profile_extras(target uuid)
returns table (banner_url text, featured_phrase uuid, pinned_phrases uuid[])
language sql
stable
security definer
set search_path = public
as $$
  select p.banner_url, p.featured_phrase, p.pinned_phrases
  from public.profiles p
  where p.id = target
    -- the same visibility as the member page itself: no row for a member you may not see
    and exists (select 1 from public.member_profile(target));
$$;

revoke all on function public.member_profile_extras(uuid) from public;
grant execute on function public.member_profile_extras(uuid) to authenticated;

-- profiles is written through column-level grants (each editable column is
-- granted to authenticated on its own; the row policy keeps it to the member's
-- own row), so the three new columns need the same grant or a save says
-- "permission denied for table profiles".
grant update (banner_url, featured_phrase, pinned_phrases) on public.profiles to authenticated;
