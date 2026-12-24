-- Opt in by creating one owner row. Removing it erases the archive only.
create table public.history_archives (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  enabled_at timestamptz not null default now()
);
create table public.history_archive_entries (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.history_archives(user_id) on delete cascade,
  phrase text not null,
  saved_at timestamptz not null default now(),
  unique(user_id,phrase)
);
create index history_archive_recent on public.history_archive_entries(user_id,saved_at desc,id desc);
alter table public.history_archives enable row level security;
alter table public.history_archive_entries enable row level security;
revoke all on public.history_archives,public.history_archive_entries from public,anon,authenticated;
grant select,delete on public.history_archives,public.history_archive_entries to authenticated;
grant insert(user_id) on public.history_archives to authenticated;
create policy own_archive on public.history_archives for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy read_own_archive on public.history_archive_entries for select to authenticated
  using (user_id = (select auth.uid()));
create policy forget_own_phrase on public.history_archive_entries for delete to authenticated
  using (user_id = (select auth.uid()));

-- Only actual new inserts are captured. Position updates and table clears
-- never repopulate a forgotten row or restore anything to the workspace.
create function public.capture_history_archive() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'history_archives' then
    perform pg_advisory_xact_lock(hashtextextended(new.user_id::text,0));
    insert into public.history_archive_entries(user_id,phrase,saved_at)
    select h.user_id,h.phrase,h.created_at from public.history_entries h
    where h.user_id = new.user_id order by h.position desc
    on conflict do nothing;
  else
    insert into public.history_archive_entries(user_id,phrase)
    select h.user_id,h.phrase from inserted_history h
    join public.history_archives a using(user_id)
    order by h.position desc on conflict do nothing;
  end if;
  return null;
end;
$$;
revoke all on function public.capture_history_archive() from public,anon,authenticated;
create trigger seed_history_archive after insert on public.history_archives
  for each row execute function public.capture_history_archive();
create trigger capture_history_archive after insert on public.history_entries
  referencing new table as inserted_history for each statement execute function public.capture_history_archive();
notify pgrst,'reload schema';
