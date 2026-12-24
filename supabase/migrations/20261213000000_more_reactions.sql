-- More reactions for published phrases.
--
-- The shared Supabase project (the one the original calculator's members
-- already use) only took heart, like, laugh and ccru, held by a check
-- constraint. This widens it with four more kinds, adds one generic count
-- function, and keeps the notify trigger to the four old kinds (see below);
-- nothing else changes: every feed the sites already call keeps working,
-- with its four count columns.
--
--   key      shown as        meaning
--   mind     🤯 Mind blown   this one rearranged my head
--   facts    💯 Facts        true, checks out
--   ufo      🛸 Out there    conspiracy, the rabbit hole
--   oracle   🔮 Prophetic    predictive, it came to pass
--
-- The client's REACTIONS in src/lib/community/types.ts lists the same keys
-- (a kind the constraint does not know is refused on insert); the counts for
-- the new kinds come from phrase_reaction_tally below (talliesFor in
-- src/lib/community/api.ts), folded into the rows next to the four the
-- existing functions return.
--
-- What already works for new kinds without a change:
--   * the nomination quorum (phrase_reactions_enqueue) counts distinct
--     supporters whatever the kind, two when one holds ccru.
-- What this holds back on purpose:
--   * a new-kind reaction makes no notification (phrase_reactions_notify,
--     below), so the original calculator's inbox never meets a kind it
--     cannot word.
-- What stays on the four old kinds until someone rewrites it:
--   * phrases_by_reaction_page (the Leaders boards, News' reaction tabs)
--     refuses any other kind, and its rows carry the four counts.
--   * trending_phrases (the Hot strip) sums heart+like+laugh+ccru only.
--   * phrase_reaction_counts / newest_phrases_page return four columns.
--   * message_reactions (chat) and forum_message_reactions keep their own
--     four-kind constraints: the client offers them the four only.
-- Safe to run twice: drop if exists and create or replace throughout.

begin;

alter table public.phrase_reactions drop constraint if exists phrase_reactions_kind;
alter table public.phrase_reactions add constraint phrase_reactions_kind
  check (reaction in ('heart', 'like', 'laugh', 'ccru', 'mind', 'facts', 'ufo', 'oracle'));

-- Every reaction on a set of phrases, one row per phrase and kind, with
-- whether the caller gave it. Generic: a kind added later needs no change.
create or replace function public.phrase_reaction_tally(target_ids uuid[])
returns table (submission_id uuid, reaction text, n integer, mine boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select r.submission_id,
         r.reaction,
         count(*)::int,
         bool_or(r.user_id = auth.uid())
  from public.phrase_reactions r
  where r.submission_id = any(target_ids)
  group by r.submission_id, r.reaction;
$$;

revoke all on function public.phrase_reaction_tally(uuid[]) from anon, authenticated, public;
grant execute on function public.phrase_reaction_tally(uuid[]) to authenticated;

-- The notify trigger as it stands in 20260820040000_ccru_and_notifications.sql,
-- with one line added at the top: a reaction of a new kind makes no
-- notification. The original calculator's inbox (calc/friends-tab.js,
-- frNotifText) looks the kind up in a fixed table and throws on one it
-- does not know, which would blank a member's whole inbox there; so until
-- that client learns the new kinds, phrase_reaction_notifications keeps
-- its four-plus-approved constraint and never sees one. The platform
-- words every kind already, so lifting this later is one line here.
create or replace function public.phrase_reactions_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare owner uuid;
begin
  if new.reaction not in ('heart', 'like', 'laugh', 'ccru') then
    return new;
  end if;

  select s.user_id into owner from public.phrase_submissions s where s.id = new.submission_id;
  if owner is null or owner = new.user_id then
    return new;
  end if;

  insert into public.phrase_reaction_notifications (recipient_id, actor_id, submission_id, reaction)
  values (owner, new.user_id, new.submission_id, new.reaction)
  on conflict (recipient_id, actor_id, submission_id, reaction)
  do update set read = false, created_at = now();

  return new;
end;
$$;

commit;
