-- Member-only feedback follows the visibility and lifetime of the parent post.
begin;
create table public.sync_likes (
  post_id uuid references public.posts on delete cascade,
  user_id uuid default auth.uid() references public.profiles on delete cascade,
  primary key (post_id, user_id)
);
create table public.sync_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  body text not null check (length(body) between 1 and 500 and body ~ '[^[:space:]]'),
  created_at timestamptz not null default now()
);
create index on public.sync_comments(post_id, created_at desc, id);
create index on public.sync_comments(user_id, created_at);
create index on public.sync_likes(user_id);
alter table public.sync_comments enable row level security;
alter table public.sync_likes enable row level security;
revoke all on public.sync_comments, public.sync_likes from public, anon, authenticated;
grant select, delete, insert(post_id) on public.sync_likes to authenticated;
grant select, delete, insert(post_id, body) on public.sync_comments to authenticated;
create policy read_likes on public.sync_likes for select to authenticated
  using (public.member_content_visible(user_id, false) and exists (select from public.posts p where p.id = post_id));
create policy add_like on public.sync_likes for insert to authenticated
  with check (user_id = auth.uid() and exists (select from public.posts p where p.id = post_id));
create policy unlike on public.sync_likes for delete to authenticated using (user_id = auth.uid());
create policy read_comments on public.sync_comments for select to authenticated
  using (public.member_content_visible(user_id, false) and exists (select from public.posts p where p.id = post_id));
create policy comment_on_post on public.sync_comments for insert to authenticated
  with check (user_id = auth.uid() and exists (select from public.posts p where p.id = post_id));
create policy remove_comment on public.sync_comments for delete to authenticated
  using (user_id = auth.uid() or exists (select from public.posts p where p.id = post_id and p.user_id = auth.uid()));

-- Keep account checks internal and consistent with posts_guard.
create schema if not exists cyphers_internal;
revoke all on schema cyphers_internal from public, anon, authenticated;
create function cyphers_internal.guard_sync_member() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is distinct from new.user_id then raise exception 'Sign in to interact.'; end if;
  perform public.account_check(new.user_id);
  return new;
end $$;
revoke all on function cyphers_internal.guard_sync_member() from public, anon, authenticated;
create trigger guard_sync_likes before insert on public.sync_likes for each row execute function cyphers_internal.guard_sync_member();
create trigger guard_sync_comments before insert on public.sync_comments for each row execute function cyphers_internal.guard_sync_member();

create function public.check_sync_comments() returns trigger language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext(new.user_id::text));
  if (select count(*) from public.sync_comments c where c.user_id = new.user_id
      and c.created_at > now() - interval '1 hour') >= 60 then
    raise exception 'Please wait before commenting again.';
  end if;
  return new;
end $$;
create trigger limit_sync_comments before insert on public.sync_comments
  for each row execute function public.check_sync_comments();

create function public.sync_feedback(ids uuid[])
returns table(post_id uuid, likes bigint, liked boolean, comments bigint)
language sql stable security invoker set search_path = '' as $$
  select p.id,
    (select count(*) from public.sync_likes l where l.post_id = p.id),
    exists(select from public.sync_likes l where l.post_id = p.id and l.user_id = auth.uid()),
    (select count(*) from public.sync_comments c where c.post_id = p.id)
  from public.posts p where p.id = any(ids)
$$;
revoke all on function public.sync_feedback(uuid[]), public.check_sync_comments() from public, anon, authenticated;
grant execute on function public.sync_feedback(uuid[]) to authenticated;
commit;
