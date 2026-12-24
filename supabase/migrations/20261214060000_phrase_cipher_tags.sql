-- =====================================================================
-- More than one cypher on a published phrase
--
-- A phrase is published with one cypher and its value (cipher, value). A
-- find is often a collision: the same number in two or three cyphers, or a
-- phrase that lands on something in each of several. tags holds the further
-- cyphers the member tagged it with, each with what the phrase comes to in
-- it, as a small JSON array:
--
--   [{"cipher": "Synx", "value": 222}, {"cipher": "Standard", "value": 222}]
--
-- The first cypher stays in cipher/value, so every feed, the leaderboard and
-- the calculators keep working unchanged; Legion reads tags beside them.
-- Optional: older rows and a phrase with one cypher have none.
--
-- Rows are written by their owner only, under the insert policy the table
-- already has; the checks keep a tag list small and free of markup. The
-- page reads each tag back against its own list of cyphers and drops any
-- name it does not know, so nothing here is shown as it was stored.
--
-- Safe to re-run.
-- =====================================================================

alter table public.phrase_submissions
  add column if not exists tags jsonb;

alter table public.phrase_submissions
  drop constraint if exists phrase_submissions_tags_shape;
alter table public.phrase_submissions
  add constraint phrase_submissions_tags_shape
  check (
    tags is null
    or (
      jsonb_typeof(tags) = 'array'
      and jsonb_array_length(tags) <= 8
      and length(tags::text) <= 800
      and tags::text !~ '[<>]'
    )
  );

comment on column public.phrase_submissions.tags is
  'Further cyphers the member tagged the phrase with, as [{"cipher": name, "value": n}], up to eight. The first cypher stays in cipher/value. Null on most rows.';
