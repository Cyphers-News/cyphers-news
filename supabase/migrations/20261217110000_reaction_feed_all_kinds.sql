-- =====================================================================
-- The reaction feed ranks every phrase reaction, not only the first four
--
-- Phrases take eight reactions since 20261213000000_more_reactions.sql,
-- but phrases_by_reaction_page (the Log's reaction tabs, the Leaders
-- boards) still refused all but heart, like, laugh and ccru, so Mind blown
-- 🤯, Facts 💯, Out there 🛸 and Prophetic 🔮 had no tab. The Log adds those
-- four tabs; this lets the feed answer them.
--
-- Three edits to the live function, nothing else:
--   1. the kinds it takes: the four, plus mind, facts, ufo, oracle
--   2. reaction_counts counts the kind asked for (picked_count, picked_last)
--   3. reaction_count and last_reacted_at read those, where a four-way case
--      used to pick heart/like/laugh and fall through to ccru for anything
--      else (which, for a new kind, would have ranked by CCRU)
-- For the four old kinds the result is the same as before: counting the
-- rows of the asked kind is what the case picked. The rows still carry the
-- four named counts; the site folds the other four in from
-- phrase_reaction_tally, as it already does. The original calculator only
-- asks for the four old kinds and sees no change.
--
-- The edits are made to the live definition itself (pg_get_functiondef),
-- and only when it is the exact version this was written against (its md5), so nothing else in it can change. CREATE OR REPLACE keeps
-- its owner, grants (EXECUTE for authenticated and service_role only),
-- SECURITY DEFINER and search_path ''. Safe to re-run: once widened it says
-- so and does nothing.
--
-- To undo (back to the four kinds), run the same three edits the other way:
--   replace the kinds list with ('heart','like','laugh','ccru'), take out the
--   picked_count and picked_last lines, and put back
--     case reaction_type
--       when 'heart' then c.heart_count when 'like' then c.like_count
--       when 'laugh' then c.laugh_count else c.ccru_count end as reaction_count,
--     case reaction_type
--       when 'heart' then c.heart_last when 'like' then c.like_last
--       when 'laugh' then c.laugh_last else c.ccru_last end as last_reacted_at,
--   The Log's four new tabs then answer "Unknown reaction type".
-- Run once in the SQL editor of the shared Supabase project.
-- =====================================================================

do $mig$
declare
  fn constant regprocedure := 'public.phrases_by_reaction_page(text,text,integer,jsonb)'::regprocedure;
  old_def text := pg_get_functiondef(fn);
  new_def text;
  kinds_re constant text := $r$reaction_type\s+not\s+in\s+\('heart','like','laugh','ccru'\)$r$;
  mine_re constant text := $r$(bool_or\(r\.reaction\s*=\s*'ccru'\s+and\s+r\.user_id\s*=\s*auth\.uid\(\)\)\s+as\s+ccru_mine)$r$;
  count_re constant text := $r$case\s+reaction_type\s+when\s+'heart'\s+then\s+c\.heart_count\s+when\s+'like'\s+then\s+c\.like_count\s+when\s+'laugh'\s+then\s+c\.laugh_count\s+else\s+c\.ccru_count\s+end\s+as\s+reaction_count$r$;
  last_re constant text := $r$case\s+reaction_type\s+when\s+'heart'\s+then\s+c\.heart_last\s+when\s+'like'\s+then\s+c\.like_last\s+when\s+'laugh'\s+then\s+c\.laugh_last\s+else\s+c\.ccru_last\s+end\s+as\s+last_reacted_at$r$;
begin
  if position('c.picked_count as reaction_count' in old_def) > 0 then
    raise notice 'phrases_by_reaction_page already ranks every phrase reaction: nothing to do';
    return;
  end if;
  if md5(old_def) <> 'e59daa5297c848a089fa12c8d57918e7' then
    raise exception 'phrases_by_reaction_page is not the version this was written against (md5 %); nothing changed', md5(old_def);
  end if;
  if regexp_count(old_def, kinds_re) <> 1 or regexp_count(old_def, mine_re) <> 1
     or regexp_count(old_def, count_re) <> 1 or regexp_count(old_def, last_re) <> 1 then
    raise exception 'phrases_by_reaction_page does not read as expected; nothing changed';
  end if;

  new_def := regexp_replace(old_def, kinds_re, $s$reaction_type not in ('heart','like','laugh','ccru','mind','facts','ufo','oracle')$s$);
  new_def := regexp_replace(new_def, mine_re, E'\\1,\n      count(*) filter (where r.reaction = reaction_type)::integer as picked_count,\n      max(r.created_at) filter (where r.reaction = reaction_type) as picked_last');
  new_def := regexp_replace(new_def, count_re, 'c.picked_count as reaction_count');
  new_def := regexp_replace(new_def, last_re, 'c.picked_last as last_reacted_at');

  if position($s$'mind','facts','ufo','oracle'$s$ in new_def) = 0
     or position('as picked_count' in new_def) = 0 or position('as picked_last' in new_def) = 0
     or position('c.picked_count as reaction_count' in new_def) = 0 or position('c.picked_last as last_reacted_at' in new_def) = 0 then
    raise exception 'An edit did not land; nothing changed';
  end if;

  execute new_def;
end
$mig$;
