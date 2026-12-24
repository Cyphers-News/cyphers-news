-- =====================================================================
-- Movies, the shared half: the films, segments and comments members add,
-- who added them, reports about them, and one leaderboard for it all
--
-- Movies (/video-store) opens with over a hundred films that come with the
-- site's code. This adds the rest: a tape says who
-- submitted it, other people can comment on it, and adding to
-- the shop counts on the leaderboard that is there already.
--
-- A film is known everywhere by its English Wikipedia title with
-- underscores ("wiki", e.g. They_Live), whether it came with the site or
-- a member added it. A segment or a comment has to be about a film that is
-- on a shelf: one a member added (movie_tapes), or one of the site's own,
-- whose titles are listed in movie_stock. A film that joins
-- src/content/movies/stock.json later needs its title in movie_stock too,
-- or nobody can write about it (scripts/movies/stock.ts says which).
--
-- What this adds
--   * movie_tapes      the films members added. A tape's facts cannot be
--                      made up: members have no way to write to the table.
--                      The site's server looks the film up on Wikipedia
--                      itself and writes it with movie_tape_add, which only
--                      the service key can call. 10 a day a member. A film
--                      already on the shelf comes back as it is, under its
--                      IMDb number too, should Wikipedia rename its article.
--   * movie_segments   the parts of a film members point out as propaganda.
--                      12 on one film, 20 an hour and 30 a day a member.
--   * movie_comments   what people say about a film. As headline notes: 20
--                      an hour, 100 a day, five on one film a member.
--     Segments and comments work as headline notes do: everyone reads them,
--     visitors included, except where one member has blocked the other; a
--     member writes and deletes only their own; every word meets the chat
--     rules, and banned or suspended accounts cannot write.
--   * movie_words_check  the chat rules, read so that talk about films gets
--                      through. Chat and headline notes keep mod_check.
--   * movie_tape_remove  the member who added a tape may take it down while
--                      nobody else has written about that film, and what
--                      they wrote about it themselves goes with it. An
--                      administrator may take any film down, with everything
--                      written about it. Words about a film the site stocks
--                      as well stay: that film is still on the shelf.
--   * movie_names      the names and pictures on the tapes, up to 100 members
--                      at once, by member_profile's rule: a private profile
--                      is not named.
--   * points_of        one member's points and what they are made of.
--   * admin_movie_queue  what members reported about Movies, for the Admin
--                      page that comes with it.
--   * three lists only these functions read: movie_stock (the site's own
--     films), movie_removed (the films an administrator took down, which only
--     an administrator can put back) and movie_post_log (when somebody added
--     something in the last day, so that deleting it again does not make
--     room under the limits).
--
-- What this changes (the guard below stops if a live version is not the
-- one this was written from; the old versions are at the end of the file)
--   * content_reports takes three more kinds: movie_tape, movie_segment and
--     movie_comment. content_report and admin_content_decide
--     (20261217010000) learn them. Removing a reported segment or comment
--     deletes it; removing a film takes it down as an administrator does,
--     above. admin_content_queue keeps to the four kinds it had: an Admin
--     page from before Movies cannot show another, and one report about a
--     film would take that whole page away.
--   * report_ping_queue (20261217170000): the three kinds have an underscore,
--     which its check on fixed words would have turned into "other". It is
--     written as a dash, so the Discord line can say what was reported.
--   * leaderboard_top_page (20261201000000) ranks members by points, called
--     Thanks on the site: 1 for a published phrase, 100 for a film they
--     brought to Movies, 2 for a segment. Comments earn nothing, and nor does
--     a film that was in the shop already: a new release somebody keeps on
--     the shelves is a tape with earns = false. Each row keeps what
--     it had ("submissions" is still the number of phrases) and gains
--     points, tapes and segments; a member with films and no phrases is on
--     the board now, as "A member" if their profile is private. Until
--     somebody adds a film or a segment, points are the phrases, so every
--     number and every rank stays as it was. A page somebody is halfway
--     down when this runs carries on where it was.
--   * member_profile (20260820000000) gives the rank by the same points, so
--     a profile and the leaderboard agree. Its count is still of phrases.
--
-- Not changed: leaderboard_top (the first version, kept as a way back),
-- which is still by phrases.
--
-- When a member leaves, their segments and comments go with the account and
-- their tapes stay with no name on them: the foreign keys do both, so the
-- functions that delete an account need no change.
--
-- The site reads both the old and the new leaderboard, Movies shows the
-- site's own films until these tables are there, and reports about films wait
-- in a queue of their own: this can run before or after the code goes live.
-- No row that is there now is changed or deleted.
-- Safe to run more than once.
-- Undo: the end of this file.
-- =====================================================================

-- Everything here waits for whoever has a lock it needs, and new accounts
-- wait behind it. Five seconds at most: then it stops with nothing changed,
-- and can be run again.
set local lock_timeout = '5s';

-- what this leans on must be live, with these arguments
do $$
declare
  f text;
begin
  foreach f in array array[
    'public.account_check(uuid)',
    'public.account_active(uuid)',
    'public.is_admin(uuid)',
    'public.member_write_guard()',
    'public.member_content_visible(uuid,boolean)',
    'public.mod_norm_words(text)',
    'public.admin_require()',
    'public.admin_log(text,uuid,jsonb)'
  ] loop
    if to_regprocedure(f) is null then
      raise exception 'Movies needs % and it is not there. Nothing was changed.', f;
    end if;
  end loop;
  foreach f in array array[
    'public.profiles', 'public.public_profiles', 'public.member_cards', 'public.phrase_submissions',
    'public.mod_rules', 'public.mod_allow', 'public.moderation_events',
    'public.content_reports', 'public.report_pings'
  ] loop
    if to_regclass(f) is null then
      raise exception 'Movies needs % and it is not there. Nothing was changed.', f;
    end if;
  end loop;
end $$;

-- the six functions replaced below must be the versions this was written
-- from (the first md5 of each) or already the ones in this file (the second:
-- work it out again if you edit one, from what is between its $$ marks)
do $$
declare
  want constant jsonb := '{"content_report": ["ab02365150a0d85c8582b8bf2e76728b", "59d0d1456d742c21cf41a1d1a0dee45d"], "admin_content_queue": ["e70b45431ac988564e117e5c45cc728c", "745c1c26d12e9640c38d316514ebc489"], "admin_content_decide": ["d75d3c002dfd2ebbbb22cac87e203f22", "aa62a7d1fe4e44f539f7a945c4457330"], "report_ping_queue": ["fb49c7bc49bf4604eecaade20764f2d1", "d24427a1c138e963fc1f5513d4136e61"], "leaderboard_top_page": ["7cea08bae84711d0801aab4dfefd19d2", "6c76f2e3d13f963309277f66475a9517"], "member_profile": ["1fab781fda41f7bfa1e1266a6895507a", "dc9f112b0934ffc844ac2aaf0d01a4f4"]}';
  r record;
  seen integer := 0;
begin
  for r in
    select p.proname, md5(replace(replace(p.prosrc, 'YOUR-PROJECT-REF', ''), 'YOUR-SITE.example', '')) as h
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('content_report', 'admin_content_queue', 'admin_content_decide', 'report_ping_queue', 'leaderboard_top_page', 'member_profile')
  loop
    seen := seen + 1;
    if not ((want -> r.proname) ? r.h) then
      raise exception 'public.% is not the version this was written from (md5 %). Stop and compare before running.', r.proname, r.h;
    end if;
  end loop;
  if seen <> 6 then
    raise exception 'Expected exactly one of each of the six functions, found %', seen;
  end if;
end $$;


-- ---------------------------------------------------------------------
-- 1. The tables
--
-- The lists of shelves, scenes and kinds are those of
-- src/lib/movies/types.ts: a new one there needs adding here.
-- ---------------------------------------------------------------------

create table if not exists public.movie_tapes (
  -- worked out from the film, so a report about a film that was taken down
  -- and put back is still about the film on the shelf
  id         uuid primary key generated always as (md5('movie_tape:' || wiki)::uuid) stored,
  -- no spaces, control characters or anything a Wikipedia title cannot hold
  wiki       text not null unique check (char_length(wiki) between 1 and 200 and wiki !~ '[][<>{}|#[:space:][:cntrl:]]'),
  title      text not null check (char_length(title) between 1 and 200 and title ~ '[^[:space:]]'),
  year       integer check (year between 1870 and 2100),
  director   text check (char_length(director) between 1 and 200),
  minutes    integer check (minutes between 1 and 60000),
  imdb       text check (imdb ~ '^tt[0-9]{7,9}$'),
  poster     text check (char_length(poster) <= 600 and poster ~ '^https://upload\.wikimedia\.org/[^[:space:]<>"]+$'),
  blurb      text check (char_length(blurb) <= 400),
  shelf      text check (shelf in ('military', 'spies', 'cold-war', 'wartime', 'ads', 'cuts', 'scare', 'told-you')),
  added_by   uuid references public.profiles (id) on delete set null,   -- null once that member has left: the tape stays
  earns      boolean not null default true,   -- false when the shop had it already, among the new releases: no points
  created_at timestamptz not null default now()
);
comment on table public.movie_tapes is
  'Films members added to Movies (20261223120000). Written only by movie_tape_add, from facts the site looked up itself; everyone reads it.';
-- one film is one tape, whatever Wikipedia calls its article this year
create unique index if not exists movie_tapes_imdb_key on public.movie_tapes (imdb);
create index if not exists movie_tapes_member_idx on public.movie_tapes (added_by, created_at desc);
create index if not exists movie_tapes_newest_idx on public.movie_tapes (created_at desc);

