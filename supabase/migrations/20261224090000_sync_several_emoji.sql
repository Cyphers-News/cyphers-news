-- =====================================================================
-- Several emoji from one member on a post or a comment on Sync, 24 Dec 2026.
--
-- Until now a second emoji took the place of the first. Now each stands on
-- its own, as in Lodges and chats: up to eight from one member on one post or
-- comment, twenty different ones on it from everybody together, and 300 from
-- one member in an hour.
--
-- Nothing that members gave is changed or taken away. A page that is open
-- while this runs keeps working: it still swaps its one emoji for another.
--
-- Safe to run again. Needs 20261223210000. The undo is at the end.
-- =====================================================================

begin;

set local lock_timeout = '10s';

do $$
begin
  if to_regprocedure('public.one_emoji(text)') is null or to_regclass('public.sync_emoji') is null then
    raise exception 'This needs 20261223210000_social_round.sql first. Nothing was changed.';
  end if;
end $$;

-- When it was given is only for the hourly limit: members cannot read it, and
-- for those given before today it is not known.
alter table public.sync_emoji add column if not exists created_at timestamptz;
alter table public.sync_emoji alter column created_at set default now();
revoke select on public.sync_emoji from authenticated;
grant select (user_id, post_id, comment_id, emoji, target_id) on public.sync_emoji to authenticated;

alter table public.sync_emoji drop constraint sync_emoji_pkey, add constraint sync_emoji_pkey primary key (user_id, target_id, emoji);
create index if not exists sync_emoji_member on public.sync_emoji (user_id, created_at);

-- The same rule as in chats: with the one before, a flag could carry a sentence in invisible letters.
alter table public.sync_emoji drop constraint if exists sync_emoji_emoji_check;
alter table public.sync_emoji add constraint sync_emoji_emoji_check check (public.one_emoji(emoji)) not valid;

create or replace function cyphers_internal.sync_emoji_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  what constant text := case when new.post_id is null then 'comment' else 'post' end;
begin
  -- one after the other, or two at the same moment would both find room
  perform pg_advisory_xact_lock(hashtext('reactions'), hashtext(new.user_id::text));
  -- the same emoji again is left to the primary key
  if (select count(*) from public.sync_emoji e
       where e.user_id = new.user_id and e.target_id = coalesce(new.post_id, new.comment_id) and e.emoji <> new.emoji) >= 8 then
    raise exception 'Eight reactions on one % is plenty', what;
  end if;
  if (select count(distinct e.emoji) >= 20 and not coalesce(bool_or(e.emoji = new.emoji), false)
        from public.sync_emoji e where e.post_id = new.post_id or e.comment_id = new.comment_id) then
    raise exception 'This % has as many different emoji as it can take', what;
  end if;
  if (select count(*) from public.sync_emoji e where e.user_id = new.user_id and e.created_at > now() - interval '1 hour') >= 300 then
    raise exception 'That is a lot of reactions for one hour. Try again later';
  end if;
  return new;
end $$;
revoke all on function cyphers_internal.sync_emoji_rules() from public, anon, authenticated;
-- after sync_emoji_guard, which asks who is giving it; a page from before today changes the one it gave
drop trigger if exists sync_emoji_rules on public.sync_emoji;
create trigger sync_emoji_rules before insert or update of emoji on public.sync_emoji
  for each row execute function cyphers_internal.sync_emoji_rules();

notify pgrst, 'reload schema';

commit;

-- ---------------------------------------------------------------------
-- Undo. First put the page from before today back: this one gives several.
-- Then save every row of sync_emoji, and run this straight after: one emoji
-- from each member can stay on each post and comment, so the others go (the
-- oldest stays). Copy the lines without the marks.
--
-- begin;
-- drop trigger if exists sync_emoji_rules on public.sync_emoji;
-- drop function if exists cyphers_internal.sync_emoji_rules();
-- delete from public.sync_emoji e using public.sync_emoji o
--  where o.user_id = e.user_id and o.target_id = e.target_id
--    and (coalesce(o.created_at, '-infinity'), o.emoji) < (coalesce(e.created_at, '-infinity'), e.emoji);
-- alter table public.sync_emoji drop constraint sync_emoji_pkey, add constraint sync_emoji_pkey primary key (user_id, target_id);
-- drop index if exists public.sync_emoji_member;
-- grant select on public.sync_emoji to authenticated;
-- alter table public.sync_emoji drop column if exists created_at;
-- notify pgrst, 'reload schema';
-- commit;
-- (The rule for what an emoji is can stay. When 20261223210000 is undone as
-- well, put the one from 20261223180000, 8 back first: this one uses its
-- function.)
-- ---------------------------------------------------------------------
