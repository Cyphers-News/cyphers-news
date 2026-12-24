-- =====================================================================
-- Links on Sync: only YouTube, X and Instagram, 24 Dec 2026.
--
-- A post carries a link as a card (link_cards, 20261223210000), and only the
-- site's server puts cards down. The server refuses every other site before
-- it asks anybody (src/lib/links/known.ts). This is the same rule in the
-- database: no card for another address can be put down whatever happens
-- there, and no new post can carry one that was put down before. Addresses
-- among the words are not its business: the chat rules look at those
-- (mod_check).
--
-- What each pattern lets through is a clean address the server made itself:
-- a video or a post, and of the pages a playlist, a clip, a channel's post, a
-- channel and a profile. Addresses these sites only use to send people on to
-- somewhere else fit none of them. A channel's name in other letters than ours
-- comes written out in bytes (%C3%A9), and nothing but letters can.
--
-- NOT VALID: a card that is there already stays, with the posts that carry it.
-- The rule holds for every card and every post written from now on. Nothing is
-- deleted or changed.
--
-- Run it once the site's code that belongs to it is up, the later the better.
-- The code before keeps some channels and profiles under a longer address
-- (...?si=...) and would tell members that such a link could not be saved.
--
-- Safe to run again. Needs 20261223210000. The undo is at the end.
-- =====================================================================

begin;

set local lock_timeout = '10s';

-- What a post carries: the address of any card below, whichever kind it is.
alter table public.sync_extras drop constraint if exists sync_extras_sites;
alter table public.sync_extras add constraint sync_extras_sites check (url is null
  or url ~ '^https://www\.youtube\.com/(watch\?v=|shorts/)[A-Za-z0-9_-]{11}$'
  or url ~ '^https://www\.youtube\.com/playlist\?list=[A-Za-z0-9_-]{10,80}$'
  or url ~ '^https://www\.youtube\.com/(channel/UC|clip/Ug|post/Ug)[A-Za-z0-9_-]{10,80}$'
  or url ~ '^https://www\.youtube\.com/(@|c/|user/)([A-Za-z0-9_.-]|%[C-F][0-9A-F](%[89AB][0-9A-F]){1,3})+$'
  or url ~ '^https://x\.com/[A-Za-z0-9_]{1,20}/status/[0-9]{1,20}$'
  or url ~ '^https://x\.com/[A-Za-z0-9_]{1,15}$'
  or url ~ '^https://www\.instagram\.com/(p|reel)/[A-Za-z0-9_-]{5,20}/$'
  or url ~ '^https://www\.instagram\.com/[a-z0-9._]{1,30}/$') not valid;

alter table public.link_cards drop constraint if exists link_cards_sites;
alter table public.link_cards add constraint link_cards_sites check (case kind
  when 'youtube' then url ~ '^https://www\.youtube\.com/(watch\?v=|shorts/)[A-Za-z0-9_-]{11}$'
  when 'tweet' then url ~ '^https://x\.com/[A-Za-z0-9_]{1,20}/status/[0-9]{1,20}$'
  when 'instagram' then url ~ '^https://www\.instagram\.com/(p|reel)/[A-Za-z0-9_-]{5,20}/$'
  when 'page' then url ~ '^https://www\.youtube\.com/(watch\?v=|shorts/)[A-Za-z0-9_-]{11}$'
    or url ~ '^https://www\.youtube\.com/playlist\?list=[A-Za-z0-9_-]{10,80}$'
    or url ~ '^https://www\.youtube\.com/(channel/UC|clip/Ug|post/Ug)[A-Za-z0-9_-]{10,80}$'
    or url ~ '^https://www\.youtube\.com/(@|c/|user/)([A-Za-z0-9_.-]|%[C-F][0-9A-F](%[89AB][0-9A-F]){1,3})+$'
    or url ~ '^https://x\.com/[A-Za-z0-9_]{1,15}$'
    or url ~ '^https://www\.instagram\.com/[a-z0-9._]{1,30}/$'
  else false end) not valid;

commit;

-- ---------------------------------------------------------------------
-- UNDO. To put old rows back out of a backup, take both rules off first.
--
-- alter table public.sync_extras drop constraint if exists sync_extras_sites;
-- alter table public.link_cards drop constraint if exists link_cards_sites;
-- ---------------------------------------------------------------------
