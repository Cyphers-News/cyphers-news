-- Legacy: birth details on the profile, and the planner.
--
-- Birth details: columns on the member's own row in public.profiles (no new
-- table). They feed the charts, the reports and the Legacy hub, and nobody
-- else reads them: no function exposes them and member_profile_extras is
-- unchanged. birth_time is local wall-clock time in birth_zone (an IANA zone
-- such as Europe/London); when birth_time_known is false the time is kept
-- but not used, and the chart has no houses.
--
-- Planner: "this is where you are now, this is where you want to get" are two
-- text columns on the same row. Goals are a list, so they take the one new
-- table, public.planner_goals: a goal is a title, a note, a target date, a
-- jsonb list of check-ins ({at, note, mood}) and done_at once it is reached.
-- Ids are made in the browser (uuid), so a goal kept locally before the table
-- existed is pushed under the same id. Only the member reads or writes their
-- own rows.
--
-- Run once in the SQL editor of the shared Supabase project.

alter table public.profiles
  add column if not exists birth_name text check (birth_name is null or char_length(birth_name) <= 200),
  add column if not exists birth_date date,
  add column if not exists birth_time time,
  add column if not exists birth_time_known boolean not null default true,
  add column if not exists birth_zone text check (birth_zone is null or char_length(birth_zone) <= 64),
  add column if not exists birth_place text check (birth_place is null or char_length(birth_place) <= 200),
  add column if not exists birth_lat double precision check (birth_lat is null or birth_lat between -90 and 90),
  add column if not exists birth_lon double precision check (birth_lon is null or birth_lon between -180 and 180),
  add column if not exists planner_now text check (planner_now is null or char_length(planner_now) <= 2000),
  add column if not exists planner_aim text check (planner_aim is null or char_length(planner_aim) <= 2000);

-- profiles is written through column-level grants (each editable column is
-- granted to authenticated on its own; the row policy keeps it to the member's
-- own row), so every new column needs the grant or a save says
-- "permission denied for table profiles".
grant update (birth_name, birth_date, birth_time, birth_time_known, birth_zone, birth_place, birth_lat, birth_lon, planner_now, planner_aim)
  on public.profiles to authenticated;

-- Goals
create table if not exists public.planner_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  note text not null default '' check (char_length(note) <= 2000),
  target_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  done_at timestamptz,
  checkins jsonb not null default '[]'::jsonb
    check (jsonb_typeof(checkins) = 'array' and jsonb_array_length(checkins) <= 500)
);
create index if not exists planner_goals_user_idx on public.planner_goals (user_id, created_at);

alter table public.planner_goals enable row level security;

drop policy if exists planner_goals_own on public.planner_goals;
create policy planner_goals_own on public.planner_goals
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant select, insert, update, delete on public.planner_goals to authenticated;