create table if not exists public.movie_segments (
  id         uuid primary key default gen_random_uuid(),
  wiki       text not null check (char_length(wiki) between 1 and 200 and wiki !~ '[][<>{}|#[:space:][:cntrl:]]'),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  title      text not null check (char_length(title) between 2 and 90),
  scene      text not null check (scene in ('Opening', 'First half', 'Middle', 'Second half', 'Ending', 'All the way through', 'Behind the scenes')),
  at         text check (at ~ '^[0-9]{1,2}:[0-5][0-9](:[0-5][0-9])?$'),   -- the running time: 1:04:30 or 12:30
  kind       text not null check (kind in ('Military', 'Spy agency', 'Government', 'Advert', 'Us v them', 'Cut or changed', 'Scare', 'Shown openly')),
  what       text not null check (char_length(what) between 10 and 400),
  message    text not null check (char_length(message) between 2 and 120),   -- what it is selling: "Join the Navy"
  source_url text check (char_length(source_url) <= 500
                         and source_url ~ '^https://[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+(:[0-9]{1,5})?([/?#][^[:space:]<>"]*)?$'),
  created_at timestamptz not null default now()
);
comment on table public.movie_segments is
  'Parts of a film a member pointed out as propaganda (20261223120000). Everyone reads them; a member writes and deletes their own.';
create index if not exists movie_segments_film_idx on public.movie_segments (wiki, user_id);
create index if not exists movie_segments_member_idx on public.movie_segments (user_id, created_at desc);
create index if not exists movie_segments_newest_idx on public.movie_segments (created_at desc);

create table if not exists public.movie_comments (
  id         uuid primary key default gen_random_uuid(),
  wiki       text not null check (char_length(wiki) between 1 and 200 and wiki !~ '[][<>{}|#[:space:][:cntrl:]]'),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 500 and body ~ '[^[:space:]]'),
  created_at timestamptz not null default now()
);
comment on table public.movie_comments is
  'What members say about a film in Movies (20261223120000). Everyone reads them; a member writes and deletes their own.';
create index if not exists movie_comments_film_idx on public.movie_comments (wiki, created_at desc);
create index if not exists movie_comments_member_idx on public.movie_comments (user_id, created_at desc);
create index if not exists movie_comments_newest_idx on public.movie_comments (created_at desc);

-- The films the site came with: every "wiki" in src/content/movies/stock.json.
create table if not exists public.movie_stock (
  wiki text primary key
);
comment on table public.movie_stock is
  'The films Movies stocks itself, from src/content/movies/stock.json (20261223120000). A segment or a comment has to be about one of these or a film in movie_tapes.';
insert into public.movie_stock (wiki)
select unnest(array[
  '13_Rue_Madeleine', '1984_(1956_film)', '49th_Parallel_(film)', 'A_Face_in_the_Crowd_(film)',
  'A_Thief_in_the_Night_(film)', 'Abominable_(2019_film)', 'Act_of_Valor',
  'Animal_Farm_(1954_film)', 'Argo_(2012_film)', 'Armageddon_(1998_film)',
  'Back_to_the_Future_Part_II', 'Barbie_(film)', 'Battleship_(film)', 'Big_Jim_McLain',
  'Black_Hawk_Down_(film)', 'Bohemian_Rhapsody_(film)', 'Brazil_(1985_film)',
  'Captain_Marvel_(film)', 'Casablanca_(film)', 'Casino_Royale_(2006_film)', 'Cast_Away',
  'Charlie_Wilson''s_War_(film)', 'Cloud_Atlas_(film)', 'Confessions_of_a_Nazi_Spy',
  'Days_of_Thunder', 'Demolition_Man_(film)', 'Der_Fuehrer''s_Face', 'Doctor_Strange_(2016_film)',
  'Dr._Strangelove', 'Duck_and_Cover_(film)', 'E.T._the_Extra-Terrestrial',
  'Enemy_of_the_State_(film)', 'Fahrenheit_451_(1966_film)', 'Fight_Club', 'Firefox_(film)',
  'First_Strike_(1979_film)', 'Foreign_Correspondent_(film)', 'Godzilla,_King_of_the_Monsters!',
  'GoldenEye', 'Hellboy_(2019_film)', 'Henry_V_(1944_film)', 'I,_Robot_(film)', 'Idiocracy',
  'In_Which_We_Serve', 'Independence_Day_(1996_film)', 'Invasion,_U.S.A._(1952_film)',
  'Invasion_of_the_Body_Snatchers', 'Iron_Man_(2008_film)', 'Iron_Man_3',
  'Josie_and_the_Pussycats_(film)', 'Last_Clear_Chance', 'Licence_to_Kill', 'Looper_(film)',
  'Mac_and_Me', 'Man_of_Steel_(film)', 'Meet_the_Parents', 'Men_in_Black_3',
  'Minions:_The_Rise_of_Gru', 'Minority_Report', 'Mission:_Impossible_III', 'Mission_to_Moscow',
  'Mrs._Miniver', 'My_Son_John', 'Network_(1976_film)', 'Nineteen_Eighty-Four_(1984_film)',
  'Ninotchka', 'On_the_Beach_(1959_film)', 'Panic_in_Year_Zero!', 'Patriot_Games_(film)',
  'Pearl_Harbor_(film)', 'Pickup_on_South_Street', 'Pixels_(2015_film)', 'Rambo_III', 'Red_Dawn',
  'Red_Dawn_(2012_film)', 'Red_Nightmare', 'Reefer_Madness', 'RoboCop', 'Rocky_IV',
  'Salt_(2010_film)', 'Saludos_Amigos', 'Scarface_(1932_film)', 'Sergeant_York_(film)', 'Space_Jam',
  'Special_Bulletin', 'Starship_Troopers_(film)', 'Superman_II', 'That_Hamilton_Woman',
  'The_Atomic_Cafe', 'The_Day_Called_''X''', 'The_FBI_Story', 'The_Great_Dictator',
  'The_Green_Berets_(film)', 'The_House_in_the_Middle', 'The_House_on_92nd_Street',
  'The_Hunt_for_Red_October_(film)', 'The_Internship', 'The_Interview', 'The_Iron_Curtain_(film)',
  'The_Lego_Movie', 'The_Life_and_Death_of_Colonel_Blimp', 'The_Longest_Day_(film)',
  'The_Manchurian_Candidate_(1962_film)', 'The_Matrix', 'The_Parallax_View',
  'The_Quiet_American_(1958_film)', 'The_Recruit_(film)', 'The_Running_Man_(1987_film)',
  'The_Sea_Hawk_(1940_film)', 'The_Sum_of_All_Fears_(film)', 'The_Three_Caballeros',
  'The_Trip_(1967_film)', 'The_Truman_Show', 'The_War_Game', 'The_Whip_Hand',
  'The_Wizard_(1989_film)', 'The_Woman_on_Pier_13', 'They_Live', 'This_Is_Not_a_Test_(1962_film)',
  'Threads_(1984_film)', 'Thunderball_(film)', 'Top_Gun', 'Top_Gun:_Maverick',
  'Transformers_(film)', 'V_for_Vendetta_(film)', 'Victory_Through_Air_Power_(film)', 'Wag_the_Dog',
  'Walk_East_on_Beacon', 'WarGames', 'Wayne''s_World_(film)', 'When_the_Wind_Blows_(1986_film)',
  'Windtalkers', 'Wings_(1927_film)', 'World_War_Z_(film)', 'You''ve_Got_Mail', 'Zero_Dark_Thirty'
])
on conflict (wiki) do nothing;

create table if not exists public.movie_removed (
  wiki       text primary key,
  imdb       text,   -- it stays off when Wikipedia renames its article, too
  removed_by uuid references public.profiles (id) on delete set null,
  removed_at timestamptz not null default now()
);
comment on table public.movie_removed is
  'Films an administrator took off the Movies shelves (20261223120000). movie_tape_add keeps them off until an administrator adds one again.';

create table if not exists public.movie_post_log (
  user_id uuid not null references public.profiles (id) on delete cascade,
  what    text not null check (what in ('films', 'segments', 'comments')),
  at      timestamptz not null default now()
);
comment on table public.movie_post_log is
  'When a member added a film, a segment or a comment (20261223120000). The limits count these, because the thing itself can be deleted. Lines over a day old go the next time that member adds something.';
create index if not exists movie_post_log_idx on public.movie_post_log (user_id, what, at);


-- ---------------------------------------------------------------------
-- 2. Who may read and write them
-- ---------------------------------------------------------------------

alter table public.movie_tapes enable row level security;
alter table public.movie_segments enable row level security;
alter table public.movie_comments enable row level security;
alter table public.movie_stock enable row level security;
alter table public.movie_removed enable row level security;
alter table public.movie_post_log enable row level security;

-- the project's default privileges hand every new table to anon and
-- authenticated in full: take that back first, then grant only what the
-- policies allow. The last three tables have no policy and no grant.
revoke all on public.movie_tapes, public.movie_segments, public.movie_comments,
              public.movie_stock, public.movie_removed, public.movie_post_log from public, anon, authenticated;
grant select on public.movie_tapes, public.movie_segments, public.movie_comments to anon, authenticated;
grant delete on public.movie_segments, public.movie_comments to authenticated;
-- by column, without id and created_at: a report is about an id, so nobody
-- may choose one and put other words under it
grant insert (user_id, wiki, title, scene, at, kind, what, message, source_url) on public.movie_segments to authenticated;
grant insert (user_id, wiki, body) on public.movie_comments to authenticated;

