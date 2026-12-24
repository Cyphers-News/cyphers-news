-- =====================================================================
-- The chat filter stops refusing harmless lines
--
-- The bug: public.mod_check takes the spaces out of a message before it
-- looks for the words in public.mod_rules, so that "b a d w o r d" is caught.
-- That also finds a rude word across two innocent ones: "Just watched this",
-- "I wish it was true" and hundreds of others were refused.
--
-- What changes. The words are still joined and searched exactly as before.
-- But when a rude word is found, one more question is asked before the line
-- is refused: is it really there, or do two innocent words only make it
-- between them?
--   1. public.mod_joins, a new table: the joins known to be harmless.
--   2. public.mod_match_counts, a new function: the question itself.
--        * the word is inside one word as written: it counts;
--        * it runs over several, and mod_joins knows them as harmless: it
--          does not count;
--        * it runs over several and mod_joins does not know them (spelled
--          out letter by letter, cut in two, cut by an invisible character):
--          it counts, as today. It also does when those words have more than
--          100 letters: they are not looked up, as that would take seconds on
--          a word of thousands.
--      A number written in digits is no longer read as a word: "The value
--      is 455" passes.
--   3. mod_check and its twin mod_check_except ask it. Their names,
--      arguments, answers, order and grants stay the same, so nothing that
--      calls them changes: the chats, the forum, headline notes, the Social
--      pages, stories, livestream, share cards, projects and team rooms.
--   4. The rule for email addresses is not in this copy. The browser's own one is in
--      src/lib/community/precheck.ts and public/auth/chat.js.
--
-- It can only let more through, never less: both functions still need
-- today's match before they refuse.
--
-- THE LIST IS NOT IN THIS FILE, on purpose, and neither are the rules
-- themselves: every site keeps its own. While mod_joins is empty the filter
-- answers as it did before, apart from numbers.
--
-- To let another harmless line through later: add one row to mod_joins, or
-- one word to mod_allow when a single word is refused by itself.
--
-- Safe to run twice. Not destructive: one new table. Undo: at the end of this
-- file.
-- =====================================================================

-- Stop if the live filter is not the one this was written from. Two versions of
-- mod_norm_words will do: the one of 23 December, and the quicker one that
-- 20261223180000_security_check.sql puts in its place, which reads every text
-- the same. So these two migrations can be run in either order. Line endings
-- are left out of the comparison.
do $$
declare
  want constant jsonb := '{"mod_check": ["64b73a3981213bf262b31d5cbb9205e2", "97df577f6013464c951d7862a5131451"], "mod_check_except": ["52659c6022d1d13c53e189c1163e22cc", "8d2a385a5bdd1290880e6f6e7a5e1b55"], "mod_norm_words": ["fbf7d1947c3a8146b4cd546faf38ecdb", "10a55bb03adf747d5d77ea064238188c"], "mod_norm_tight": ["35a5917aeda200ae2c7490ed541a0c63"]}';
  r record;
  seen integer := 0;
begin
  for r in
    select p.proname, md5(replace(p.prosrc, chr(13), '')) as h
      from pg_proc p
     where p.pronamespace = 'public'::regnamespace
       and p.proname in ('mod_check', 'mod_check_except', 'mod_norm_words', 'mod_norm_tight')
  loop
    seen := seen + 1;
    if not ((want -> r.proname) ? r.h) then
      raise exception 'public.% is not the version this was written from (md5 %). Stop and compare before running.', r.proname, r.h;
    end if;
  end loop;
  if seen <> 4 then
    raise exception 'Expected exactly one of each of the four functions, found %', seen;
  end if;
end $$;


-- ---- 1. the harmless joins ----------------------------------------------

