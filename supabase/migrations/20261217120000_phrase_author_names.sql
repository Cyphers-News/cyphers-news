-- Names on the Log's search and Out there boards (16 Dec 2026)
--
-- WHY
--   Those boards read published phrases straight from phrase_submissions and
--   then asked public_profiles for the authors' names. public_profiles has
--   been closed to the API since 20260820020000 (it is internal: only
--   security definer functions join it), so that read gets a 403 and every
--   author shows as "Anonymous". The other boards are fine: their functions
--   (phrases_by_reaction_page, top_this_week, ...) join the names inside the
--   database.
--
-- WHAT
--   One read-only function, phrase_author_names(ids): the public name and
--   picture (the same two columns every board already shows) of members who
--   have published at least one phrase, for up to 100 ids at a time. It does
--   not reopen public_profiles, returns nothing for a member who never
--   published, and never returns email or any other column.
--
-- NOTHING ELSE CHANGES
--   No table, column, policy or existing grant is touched; no data is written.
--
-- UNDO
--   drop function if exists public.phrase_author_names(uuid[]);

create or replace function public.phrase_author_names(ids uuid[])
returns table (id uuid, display_name text, avatar text)
language sql
stable
security definer
set search_path = ''
as $$
  select pp.id, pp.display_name, pp.avatar
  from public.public_profiles pp
  where pp.id = any (ids[1:100])
    and exists (select 1 from public.phrase_submissions s where s.user_id = pp.id);
$$;

comment on function public.phrase_author_names(uuid[]) is
  'Public name and picture of phrase authors, for the Log''s search and Out there boards. Members who published only; up to 100 ids; never email. See 20261217120000_phrase_author_names.sql.';

-- new functions are executable by PUBLIC by default: close it, then open it to members only
revoke all on function public.phrase_author_names(uuid[]) from public, anon;
grant execute on function public.phrase_author_names(uuid[]) to authenticated, service_role;