-- a tape is the film's own facts, so everyone sees every tape; there is no
-- policy to write one, because movie_tape_add is the only way in
drop policy if exists movie_tapes_read on public.movie_tapes;
create policy movie_tapes_read on public.movie_tapes for select to anon, authenticated using (true);

drop policy if exists movie_segments_read on public.movie_segments;
create policy movie_segments_read on public.movie_segments for select to anon, authenticated using (public.member_content_visible(user_id, false));
drop policy if exists movie_segments_insert_own on public.movie_segments;
create policy movie_segments_insert_own on public.movie_segments for insert to authenticated with check (user_id = auth.uid());
drop policy if exists movie_segments_delete_own on public.movie_segments;
create policy movie_segments_delete_own on public.movie_segments for delete to authenticated using (user_id = auth.uid());

drop policy if exists movie_comments_read on public.movie_comments;
create policy movie_comments_read on public.movie_comments for select to anon, authenticated using (public.member_content_visible(user_id, false));
drop policy if exists movie_comments_insert_own on public.movie_comments;
create policy movie_comments_insert_own on public.movie_comments for insert to authenticated with check (user_id = auth.uid());
drop policy if exists movie_comments_delete_own on public.movie_comments;
create policy movie_comments_delete_own on public.movie_comments for delete to authenticated using (user_id = auth.uid());


-- ---------------------------------------------------------------------
-- 3. The chat rules and the pace, on the way in
--
-- As headline_notes_guard does it, but for the way the rules are read
-- (movie_words_check), and with three things added: only the member
-- themselves gets as far as the checks, the film has to be on a shelf, and
-- the pace counts what was added and not what is still there.
-- ---------------------------------------------------------------------