create table if not exists public.mod_joins (
  id       integer generated always as identity primary key,
  pattern  text not null,                  -- the word in mod_rules this is about
  harmless boolean not null default true,  -- true: an accident. false: still counts, whatever another row says
  words    text not null,                  -- the words as people write them, in lower case with one space between: a regular expression for all of them
  example  text not null,                  -- a line that shows it, for the checks
  -- a pattern that cannot be read is refused here, not later in somebody's chat
  constraint mod_joins_words check (('' ~ ('^(?:' || words || ')$')) is not null)
);
create unique index if not exists mod_joins_once on public.mod_joins (pattern, harmless, md5(words));

comment on table public.mod_joins is
  'Chat filter: words that are innocent side by side although the filter finds a rude one across them. Read by mod_match_counts only. Not public, like mod_rules.';

alter table public.mod_joins enable row level security;
revoke all on public.mod_joins from public, anon, authenticated;
revoke all on sequence public.mod_joins_id_seq from public, anon, authenticated;


-- ---- 2. does the word that was found count? -------------------------------

-- body, kind and pattern: the message and the rule that matched. w: the message
-- as the filter reads it, mod_norm_words(body), which the caller has already.
create or replace function public.mod_match_counts(body text, kind text, pattern text, w text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  -- What may stand between two words in ordinary writing. Not here: invisible
  -- characters, accents and emoji. A word cut by one of those was cut on purpose.
  ordinary constant text := E'[ \t\n\r\u00a0.,;:?"“”„«»()\\[\\]{}<>/\\\\|&+=*#%^~_''—–…-]';
  gaps   text[];     -- what stands before each word
  raws   text[];     -- each word as written, in lower case
  folds  text[] := string_to_array(w, ' ');  -- each word as the filter reads it
  kept   integer[];  -- the words that are joined: those not in mod_allow
  starts integer[];  -- where each of those begins in the joined text
  joined text;
  pos    integer;    -- where the rude word begins in the joined text
  fin    integer;    -- and the place just after it
  a      integer := 1;  -- the first and the last word it touches,
  b      integer;       --   counted among the kept ones
  f      integer;    -- the same two, counted among all
  l      integer;
  front  text;       -- what hangs on to the first of them: the "it" of "it's"
  rest   text;       -- and on to the last: the "known" of "well-known"
  size   integer;    -- how many letters that is altogether
  head   text;
  tail   text;
  bare   text;
  said   text;       -- the touched words as written
  more   text;       -- the same with the rest of a hyphenated last word
  known  boolean;
begin
  if kind not in ('word', 'tight') then return true; end if;

  select array_agg(x.m[1] order by x.n), array_agg(x.m[2] order by x.n) into gaps, raws
    from regexp_matches(translate(lower(body), '’‘´`ʼ′', repeat('''', 6)),
                        '([^a-z0-9$!@]*)([a-z0-9$!@]+)', 'g') with ordinality as x(m, n);
  -- anything unexpected counts, as it does without this function
  if cardinality(raws) is distinct from cardinality(folds) then return true; end if;

  -- a whole word: a number written in digits is a number, not letters
  if kind = 'word' then
    select string_agg(case when raws[i] ~ '^[0-9]+$' then raws[i] else folds[i] end, ' ' order by i)
      into said from generate_subscripts(raws, 1) as i;
    return coalesce(said ~ ('(^| )' || pattern || '( |$)'), true);
  end if;

  -- the words run together, as mod_norm_tight does it, and where each begins
  select array_agg(k.n order by k.n), array_agg(k.at order by k.n), string_agg(k.fold, '' order by k.n)
    into kept, starts, joined
    from (select x.n::integer as n, x.fold,
                 (1 + coalesce(sum(length(x.fold)) over (order by x.n rows between unbounded preceding and 1 preceding), 0))::integer as at
            from unnest(folds) with ordinality as x(fold, n)
           where x.fold not in (select m.word from public.mod_allow m)) k;
  pos := strpos(joined, pattern);
  if coalesce(pos, 0) = 0 then return true; end if;

  -- it may be there more than once: one that counts is enough
  while pos > 0 loop
    fin := pos + length(pattern);
    while starts[a + 1] <= pos loop a := a + 1; end loop;
    b := a;
    while starts[b + 1] < fin loop b := b + 1; end loop;
    if a = b then return true; end if;               -- inside one word
    f := kept[a];
    l := kept[b];
    for i in f + 1 .. l loop
      if gaps[i] !~ ordinary then return true; end if;  -- cut on purpose
    end loop;

    -- Longer than any words the list could mean (24 letters was the most in half
    -- a million lines of real writing): it counts, without being looked up. The
    -- steps below take seconds on a word of thousands of letters.
    front := case when gaps[f] in ('''', '.') then ltrim(raws[f - 1], '$!@') || gaps[f] end;
    rest := case when gaps[l + 1] = '-' then '-' || raws[l + 1] end;
    size := length(concat(front, rest));
    for k in a .. b loop
      size := size + length(raws[kept[k]]);
    end loop;
    if size > 100 then return true; end if;

    -- the touched words as written, without a $, ! or @ at either edge that is no part of the find
    head := raws[f];
    bare := ltrim(head, '$!@');
    if bare not in ('', head) and right(folds[f], length(public.mod_norm_words(bare))) = public.mod_norm_words(bare)
       and pos - starts[a] >= length(folds[f]) - length(public.mod_norm_words(bare)) then
      head := bare;
    end if;
    tail := raws[l];
    bare := rtrim(tail, '$!@');
    if bare not in ('', tail) and left(folds[l], length(public.mod_norm_words(bare))) = public.mod_norm_words(bare)
       and fin - starts[b] <= length(public.mod_norm_words(bare)) then
      tail := bare;
    end if;
    said := concat(front, head);
    for k in a + 1 .. b loop
      said := said || case when gaps[kept[k]] = '''' then '''' else ' ' end
                   || case when k = b then tail else raws[kept[k]] end;
    end loop;
    said := regexp_replace(said, '(.)\1{2,}', '\1', 'g');
    more := regexp_replace(concat(said, rest), '(.)\1{2,}', '\1', 'g');

    select bool_and(j.harmless) into known
      from public.mod_joins j
     where j.pattern = mod_match_counts.pattern
       and (said ~ ('^(?:' || j.words || ')$') or more ~ ('^(?:' || j.words || ')$'));
    if known is not true then return true; end if;   -- no row knows them, or one says it still counts

    f := strpos(substr(joined, pos + 1), pattern);
    pos := case when f > 0 then pos + f else 0 end;
  end loop;
  return false;
end;
$$;

comment on function public.mod_match_counts(text, text, text, text) is
  'Chat filter: the word a rule found in the joined text, is it really there, or do innocent words only make it between them (mod_joins)?';

revoke all on function public.mod_match_counts(text, text, text, text) from public, anon, authenticated;
grant execute on function public.mod_match_counts(text, text, text, text) to service_role;


-- ---- 3. the filter and its twin ask it --------------------------------------
-- The same as before but for "and public.mod_match_counts(...)", twice in each.

create or replace function public.mod_check(body text)
returns table (ok boolean, category text, note text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  w text := public.mod_norm_words(body);
  t text := public.mod_norm_tight(body);
  r record;
begin
  for r in
    select mr.* from public.mod_rules mr where mr.enabled
    -- shapes before vocabulary: "call me on 07700 900123" should be reported
    -- as a phone number, which is the useful half
    order by case mr.category when 'personal' then 0 when 'link' then 1
                              when 'contact' then 2 when 'age' then 3 else 4 end, mr.id
  loop
    if r.kind = 'word' then
      if w ~ ('(^| )' || r.pattern || '( |$)')
         and public.mod_match_counts(body, r.kind, r.pattern, w) then
        return query select false, r.category, r.note; return;
      end if;
    elsif r.kind = 'tight' then
      if t like '%' || r.pattern || '%'
         and public.mod_match_counts(body, r.kind, r.pattern, w) then
        return query select false, r.category, r.note; return;
      end if;
    else
      if body ~* r.pattern then
        return query select false, r.category, r.note; return;
      end if;
    end if;
  end loop;
  return query select true, null::text, null::text;
end;
$$;

revoke all on function public.mod_check(text) from public, anon, authenticated;
grant execute on function public.mod_check(text) to service_role;

create or replace function public.mod_check_except(body text, skip text[])
returns table (ok boolean, category text, note text)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  w text := public.mod_norm_words(body);
  t text := public.mod_norm_tight(body);
  r record;
begin
  for r in
    select mr.* from public.mod_rules mr
     where mr.enabled and not (mr.category = any (coalesce(skip, '{}'::text[])))
     order by mr.id
  loop
    if r.kind = 'word' then
      if w ~ ('(^| )' || r.pattern || '( |$)')
         and public.mod_match_counts(body, r.kind, r.pattern, w) then
        return query select false, r.category, r.note; return;
      end if;
    elsif r.kind = 'tight' then
      if t like '%' || r.pattern || '%'
         and public.mod_match_counts(body, r.kind, r.pattern, w) then
        return query select false, r.category, r.note; return;
      end if;
    else
      if body ~* r.pattern then
        return query select false, r.category, r.note; return;
      end if;
    end if;
  end loop;
  return query select true, null::text, null::text;
end;
$$;

revoke all on function public.mod_check_except(text, text[]) from public, anon, authenticated;
grant execute on function public.mod_check_except(text, text[]) to service_role;


-- ---- 4. email addresses -------------------------------------------------------
-- A row of public.mod_rules, and so not in this copy: every site keeps its own rules.


/*
-- ---- Undo -----------------------------------------------------------------
-- Puts the filter back exactly as it was.
begin;

create or replace function public.mod_check(body text)
returns table (ok boolean, category text, note text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  w text := public.mod_norm_words(body);
  t text := public.mod_norm_tight(body);
  r record;
begin
  for r in
    select mr.* from public.mod_rules mr where mr.enabled
    -- shapes before vocabulary: "call me on 07700 900123" should be reported
    -- as a phone number, which is the useful half
    order by case mr.category when 'personal' then 0 when 'link' then 1
                              when 'contact' then 2 when 'age' then 3 else 4 end, mr.id
  loop
    if r.kind = 'word' then
      if w ~ ('(^| )' || r.pattern || '( |$)') then
        return query select false, r.category, r.note; return;
      end if;
    elsif r.kind = 'tight' then
      if t like '%' || r.pattern || '%' then
        return query select false, r.category, r.note; return;
      end if;
    else
      if body ~* r.pattern then
        return query select false, r.category, r.note; return;
      end if;
    end if;
  end loop;
  return query select true, null::text, null::text;
end;
$$;

create or replace function public.mod_check_except(body text, skip text[])
returns table (ok boolean, category text, note text)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  w text := public.mod_norm_words(body);
  t text := public.mod_norm_tight(body);
  r record;
begin
  for r in
    select mr.* from public.mod_rules mr
     where mr.enabled and not (mr.category = any (coalesce(skip, '{}'::text[])))
     order by mr.id
  loop
    if r.kind = 'word' then
      if w ~ ('(^| )' || r.pattern || '( |$)') then
        return query select false, r.category, r.note; return;
      end if;
    elsif r.kind = 'tight' then
      if t like '%' || r.pattern || '%' then
        return query select false, r.category, r.note; return;
      end if;
    else
      if body ~* r.pattern then
        return query select false, r.category, r.note; return;
      end if;
    end if;
  end loop;
  return query select true, null::text, null::text;
end;
$$;

drop function if exists public.mod_match_counts(text, text, text, text);
drop table if exists public.mod_joins;

commit;
*/