-- What somebody typed, less what nobody can see: characters without a width
-- or that turn the writing round go, and blank ones become spaces. Null when
-- nothing is left to look at (the joiners inside an emoji are no use alone).
create or replace function public.movie_text(t text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when x ~ '[^\s\u200C\u200D\uFE00-\uFE0F\U000E0000-\U000E01EF]' then x end
    from (select btrim(regexp_replace(regexp_replace(t,
            '[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180E\u200B\u200E\u200F\u202A-\u202E\u2060-\u206F\uFEFF\uFFF9-\uFFFB]', '', 'g'),
            '[\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u2800\u3000\u3164\uFFA0]', ' ', 'g'), E' \t\r\n') as x) y;
$$;
revoke all on function public.movie_text(text) from public, anon, authenticated;

-- The chat rules (mod_rules and mod_allow) as mod_check has them, but read
-- the way talk about films needs. mod_check runs every word into the next to
-- catch a swear word that was spaced out. To it "Just watched this", "the man
-- who read it" and "set in Pakistan" hold one, and "I laughed at it. Great
-- film." is an email address. Here a rule counts when its word is really
-- there: inside one word, or spelled out over whole ones ("w o r d", "ring
-- me"). cats: only the rules of those categories.
create or replace function public.movie_words_check(body text, cats text[] default null)
returns table (ok boolean, category text, note text)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  -- words that hold a rude one by accident, beside those in mod_allow
  innocent constant text := '^(pakistan(i|is)?|skyscrapers?|cocoon(s|ed)?|tycoons?|rac?coons?|(wrist|night)watch(es|man|men)?'
                         || '|(salt|melt|at)water|sheila|thorny|prickly|gobbledygook|snigger(s|ed|ing)?|(kino|yama)shita)$';
  t      text := coalesce(body, '');
  w      text;   -- its words, spelled as mod_check spells them
  run    text;   -- the same with nothing between them
  odd    text;   -- the same without the innocent ones
  shapes text;   -- the text for the rules on addresses and numbers
  r      record;
begin
  -- "it's hit", "who're" and "who re-cut it" hold no swear word, and the end
  -- of "Ring me!" is not the letter i. Dick Cheney, Philip K. Dick and Van
  -- Dyke are names.
  t := regexp_replace(t, '[''’](s|re)\M|!+(?![[:alnum:]])', ' ', 'gi');
  t := regexp_replace(t, '\mre-', 're', 'gi');
  t := regexp_replace(t, '\mDick(?= [[:upper:]])|(?<=\m[[:upper:]]\. )Dick\M|\mVan Dyke\M', ' ', 'g');
  w := public.mod_norm_words(t);
  run := replace(w, ' ', '');
  select coalesce(string_agg(x, ' '), '') into odd
    from unnest(string_to_array(w, ' ')) x
   where x !~ innocent and x not in (select a.word from public.mod_allow a);
  -- a full stop with a space after it ends a sentence: it is the dot of an
  -- address only when what follows could end one, or a name@place is there
  shapes := case when body ~ '[[:alnum:]]@[[:alnum:]]' then body
                 else regexp_replace(coalesce(body, ''), '(\.\s+|\.{2,})(?![\s.]*(com|net|org|co|uk|io|gg|edu|gov)\M)', '; ', 'gi') end;

  for r in
    select mr.* from public.mod_rules mr
     where mr.enabled and (cats is null or mr.category = any (cats))
     -- in mod_check's order, so the reason given is the same one
     order by case mr.category when 'personal' then 0 when 'link' then 1
                               when 'contact' then 2 when 'age' then 3 else 4 end, mr.id
  loop
    if (case r.kind
          when 'word' then w ~ ('(^| )' || r.pattern || '( |$)')
          when 'tight' then run like '%' || r.pattern || '%'
                        and (odd like '%' || r.pattern || '%'
                             or w ~ ('(^| )' || array_to_string(string_to_array(r.pattern, null), ' ?') || '(s|es|y|ty|er|ers|ed|ing)?( |$)'))
          else shapes ~* r.pattern
        end) then
      return query select false, r.category, r.note;
      return;
    end if;
  end loop;
  return query select true, null::text, null::text;
end;
$$;
revoke all on function public.movie_words_check(text, text[]) from public, anon, authenticated;

-- One more film, segment or comment by this member, or the reason to wait.
-- One at a time for each member, so several sent at once cannot slip past.
create or replace function public.movie_pace(member uuid, thing text, an_hour integer, a_day integer)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  n integer;
begin
  perform pg_advisory_xact_lock(hashtext('movie_' || thing), hashtext(member::text));
  delete from public.movie_post_log l where l.user_id = member and l.at < now() - interval '1 day';
  -- the day first, or whoever has used it up would be told to try again shortly
  select count(*) into n from public.movie_post_log l where l.user_id = member and l.what = thing;
  if n >= a_day then raise exception 'That is a lot of % for one day. Try again tomorrow', thing; end if;
  select count(*) into n from public.movie_post_log l
   where l.user_id = member and l.what = thing and l.at > now() - interval '1 hour';
  if n >= an_hour then raise exception 'That is a lot of % in an hour. Try again shortly', thing; end if;
  insert into public.movie_post_log (user_id, what) values (member, thing);
end;
$$;
revoke all on function public.movie_pace(uuid, text, integer, integer) from public, anon, authenticated;

create or replace function public.movie_segments_guard()
returns trigger
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  -- chat apps (the ones the chat rules keep out), shortened links, which hide
  -- where they go, and adult sites, by any name the site answers to
  shut constant text := '(^|\.)(whatsapp\.(com|net)|wa\.me|telegram\.(org|me|dog)|t\.me|signal\.(org|me|group)|discord\.(com|gg)|discordapp\.com|dsc\.gg'
                     || '|snapchat\.com|instagram\.com|instagr\.am|ig\.me|facebook\.com|messenger\.com|fb\.(com|me)|m\.me|tiktok\.com|kik\.(com|me)|wickr\.com'
                     || '|bit\.ly|tinyurl\.com|t\.co|goo\.gl|is\.gd|ow\.ly|buff\.ly|cutt\.ly|rb\.gy|rebrand\.ly|shorturl\.at|tiny\.cc|t\.ly|linktr\.ee'
                     || '|onlyfans\.com|xvideos\.com|xnxx\.com|xhamster\.com|redtube\.com)$|porn';
  chk record;
  t   text;
  n   integer;
begin
  -- members only: the SQL editor and service jobs may backfill
  if coalesce(auth.role(), '') <> 'authenticated' then return new; end if;
  if new.user_id is distinct from auth.uid() then raise exception 'You can only write as yourself'; end if;
  -- far too long to be one: say so before the chat rules read every word of it
  if greatest(char_length(new.title), char_length(new.what), char_length(new.message), char_length(new.source_url)) > 2000 then
    raise exception 'Not added: that is far too long';
  end if;

  -- on a shelf, and it stays there until this is in: movie_tape_remove waits
  if not exists (select 1 from public.movie_stock s where s.wiki = new.wiki) then
    perform 1 from public.movie_tapes m where m.wiki = new.wiki for key share;
    if not found then raise exception 'That film is not on the shelves yet. Put it there first'; end if;
  end if;

  -- the title and what it sells are one line each
  new.title   := btrim(regexp_replace(public.movie_text(new.title), '\s+', ' ', 'g'));
  new.message := btrim(regexp_replace(public.movie_text(new.message), '\s+', ' ', 'g'));
  new.what    := public.movie_text(new.what);
  if new.title is null or new.what is null or new.message is null then raise exception 'Not added: write something in every box'; end if;

  if (select count(*) from public.moderation_events e
       where e.user_id = new.user_id and e.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Slow down: too many of your posts were stopped in the last hour';
  end if;

  foreach t in array array[new.title, new.what, new.message] loop
    select * into chk from public.movie_words_check(t);
    if not chk.ok then raise exception 'Not added: %', coalesce(chk.note, 'it broke a chat rule'); end if;
  end loop;

  -- A source is an address, not words: the name of an article can hold a rude
  -- one (Pakistan Air Force, Dick Tracy). Only the site it is on is looked at.
  if lower(substring(new.source_url from '^https://([^/?#:]+)')) ~ shut then
    raise exception 'Not added: a source cannot be a chat or social app, a shortened link or an adult site';
  end if;

  perform public.movie_pace(new.user_id, 'segments', 20, 30);

  select count(*) into n from public.movie_segments s
   where s.user_id = new.user_id and s.wiki = new.wiki;
  if n >= 12 then raise exception 'You have twelve segments on this film already. Take one down to add another'; end if;
  -- the same words again, by anybody, are points for nothing
  if exists (select 1 from public.movie_segments s
              where s.wiki = new.wiki
                and lower(regexp_replace(s.what, '\s+', ' ', 'g')) = lower(regexp_replace(new.what, '\s+', ' ', 'g'))) then
    raise exception 'Not added: that segment is on this film already';
  end if;

  return new;
end;
$$;
revoke all on function public.movie_segments_guard() from public, anon, authenticated;

create or replace function public.movie_comments_guard()
returns trigger
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  chk record;
  n   integer;
begin
  -- members only: the SQL editor and service jobs may backfill
  if coalesce(auth.role(), '') <> 'authenticated' then return new; end if;
  if new.user_id is distinct from auth.uid() then raise exception 'You can only write as yourself'; end if;
  -- far too long to be one: say so before the chat rules read every word of it
  if char_length(new.body) > 2000 then raise exception 'Not posted: keep it under 500 characters'; end if;

  -- on a shelf, and it stays there until this is in: movie_tape_remove waits
  if not exists (select 1 from public.movie_stock s where s.wiki = new.wiki) then
    perform 1 from public.movie_tapes m where m.wiki = new.wiki for key share;
    if not found then raise exception 'That film is not on the shelves yet. Put it there first'; end if;
  end if;

  new.body := public.movie_text(new.body);
  if new.body is null then raise exception 'Not posted: write something first'; end if;

  if (select count(*) from public.moderation_events e
       where e.user_id = new.user_id and e.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Slow down: too many of your posts were stopped in the last hour';
  end if;

  select * into chk from public.movie_words_check(new.body);
  if not chk.ok then raise exception 'Not posted: %', coalesce(chk.note, 'it broke a chat rule'); end if;

  perform public.movie_pace(new.user_id, 'comments', 20, 100);

  select count(*) into n from public.movie_comments c
   where c.user_id = new.user_id and c.wiki = new.wiki;
  if n >= 5 then raise exception 'You have five comments on this film already. Take one down to add another'; end if;

  return new;
end;
$$;
revoke all on function public.movie_comments_guard() from public, anon, authenticated;

-- Triggers run in the order of their names, and these two must come before
-- member_write_guard, as headline_notes_guard does: hence "guard_".
drop trigger if exists guard_movie_segments on public.movie_segments;
create trigger guard_movie_segments before insert on public.movie_segments
  for each row execute function public.movie_segments_guard();
drop trigger if exists guard_movie_comments on public.movie_comments;
create trigger guard_movie_comments before insert on public.movie_comments
  for each row execute function public.movie_comments_guard();

-- the server's own time on every row, and no writing while banned or suspended
drop trigger if exists member_write_guard on public.movie_segments;
create trigger member_write_guard before insert or update on public.movie_segments
  for each row execute function public.member_write_guard();
drop trigger if exists member_write_guard on public.movie_comments;
create trigger member_write_guard before insert or update on public.movie_comments
  for each row execute function public.member_write_guard();


-- ---------------------------------------------------------------------
-- 4. Putting a tape on the shelf, taking it down, and the names on it
-- ---------------------------------------------------------------------

-- The site's server calls this with the service key, for the member it has
-- checked and with the facts it looked up (src/app/api/movies/tapes). It
-- answers the tape, with is_new false when the film was there already. The
-- server also says, in earns, whether it was new to the shop: a film that
-- stood among its new releases earns nothing.
--
-- The words are what Wikipedia said that minute: nobody here chose them, but
-- somebody there may just have spoiled the article. A blurb that breaks the
-- chat rules is left off (the film's own name in it does not count), and so
-- is a director with an address or a slur for a name. A title is read for
-- slurs alone, or Dick Tracy and 21 Jump Street could never be added. A
-- wrong fact that breaks no rule can be put right in the table editor.
create or replace function public.movie_tape_add(member uuid, facts jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  film  text := facts ->> 'wiki';
  named text := facts ->> 'title';
  maker text := facts ->> 'director';
  about text := facts ->> 'blurb';
  t     public.movie_tapes;
begin
  if film is null then raise exception 'A film is known by its Wikipedia title, and there is none'; end if;
  if not exists (select 1 from public.profiles p where p.id = member) then raise exception 'That account is not there any more'; end if;
  perform public.account_check(member);

  select * into t from public.movie_tapes m where m.wiki = film or m.imdb = facts ->> 'imdb' order by m.wiki = film desc limit 1;
  if found then return to_jsonb(t) || jsonb_build_object('is_new', false); end if;

  if exists (select 1 from public.movie_removed r where r.wiki = film or r.imdb = facts ->> 'imdb') and not public.is_admin(member) then
    raise exception 'An administrator took that film off the shelves';
  end if;
  if not (select c.ok from public.movie_words_check(named, array['hate']) c) then
    raise exception 'That title cannot go on the shelves';
  end if;
  if not (select c.ok from public.movie_words_check(maker, array['personal', 'link', 'hate']) c) then maker := null; end if;
  if not (select c.ok from public.movie_words_check(replace(about, named, '')) c) then about := null; end if;

  perform public.movie_pace(member, 'films', 10, 10);

  insert into public.movie_tapes (wiki, title, year, director, minutes, imdb, poster, blurb, shelf, added_by, earns)
  values (film, named, (facts ->> 'year')::integer, maker, (facts ->> 'minutes')::integer,
          facts ->> 'imdb', facts ->> 'poster', about, facts ->> 'shelf', member, coalesce((facts ->> 'earns')::boolean, true))
  on conflict do nothing   -- on the film, its id or its IMDb number
  returning * into t;
  if found then
    delete from public.movie_removed r where r.wiki = film or r.imdb = facts ->> 'imdb';   -- put back by an administrator
    return to_jsonb(t) || jsonb_build_object('is_new', true);
  end if;

  -- somebody else put the same film up in the same moment: theirs stands
  select * into t from public.movie_tapes m where m.wiki = film or m.imdb = facts ->> 'imdb' order by m.wiki = film desc limit 1;
  if not found then raise exception 'That film was just taken down. Try again'; end if;
  return to_jsonb(t) || jsonb_build_object('is_new', false);
end;
$$;
revoke all on function public.movie_tape_add(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.movie_tape_add(uuid, jsonb) to service_role;

-- An administrator takes a film down, here or on a report (section 5): it
-- stays off, and what was written about it goes with it, unless the site
-- stocks the film as well. The tape goes first, so that nobody can write
-- about it while the rest is deleted.
create or replace function public.movie_film_drop(film text, admin uuid)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  number text;
begin
  delete from public.movie_tapes m where m.wiki = film returning m.imdb into number;
  insert into public.movie_removed (wiki, imdb, removed_by) values (film, number, admin)
  on conflict (wiki) do update set imdb = coalesce(excluded.imdb, movie_removed.imdb), removed_by = excluded.removed_by, removed_at = now();
  if not exists (select 1 from public.movie_stock s where s.wiki = film) then
    delete from public.movie_segments g where g.wiki = film;
    delete from public.movie_comments c where c.wiki = film;
  end if;
end;
$$;
revoke all on function public.movie_film_drop(text, uuid) from public, anon, authenticated;

create or replace function public.movie_tape_remove(tape uuid)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  me     uuid := (select auth.uid());
  t      public.movie_tapes;
  others boolean;
begin
  if me is null then raise exception 'Log in to take a film down'; end if;
  select * into t from public.movie_tapes m where m.id = tape for update;
  if not found then raise exception 'That film is no longer on the shelf'; end if;
  others := exists (select 1 from public.movie_segments s where s.wiki = t.wiki and s.user_id <> me)
         or exists (select 1 from public.movie_comments c where c.wiki = t.wiki and c.user_id <> me);

  if (others or t.added_by is distinct from me) and public.is_admin(me) then
    perform public.movie_film_drop(t.wiki, me);
    perform public.admin_log('content:movie_tape:removed', t.added_by, jsonb_build_object('target', t.id, 'film', t.wiki));
    return;
  end if;

  if t.added_by is distinct from me then raise exception 'Only the member who added a film can take it down'; end if;
  if others then raise exception 'Somebody else has written about this film, so it stays on the shelf'; end if;
  delete from public.movie_tapes m where m.id = t.id;
  -- what they wrote about it has no shelf to be on now
  if not exists (select 1 from public.movie_stock s where s.wiki = t.wiki) then
    delete from public.movie_segments s where s.wiki = t.wiki and s.user_id = me;
    delete from public.movie_comments c where c.wiki = t.wiki and c.user_id = me;
  end if;
end;
$$;
revoke all on function public.movie_tape_remove(uuid) from public, anon, authenticated;
grant execute on function public.movie_tape_remove(uuid) to authenticated;

-- Who added this, who said that: for up to 100 members at once, by the rule
-- member_profile has for one. A private profile is left out (the page says
-- "A member"), but for its owner.
create or replace function public.movie_names(ids uuid[])
returns table (id uuid, name text, avatar text)
language sql
stable
security definer
set search_path = public
as $$
  select m.id, m.display_name, m.avatar
    from public.member_cards m
   where m.id in (select x from unnest(ids) x limit 100)
     and (m.public_profile or m.id = auth.uid());
$$;
revoke all on function public.movie_names(uuid[]) from public, anon, authenticated;
grant execute on function public.movie_names(uuid[]) to authenticated;


-- ---------------------------------------------------------------------
-- 5. Reports about a tape, a segment or a comment
--
-- Two functions of 20261217010000_content_reports.sql, unchanged but for the
-- new kinds, and the third kept to the old ones. One line differs for a tape:
-- it can be reported when the member who added it has left, since the tape
-- stays.
-- ---------------------------------------------------------------------

alter table public.content_reports drop constraint if exists content_reports_kind_check;
alter table public.content_reports add constraint content_reports_kind_check
  check (kind in ('post', 'note', 'phrase', 'profile', 'movie_tape', 'movie_segment', 'movie_comment'));

create or replace function public.content_report(
  report_kind text, target uuid, why text default 'other', more text default null)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  me      uuid := (select auth.uid());
  author  uuid;
  words   text;
  aname   text;
begin
  if me is null then raise exception 'Log in to report'; end if;
  if not public.account_active(me) then raise exception 'This account cannot send reports'; end if;
  if why not in ('spam', 'harassment', 'hateful', 'sexual', 'minor', 'graphic', 'impersonation', 'misinformation', 'other') then
    raise exception 'Unknown reason';
  end if;
  if more is not null and char_length(more) > 500 then raise exception 'Keep the note under 500 characters'; end if;

  if report_kind = 'post' then
    select p.user_id, p.body || coalesce(E'\n[photo] ' || p.photo_url, '')
      into author, words
      from public.posts p where p.id = target and public.member_content_visible(p.user_id, true);
  elsif report_kind = 'note' then
    select n.user_id,
           n.body
             || coalesce(E'\n[phrase] ' || n.phrase || coalesce(' (' || n.cipher || ' ' || n.value::text || ')', ''), '')
             || E'\n[on] ' || n.headline
      into author, words
      from public.headline_notes n where n.id = target and public.member_content_visible(n.user_id, false);
  elsif report_kind = 'phrase' then
    select s.user_id, s.phrase || coalesce(' (' || s.cipher || ' ' || s.value::text || ')', '')
      into author, words
      from public.phrase_submissions s where s.id = target;
  elsif report_kind = 'profile' then
    select p.id, coalesce(p.username, p.discord_username, 'Member') || E'\n[links] ' || coalesce(p.links::text, '[]')
      into author, words
      from public.profiles p where p.id = target and public.member_content_visible(p.id, false);
  elsif report_kind = 'movie_tape' then
    select t.added_by,
           t.title || coalesce(' (' || t.year::text || ')', '') || coalesce(E'\n' || t.blurb, '') || E'\n[film] ' || t.wiki
      into author, words
      from public.movie_tapes t where t.id = target;
  elsif report_kind = 'movie_segment' then
    select g.user_id,
           g.title || E'\n' || g.what
             || E'\n[sells] ' || g.message
             || coalesce(E'\n[source] ' || g.source_url, '')
             || E'\n[film] ' || g.wiki
      into author, words
      from public.movie_segments g where g.id = target and public.member_content_visible(g.user_id, false);
  elsif report_kind = 'movie_comment' then
    select c.user_id, c.body || E'\n[film] ' || c.wiki
      into author, words
      from public.movie_comments c where c.id = target and public.member_content_visible(c.user_id, false);
  else
    raise exception 'Unknown kind';
  end if;

  -- a tape outlives the account that added it, so it may have no author and still be there
  if author is null and (report_kind <> 'movie_tape' or words is null) then raise exception 'That is no longer there'; end if;
  if author = me then raise exception 'That is your own'; end if;

  if exists (select 1 from public.content_reports r
              where r.kind = report_kind and r.target_id = target and r.reporter_id = me and r.status = 'pending') then
    return 'duplicate';
  end if;
  if (select count(*) from public.content_reports r
       where r.reporter_id = me and r.created_at > now() - interval '1 hour') >= 10 then
    return 'limit';
  end if;

  select coalesce(p.username, p.discord_username, 'Member') into aname from public.profiles p where p.id = author;

  -- a double click races the check above: the second insert is a duplicate, not an error
  insert into public.content_reports (kind, target_id, author_id, author_name, snapshot, reporter_id, reason, detail)
  values (report_kind, target, author, aname, left(words, 4000), me, why, nullif(btrim(coalesce(more, '')), ''))
  on conflict (kind, target_id, reporter_id) where status = 'pending' do nothing;
  if not found then return 'duplicate'; end if;
  return 'ok';
end;
$$;
revoke all on function public.content_report(text, uuid, text, text) from public, anon, authenticated;
grant execute on function public.content_report(text, uuid, text, text) to authenticated;

-- The queue the live Admin page reads keeps to the kinds that page knows. It
-- cannot draw another, and nothing on it could decide one: a single report
-- about a film would leave administrators without the page.
create or replace function public.admin_content_queue(lim integer default 100)
returns table (
  kind text, target_id uuid, author_id uuid, author_name text, author_status text,
  snapshot text, still_there boolean, reasons text[], details text[],
  report_count integer, first_report timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.admin_require();
  return query
  with g as (
    select r.kind as k, r.target_id as t,
           (array_agg(r.author_id order by r.created_at desc))[1] as aid,
           (array_agg(r.author_name order by r.created_at desc))[1] as aname,
           (array_agg(r.snapshot order by r.created_at desc))[1] as snap,
           array_agg(distinct r.reason) as rs,
           array_remove(array_agg(r.detail order by r.created_at), null) as ds,
           count(*)::integer as n,
           min(r.created_at) as first_at,
           bool_or(r.reason = 'minor') as child
      from public.content_reports r
     where r.status = 'pending' and r.kind in ('post', 'note', 'phrase', 'profile')
     group by r.kind, r.target_id
  )
  select g.k, g.t, g.aid, g.aname, p.status, g.snap,
         case g.k
           when 'post'   then exists (select 1 from public.posts x where x.id = g.t)
           when 'note'   then exists (select 1 from public.headline_notes x where x.id = g.t)
           when 'phrase' then exists (select 1 from public.phrase_submissions x where x.id = g.t)
           else exists (select 1 from public.profiles x where x.id = g.t)
         end,
         g.rs, g.ds, g.n, g.first_at
    from g
    left join public.profiles p on p.id = g.aid
   order by g.child desc, g.first_at
   limit least(greatest(coalesce(lim, 100), 1), 200);
end;
$$;
revoke all on function public.admin_content_queue(integer) from public, anon, authenticated;
grant execute on function public.admin_content_queue(integer) to authenticated;

-- The same for what is reported about Movies, for the Admin page that comes
-- with it: that page asks both and shows one list.
create or replace function public.admin_movie_queue(lim integer default 100)
returns table (
  kind text, target_id uuid, author_id uuid, author_name text, author_status text,
  snapshot text, still_there boolean, reasons text[], details text[],
  report_count integer, first_report timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.admin_require();
  return query
  with g as (
    select r.kind as k, r.target_id as t,
           (array_agg(r.author_id order by r.created_at desc))[1] as aid,
           (array_agg(r.author_name order by r.created_at desc))[1] as aname,
           (array_agg(r.snapshot order by r.created_at desc))[1] as snap,
           array_agg(distinct r.reason) as rs,
           array_remove(array_agg(r.detail order by r.created_at), null) as ds,
           count(*)::integer as n,
           min(r.created_at) as first_at,
           bool_or(r.reason = 'minor') as child
      from public.content_reports r
     where r.status = 'pending' and r.kind in ('movie_tape', 'movie_segment', 'movie_comment')
     group by r.kind, r.target_id
  )
  select g.k, g.t, g.aid, g.aname, p.status, g.snap,
         case g.k
           when 'movie_tape'    then exists (select 1 from public.movie_tapes x where x.id = g.t)
           when 'movie_segment' then exists (select 1 from public.movie_segments x where x.id = g.t)
           else exists (select 1 from public.movie_comments x where x.id = g.t)
         end,
         g.rs, g.ds, g.n, g.first_at
    from g
    left join public.profiles p on p.id = g.aid
   order by g.child desc, g.first_at
   limit least(greatest(coalesce(lim, 100), 1), 200);
end;
$$;
revoke all on function public.admin_movie_queue(integer) from public, anon, authenticated;
grant execute on function public.admin_movie_queue(integer) to authenticated;

create or replace function public.admin_content_decide(report_kind text, target uuid, decision text)
returns table (photo_path text, author_id uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  me      uuid := public.admin_require();
  author  uuid;
  reasons text[];
  photo   text;
  film    text;
  n       integer;
  base    constant text := 'https://YOUR-PROJECT-REF.supabase.co/storage/v1/object/public/avatars/';
begin
  if decision not in ('removed', 'dismissed') then raise exception 'Unknown decision'; end if;
  if report_kind not in ('post', 'note', 'phrase', 'profile', 'movie_tape', 'movie_segment', 'movie_comment') then
    raise exception 'Unknown kind';
  end if;

  select array_agg(distinct r.reason), (array_agg(r.author_id order by r.created_at desc))[1]
    into reasons, author
    from public.content_reports r
   where r.kind = report_kind and r.target_id = target and r.status = 'pending';
  if reasons is null then raise exception 'Already decided'; end if;

  update public.content_reports r
     set status = decision, decided_at = now(), decided_by = me
   where r.kind = report_kind and r.target_id = target and r.status = 'pending';
  -- another admin decided it in the meantime: their decision stands
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Already decided'; end if;

  if decision = 'removed' then
    if report_kind = 'post' then
      delete from public.posts p where p.id = target returning p.photo_url into photo;
    elsif report_kind = 'note' then
      delete from public.headline_notes n where n.id = target;
    elsif report_kind = 'phrase' then
      delete from public.phrase_submissions s where s.id = target;
    elsif report_kind = 'movie_tape' then
      select t.wiki into film from public.movie_tapes t where t.id = target for update;
      if film is not null then perform public.movie_film_drop(film, me); end if;
    elsif report_kind = 'movie_segment' then
      delete from public.movie_segments g where g.id = target;
    elsif report_kind = 'movie_comment' then
      delete from public.movie_comments c where c.id = target;
    else
      update public.profiles p set links = '[]'::jsonb where p.id = target;
    end if;
  end if;

  perform public.admin_log('content:' || report_kind || ':' || decision, author,
    jsonb_build_object('target', target, 'reasons', reasons));

  -- only a file in the author's own folder of the public bucket is handed back
  if photo is not null and author is not null and left(photo, char_length(base)) = base
     and substr(photo, char_length(base) + 1) like author::text || '/%' then
    return query select substr(photo, char_length(base) + 1), author;
  else
    return query select null::text, author;
  end if;
end;
$$;
revoke all on function public.admin_content_decide(text, uuid, text) from public, anon, authenticated;
grant execute on function public.admin_content_decide(text, uuid, text) to authenticated;

create or replace function public.report_ping_queue()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  j jsonb := to_jsonb(new);
  k text;
  r text;
begin
  begin
    if tg_table_name = 'picture_reviews' then
      k := case when j->>'source' = 'held' then 'held:' else 'picture:' end || coalesce(j->>'kind', '');
      r := case when j->>'source' = 'held' then 'held' else j->>'reason' end;
    elsif tg_table_name = 'story_reports' then
      k := 'story';
      r := j->>'reason';
    elsif tg_table_name = 'content_reports' then
      -- 'movie_tape' as 'movie-tape': the check below knows a dash, not an underscore
      k := 'content:' || replace(coalesce(j->>'kind', ''), '_', '-');
      r := j->>'reason';
    elsif tg_table_name = 'project_reports' then
      k := 'project';
      r := j->>'reason';
    elsif tg_table_name = 'reports' then
      k := case when j->>'forum_message_id' is not null then 'forum' else 'chat' end;
      r := j->>'reason';
    else
      return null;
    end if;
    -- fixed words only: anything a member could have typed becomes 'other'
    r := lower(coalesce(r, 'other'));
    if r !~ '^[a-z-]{1,24}$' then r := 'other'; end if;
    if k !~ '^[a-z:-]{1,32}$' then k := 'other'; end if;
    insert into public.report_pings (kind, reason) values (k, r);
  exception when others then
    raise warning 'report_ping_queue: %', sqlerrm;
    return null;
  end;

  begin
    perform net.http_post(
      url := 'https://YOUR-SITE.example/api/cron/report-pings',
      body := '{}'::jsonb,
      headers := '{"content-type": "application/json"}'::jsonb,
      timeout_milliseconds := 5000
    );
  exception when others then
    raise warning 'report_ping_queue (ping): %', sqlerrm;
  end;
  return null;
end;
$$;
revoke all on function public.report_ping_queue() from public, anon, authenticated;


-- ---------------------------------------------------------------------
-- 6. The leaderboard, by points
--
-- The three numbers are counted at one moment, snapshot_at, which the page
-- cursor carries, so a film added while somebody pages does not move them.
-- The same weights are in points_of and member_profile below and in
-- src/lib/movies/points.ts.
-- ---------------------------------------------------------------------

create or replace function public.leaderboard_top_page(
  page_size integer default 25,
  page_cursor jsonb default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  take_n integer := least(greatest(coalesce(page_size, 25), 1), 100);
  snapshot_at timestamptz;
  after_points integer;
  after_last timestamptz;
  after_user uuid;
  -- a cursor from before points (v 1) carries the number of phrases, which is
  -- what everybody's points were at its moment: it is read as that
  score text := 'points';
  answer jsonb;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if page_cursor is null then
    snapshot_at := statement_timestamp();
  else
    if jsonb_typeof(page_cursor) is distinct from 'object' or coalesce(page_cursor->>'v', '') not in ('1', '2') then
      raise exception 'Invalid leaderboard cursor';
    end if;
    if page_cursor->>'kind' is distinct from 'leaderboard' then raise exception 'Cursor scope mismatch'; end if;
    if page_cursor->>'v' = '1' then score := 'submissions'; end if;
    if not (page_cursor ?& array['snapshot_at',score,'last_submission','user_id']) then
      raise exception 'Invalid leaderboard cursor';
    end if;
    snapshot_at := (page_cursor->>'snapshot_at')::timestamptz;
    after_points := (page_cursor->>score)::integer;
    after_last := (page_cursor->>'last_submission')::timestamptz;
    after_user := (page_cursor->>'user_id')::uuid;
    if snapshot_at is null or after_points is null or after_points < 0
       or after_last is null or after_user is null then
      raise exception 'Invalid leaderboard cursor';
    end if;
  end if;

  with phrases as (
    select s.user_id, count(*)::integer as n, max(s.created_at) as latest
    from public.phrase_submissions s
    where s.created_at <= snapshot_at
    group by s.user_id
  ), tapes as (
    select t.added_by as user_id, count(*)::integer as n, max(t.created_at) as latest
    from public.movie_tapes t
    where t.added_by is not null and t.earns and t.created_at <= snapshot_at
    group by t.added_by
  ), segments as (
    select g.user_id, count(*)::integer as n, max(g.created_at) as latest
    from public.movie_segments g
    where g.created_at <= snapshot_at
    group by g.user_id
  ), base as (
    select pp.id as user_id,
           case when who.named then pp.display_name else 'A member' end as display_name,
           case when who.named then pp.avatar end as avatar,
           coalesce(p.n, 0) as submissions,
           coalesce(t.n, 0) as tapes,
           coalesce(g.n, 0) as segments,
           coalesce(p.n, 0) + 100 * coalesce(t.n, 0) + 2 * coalesce(g.n, 0) as points,
           greatest(p.latest, t.latest, g.latest) as last_submission
    from public.public_profiles pp
    left join phrases p on p.user_id = pp.id
    left join tapes t on t.user_id = pp.id
    left join segments g on g.user_id = pp.id
    join public.profiles pr on pr.id = pp.id
    -- a private profile is named for the phrases it published, as it always
    -- was; for Movies alone it is "A member", as it is on the film
    cross join lateral (select p.n > 0 or pr.public_profile or pp.id = auth.uid() as named) who
    where p.n > 0 or t.n > 0 or g.n > 0
  ), ranked as (
    select b.*,
           row_number() over (order by b.points desc, b.last_submission desc, b.user_id asc)::integer as rank
    from base b
  ), eligible as (
    select r.*
    from ranked r
    where page_cursor is null
       or r.points < after_points
       or (r.points = after_points and r.last_submission < after_last)
       or (r.points = after_points and r.last_submission = after_last and r.user_id > after_user)
    order by r.points desc, r.last_submission desc, r.user_id asc
    limit take_n + 1
  ), page_rows as (
    select * from eligible
    order by points desc, last_submission desc, user_id asc
    limit take_n
  )
  select jsonb_build_object(
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', p.user_id,
        'display_name', p.display_name,
        'avatar', p.avatar,
        'points', p.points,
        'submissions', p.submissions,
        'tapes', p.tapes,
        'segments', p.segments,
        'last_submission', p.last_submission,
        'rank', p.rank
      ) order by p.rank) from page_rows p
    ), '[]'::jsonb),
    'total_count', (select count(*)::integer from base),
    'has_more', (select count(*) > take_n from eligible),
    'next_cursor', case when (select count(*) > take_n from eligible) then (
      select jsonb_build_object(
        'v', 2, 'kind', 'leaderboard', 'snapshot_at', snapshot_at,
        'points', p.points, 'last_submission', p.last_submission,
        'user_id', p.user_id
      ) from page_rows p order by p.rank desc limit 1
    ) else null end,
    'snapshot_at', snapshot_at
  ) into answer;
  return answer;
end;
$$;

comment on function public.leaderboard_top_page(integer, jsonb) is
  'Authenticated keyset page of members by points: 1 a published phrase, 100 a film brought to Movies, 2 a segment. Cursor is versioned and snapshot-bound (one from before points, v 1, still works); result contains rows, total_count, next_cursor, has_more and snapshot_at.';
revoke all on function public.leaderboard_top_page(integer, jsonb) from anon, authenticated, public;
grant execute on function public.leaderboard_top_page(integer, jsonb) to authenticated;

-- One member's points, for the line under the board that says where you are.
-- The board shows everybody's to every member, so this may be asked about anyone.
create or replace function public.points_of(member uuid default auth.uid())
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  phrases  integer;
  tapes    integer;
  segments integer;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select count(*) into phrases  from public.phrase_submissions s where s.user_id = member;
  select count(*) into tapes    from public.movie_tapes t where t.added_by = member and t.earns;
  select count(*) into segments from public.movie_segments g where g.user_id = member;
  return jsonb_build_object('points', phrases + 100 * tapes + 2 * segments, 'phrases', phrases, 'tapes', tapes, 'segments', segments);
end;
$$;
comment on function public.points_of(uuid) is
  'One member''s points (Thanks) and what they are made of: 1 a published phrase, 100 a film brought to Movies, 2 a segment.';
revoke all on function public.points_of(uuid) from public, anon, authenticated;
grant execute on function public.points_of(uuid) to authenticated;

-- The profile's own line, unchanged but for the rank, which goes by points.
create or replace function public.member_profile(target uuid)
returns table (
  id uuid, display_name text, username text, avatar text,
  joined_at timestamptz, last_active_at timestamptz,
  state text, mutuals integer,
  submissions integer, rank integer, ciphers_used integer,
  roles text[], fav_ciphers text[], friends integer, is_admin boolean,
  reactions_received integer, top_phrase_reactions integer
)
language sql
stable
security definer
set search_path = public
as $$
  with earned as (
    -- the points of leaderboard_top_page
    select s.user_id, 1 as points, 1 as phrases from public.phrase_submissions s
    union all
    select t.added_by, 100, 0 from public.movie_tapes t where t.added_by is not null and t.earns
    union all
    select g.user_id, 2, 0 from public.movie_segments g
  ),
  ranked as (
    select e.user_id, sum(e.phrases)::int as n,
           rank() over (order by sum(e.points) desc)::int as rnk
    from earned e
    group by e.user_id
  ),
  phrase_counts as (
    select submission_id, count(*)::int as n
    from public.phrase_reactions
    group by submission_id
  ),
  react as (
    select s.user_id,
           coalesce(sum(pc.n), 0)::int as total,
           coalesce(max(pc.n), 0)::int as top
    from public.phrase_submissions s
    left join phrase_counts pc on pc.submission_id = s.id
    group by s.user_id
  )
  select m.id, m.display_name, m.username, m.avatar, m.joined_at,
         case when m.show_online then m.last_active_at end,
         public.friend_state(auth.uid(), m.id),
         case when m.show_mutuals then public.friend_mutual_count(auth.uid(), m.id) else 0 end,
         coalesce(r.n, 0),
         r.rnk,
         (select count(distinct s2.cipher)::int
            from public.phrase_submissions s2
           where s2.user_id = m.id and s2.cipher is not null),
         m.roles,
         m.fav_ciphers,
         case when m.show_friend_count then (
           select count(*)::int from public.friendships f
            where f.status = 'accepted' and m.id in (f.user_a, f.user_b)
         ) else null end,
         coalesce((select p2.is_admin from public.profiles p2 where p2.id = m.id), false),
         coalesce(react.total, 0),
         coalesce(react.top, 0)
  from public.member_cards m
  left join ranked r on r.user_id = m.id
  left join react on react.user_id = m.id
  where m.id = target
    and (m.public_profile or m.id = auth.uid());
$$;
revoke all on function public.member_profile(uuid) from public, anon, authenticated;
grant execute on function public.member_profile(uuid) to authenticated;

notify pgrst, 'reload schema';


-- ---- Undo ------------------------------------------------------------------
-- Copy what is between the two marks into the SQL editor and run it. It puts
-- the six functions back as they were, then takes Movies out of the
-- database. DESTRUCTIVE: every film, segment and comment members added goes,
-- every report about one, and the list of films an administrator took down.
-- Save those five tables first, and decide any report that is still waiting.
-- To put only the leaderboard back, run just the first two functions:
-- nothing else needs them.
/*
-- If somebody is busy, stop after five seconds instead of holding up the site.
set local lock_timeout = '5s';
create or replace function public.leaderboard_top_page(
  page_size integer default 25,
  page_cursor jsonb default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  take_n integer := least(greatest(coalesce(page_size, 25), 1), 100);
  snapshot_at timestamptz;
  after_submissions integer;
  after_last timestamptz;
  after_user uuid;
  answer jsonb;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if page_cursor is null then
    snapshot_at := statement_timestamp();
  else
    if jsonb_typeof(page_cursor) is distinct from 'object' or page_cursor->>'v' is distinct from '1' then
      raise exception 'Invalid leaderboard cursor';
    end if;
    if page_cursor->>'kind' is distinct from 'leaderboard' then raise exception 'Cursor scope mismatch'; end if;
    if not (page_cursor ?& array['snapshot_at','submissions','last_submission','user_id']) then
      raise exception 'Invalid leaderboard cursor';
    end if;
    snapshot_at := (page_cursor->>'snapshot_at')::timestamptz;
    after_submissions := (page_cursor->>'submissions')::integer;
    after_last := (page_cursor->>'last_submission')::timestamptz;
    after_user := (page_cursor->>'user_id')::uuid;
    if snapshot_at is null or after_submissions is null or after_submissions < 0
       or after_last is null or after_user is null then
      raise exception 'Invalid leaderboard cursor';
    end if;
  end if;

  with base as (
    select pp.id as user_id, pp.display_name, pp.avatar,
           count(s.id)::integer as submissions,
           max(s.created_at) as last_submission
    from public.public_profiles pp
    join public.phrase_submissions s on s.user_id = pp.id
    where s.created_at <= snapshot_at
    group by pp.id, pp.display_name, pp.avatar
  ), ranked as (
    select b.*,
           row_number() over (order by b.submissions desc, b.last_submission desc, b.user_id asc)::integer as rank
    from base b
  ), eligible as (
    select r.*
    from ranked r
    where page_cursor is null
       or r.submissions < after_submissions
       or (r.submissions = after_submissions and r.last_submission < after_last)
       or (r.submissions = after_submissions and r.last_submission = after_last and r.user_id > after_user)
    order by r.submissions desc, r.last_submission desc, r.user_id asc
    limit take_n + 1
  ), page_rows as (
    select * from eligible
    order by submissions desc, last_submission desc, user_id asc
    limit take_n
  )
  select jsonb_build_object(
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', p.user_id,
        'display_name', p.display_name,
        'avatar', p.avatar,
        'submissions', p.submissions,
        'last_submission', p.last_submission,
        'rank', p.rank
      ) order by p.rank) from page_rows p
    ), '[]'::jsonb),
    'total_count', (select count(*)::integer from base),
    'has_more', (select count(*) > take_n from eligible),
    'next_cursor', case when (select count(*) > take_n from eligible) then (
      select jsonb_build_object(
        'v', 1, 'kind', 'leaderboard', 'snapshot_at', snapshot_at,
        'submissions', p.submissions, 'last_submission', p.last_submission,
        'user_id', p.user_id
      ) from page_rows p order by p.rank desc limit 1
    ) else null end,
    'snapshot_at', snapshot_at
  ) into answer;
  return answer;
end;
$$;

comment on function public.leaderboard_top_page(integer, jsonb) is
  'Authenticated keyset page of contributors. Cursor is versioned and snapshot-bound; result contains rows, total_count, next_cursor, has_more and snapshot_at.';
revoke all on function public.leaderboard_top_page(integer, jsonb) from anon, authenticated, public;
grant execute on function public.leaderboard_top_page(integer, jsonb) to authenticated;

create or replace function public.member_profile(target uuid)
returns table (
  id uuid, display_name text, username text, avatar text,
  joined_at timestamptz, last_active_at timestamptz,
  state text, mutuals integer,
  submissions integer, rank integer, ciphers_used integer,
  roles text[], fav_ciphers text[], friends integer, is_admin boolean,
  reactions_received integer, top_phrase_reactions integer
)
language sql
stable
security definer
set search_path = public
as $$
  with ranked as (
    select s.user_id, count(*)::int as n,
           rank() over (order by count(*) desc)::int as rnk
    from public.phrase_submissions s
    group by s.user_id
  ),
  phrase_counts as (
    select submission_id, count(*)::int as n
    from public.phrase_reactions
    group by submission_id
  ),
  react as (
    select s.user_id,
           coalesce(sum(pc.n), 0)::int as total,
           coalesce(max(pc.n), 0)::int as top
    from public.phrase_submissions s
    left join phrase_counts pc on pc.submission_id = s.id
    group by s.user_id
  )
  select m.id, m.display_name, m.username, m.avatar, m.joined_at,
         case when m.show_online then m.last_active_at end,
         public.friend_state(auth.uid(), m.id),
         case when m.show_mutuals then public.friend_mutual_count(auth.uid(), m.id) else 0 end,
         coalesce(r.n, 0),
         r.rnk,
         (select count(distinct s2.cipher)::int
            from public.phrase_submissions s2
           where s2.user_id = m.id and s2.cipher is not null),
         m.roles,
         m.fav_ciphers,
         case when m.show_friend_count then (
           select count(*)::int from public.friendships f
            where f.status = 'accepted' and m.id in (f.user_a, f.user_b)
         ) else null end,
         coalesce((select p2.is_admin from public.profiles p2 where p2.id = m.id), false),
         coalesce(react.total, 0),
         coalesce(react.top, 0)
  from public.member_cards m
  left join ranked r on r.user_id = m.id
  left join react on react.user_id = m.id
  where m.id = target
    and (m.public_profile or m.id = auth.uid());
$$;
revoke all on function public.member_profile(uuid) from public, anon, authenticated;
grant execute on function public.member_profile(uuid) to authenticated;

create or replace function public.content_report(
  report_kind text, target uuid, why text default 'other', more text default null)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  me      uuid := (select auth.uid());
  author  uuid;
  words   text;
  aname   text;
begin
  if me is null then raise exception 'Log in to report'; end if;
  if not public.account_active(me) then raise exception 'This account cannot send reports'; end if;
  if why not in ('spam', 'harassment', 'hateful', 'sexual', 'minor', 'graphic', 'impersonation', 'misinformation', 'other') then
    raise exception 'Unknown reason';
  end if;
  if more is not null and char_length(more) > 500 then raise exception 'Keep the note under 500 characters'; end if;

  if report_kind = 'post' then
    select p.user_id, p.body || coalesce(E'\n[photo] ' || p.photo_url, '')
      into author, words
      from public.posts p where p.id = target and public.member_content_visible(p.user_id, true);
  elsif report_kind = 'note' then
    select n.user_id,
           n.body
             || coalesce(E'\n[phrase] ' || n.phrase || coalesce(' (' || n.cipher || ' ' || n.value::text || ')', ''), '')
             || E'\n[on] ' || n.headline
      into author, words
      from public.headline_notes n where n.id = target and public.member_content_visible(n.user_id, false);
  elsif report_kind = 'phrase' then
    select s.user_id, s.phrase || coalesce(' (' || s.cipher || ' ' || s.value::text || ')', '')
      into author, words
      from public.phrase_submissions s where s.id = target;
  elsif report_kind = 'profile' then
    select p.id, coalesce(p.username, p.discord_username, 'Member') || E'\n[links] ' || coalesce(p.links::text, '[]')
      into author, words
      from public.profiles p where p.id = target and public.member_content_visible(p.id, false);
  else
    raise exception 'Unknown kind';
  end if;

  if author is null then raise exception 'That is no longer there'; end if;
  if author = me then raise exception 'That is your own'; end if;

  if exists (select 1 from public.content_reports r
              where r.kind = report_kind and r.target_id = target and r.reporter_id = me and r.status = 'pending') then
    return 'duplicate';
  end if;
  if (select count(*) from public.content_reports r
       where r.reporter_id = me and r.created_at > now() - interval '1 hour') >= 10 then
    return 'limit';
  end if;

  select coalesce(p.username, p.discord_username, 'Member') into aname from public.profiles p where p.id = author;

  -- a double click races the check above: the second insert is a duplicate, not an error
  insert into public.content_reports (kind, target_id, author_id, author_name, snapshot, reporter_id, reason, detail)
  values (report_kind, target, author, aname, left(words, 4000), me, why, nullif(btrim(coalesce(more, '')), ''))
  on conflict (kind, target_id, reporter_id) where status = 'pending' do nothing;
  if not found then return 'duplicate'; end if;
  return 'ok';
end;
$$;
revoke all on function public.content_report(text, uuid, text, text) from public, anon, authenticated;
grant execute on function public.content_report(text, uuid, text, text) to authenticated;

create or replace function public.admin_content_queue(lim integer default 100)
returns table (
  kind text, target_id uuid, author_id uuid, author_name text, author_status text,
  snapshot text, still_there boolean, reasons text[], details text[],
  report_count integer, first_report timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.admin_require();
  return query
  with g as (
    select r.kind as k, r.target_id as t,
           (array_agg(r.author_id order by r.created_at desc))[1] as aid,
           (array_agg(r.author_name order by r.created_at desc))[1] as aname,
           (array_agg(r.snapshot order by r.created_at desc))[1] as snap,
           array_agg(distinct r.reason) as rs,
           array_remove(array_agg(r.detail order by r.created_at), null) as ds,
           count(*)::integer as n,
           min(r.created_at) as first_at,
           bool_or(r.reason = 'minor') as child
      from public.content_reports r
     where r.status = 'pending'
     group by r.kind, r.target_id
  )
  select g.k, g.t, g.aid, g.aname, p.status, g.snap,
         case g.k
           when 'post'   then exists (select 1 from public.posts x where x.id = g.t)
           when 'note'   then exists (select 1 from public.headline_notes x where x.id = g.t)
           when 'phrase' then exists (select 1 from public.phrase_submissions x where x.id = g.t)
           else exists (select 1 from public.profiles x where x.id = g.t)
         end,
         g.rs, g.ds, g.n, g.first_at
    from g
    left join public.profiles p on p.id = g.aid
   order by g.child desc, g.first_at
   limit least(greatest(coalesce(lim, 100), 1), 200);
end;
$$;
revoke all on function public.admin_content_queue(integer) from public, anon, authenticated;
grant execute on function public.admin_content_queue(integer) to authenticated;

create or replace function public.admin_content_decide(report_kind text, target uuid, decision text)
returns table (photo_path text, author_id uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  me      uuid := public.admin_require();
  author  uuid;
  reasons text[];
  photo   text;
  n       integer;
  base    constant text := 'https://YOUR-PROJECT-REF.supabase.co/storage/v1/object/public/avatars/';
begin
  if decision not in ('removed', 'dismissed') then raise exception 'Unknown decision'; end if;
  if report_kind not in ('post', 'note', 'phrase', 'profile') then raise exception 'Unknown kind'; end if;

  select array_agg(distinct r.reason), (array_agg(r.author_id order by r.created_at desc))[1]
    into reasons, author
    from public.content_reports r
   where r.kind = report_kind and r.target_id = target and r.status = 'pending';
  if reasons is null then raise exception 'Already decided'; end if;

  update public.content_reports r
     set status = decision, decided_at = now(), decided_by = me
   where r.kind = report_kind and r.target_id = target and r.status = 'pending';
  -- another admin decided it in the meantime: their decision stands
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Already decided'; end if;

  if decision = 'removed' then
    if report_kind = 'post' then
      delete from public.posts p where p.id = target returning p.photo_url into photo;
    elsif report_kind = 'note' then
      delete from public.headline_notes n where n.id = target;
    elsif report_kind = 'phrase' then
      delete from public.phrase_submissions s where s.id = target;
    else
      update public.profiles p set links = '[]'::jsonb where p.id = target;
    end if;
  end if;

  perform public.admin_log('content:' || report_kind || ':' || decision, author,
    jsonb_build_object('target', target, 'reasons', reasons));

  -- only a file in the author's own folder of the public bucket is handed back
  if photo is not null and author is not null and left(photo, char_length(base)) = base
     and substr(photo, char_length(base) + 1) like author::text || '/%' then
    return query select substr(photo, char_length(base) + 1), author;
  else
    return query select null::text, author;
  end if;
end;
$$;
revoke all on function public.admin_content_decide(text, uuid, text) from public, anon, authenticated;
grant execute on function public.admin_content_decide(text, uuid, text) to authenticated;

create or replace function public.report_ping_queue()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  j jsonb := to_jsonb(new);
  k text;
  r text;
begin
  begin
    if tg_table_name = 'picture_reviews' then
      k := case when j->>'source' = 'held' then 'held:' else 'picture:' end || coalesce(j->>'kind', '');
      r := case when j->>'source' = 'held' then 'held' else j->>'reason' end;
    elsif tg_table_name = 'story_reports' then
      k := 'story';
      r := j->>'reason';
    elsif tg_table_name = 'content_reports' then
      k := 'content:' || coalesce(j->>'kind', '');
      r := j->>'reason';
    elsif tg_table_name = 'project_reports' then
      k := 'project';
      r := j->>'reason';
    elsif tg_table_name = 'reports' then
      k := case when j->>'forum_message_id' is not null then 'forum' else 'chat' end;
      r := j->>'reason';
    else
      return null;
    end if;
    -- fixed words only: anything a member could have typed becomes 'other'
    r := lower(coalesce(r, 'other'));
    if r !~ '^[a-z-]{1,24}$' then r := 'other'; end if;
    if k !~ '^[a-z:-]{1,32}$' then k := 'other'; end if;
    insert into public.report_pings (kind, reason) values (k, r);
  exception when others then
    raise warning 'report_ping_queue: %', sqlerrm;
    return null;
  end;

  begin
    perform net.http_post(
      url := 'https://YOUR-SITE.example/api/cron/report-pings',
      body := '{}'::jsonb,
      headers := '{"content-type": "application/json"}'::jsonb,
      timeout_milliseconds := 5000
    );
  exception when others then
    raise warning 'report_ping_queue (ping): %', sqlerrm;
  end;
  return null;
end;
$$;
revoke all on function public.report_ping_queue() from public, anon, authenticated;

delete from public.content_reports where kind in ('movie_tape', 'movie_segment', 'movie_comment');
alter table public.content_reports drop constraint if exists content_reports_kind_check;
alter table public.content_reports add constraint content_reports_kind_check check (kind in ('post', 'note', 'phrase', 'profile'));
drop table if exists public.movie_comments, public.movie_segments, public.movie_tapes,
                     public.movie_stock, public.movie_removed, public.movie_post_log;
drop function if exists public.points_of(uuid);
drop function if exists public.admin_movie_queue(integer);
drop function if exists public.movie_names(uuid[]);
drop function if exists public.movie_tape_remove(uuid);
drop function if exists public.movie_film_drop(text, uuid);
drop function if exists public.movie_tape_add(uuid, jsonb);
drop function if exists public.movie_comments_guard();
drop function if exists public.movie_segments_guard();
drop function if exists public.movie_pace(uuid, text, integer, integer);
drop function if exists public.movie_words_check(text, text[]);
drop function if exists public.movie_text(text);
notify pgrst, 'reload schema';
*/
