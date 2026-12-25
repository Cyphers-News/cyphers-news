import test from "node:test";
import assert from "node:assert/strict";
import * as nav from "../src/lib/nav.ts";
import { joinFrom, logInTo, PUBLIC_TABS, SAVED_TABS, savedHref, savedTabOf, shortCount } from "../src/components/nav/saved-tabs.ts";
import { safeNext } from "../src/lib/next-path.ts";

const { PAGES, PACK_IDS, EVERY, ME_PAGES, MY_PAGES, PACKS, doorOf, packCarries, packFor, packOf, pageIsHere, phoneTabOf } = nav;

/*
 * What lit on every page before Saved and the Dex became one (24 Dec 2026),
 * written down from the code as it was: the phone's tab, the packs that carry
 * the page, and the pack a visit turns on ("" keeps the one that is on).
 */
const ALL = PACK_IDS.join(" ");
const BEFORE = {
  "/": ["calc", "", ""],
  "/about": ["me", "", ""],
  "/academy": ["pack", "researcher", "researcher"],
  "/almanac": ["pack", ALL, ""],
  "/almanac/144": ["pack", ALL, ""],
  "/assistant": ["me", "", ""],
  "/astrology": ["pack", "mystic", "mystic"],
  "/brand-gematria": ["pack", "mystic", "mystic"],
  "/calendar": ["me", ALL, ""],
  "/career-and-business": ["pack", "mystic", "mystic"],
  "/chat": ["me", ALL, ""],
  "/compatibility": ["pack", "mystic", "mystic"],
  "/cryptogram": ["pack", "encoder", "encoder"],
  "/dates": ["pack", "decoder", "decoder"],
  "/decode": ["pack", "decoder", "decoder"],
  "/desktop": [null, "", ""],
  "/dex": [null, "", ""],
  "/diary": ["me", ALL, ""],
  "/discover": ["pack", "social", "social"],
  "/encrypt": ["pack", "encoder", "encoder"],
  "/gematria": ["pack", "mystic", "mystic"],
  "/identity-encoder": ["pack", "encoder", "encoder"],
  "/insights": ["pack", "mystic", "mystic"],
  "/leaders": ["legion", ALL, ""],
  "/legacy": ["pack", "mystic", "mystic"],
  "/legacy/reports": ["pack", "mystic", "mystic"],
  "/livestream": ["pack", "social", "social"],
  "/lodges": ["sync", ALL, ""],
  "/log": ["legion", ALL, ""],
  "/log/x": ["legion", ALL, ""],
  "/login": [null, "", ""],
  "/love-and-friendship": ["pack", "mystic", "mystic"],
  "/media": ["pack", "decoder", "decoder"],
  "/membership": ["me", "", ""],
  "/moderation": [null, "", ""],
  "/movies": ["pack", "decoder", "decoder"],
  "/music": ["pack", "decoder", "decoder"],
  "/notifications": ["me", ALL, ""],
  "/numogram": ["pack", "ccru", "ccru"],
  "/personal-gematria": ["pack", "mystic", "mystic"],
  "/privacy": ["me", "", ""],
  "/profile": ["me", "", ""],
  "/profile/x": ["me", "", ""],
  "/reiki": ["pack", "mystic", "mystic"],
  "/reports": ["pack", "mystic", "mystic"],
  "/saved": [null, "", ""],
  "/settings": ["me", "", ""],
  "/sidereal-chart": ["pack", "mystic", "mystic"],
  "/sync": ["sync", ALL, ""],
  "/tarot": ["pack", "mystic", "mystic"],
  "/team": ["pack", "encoder", "encoder"],
  "/transits": ["pack", "mystic", "mystic"],
  "/tropical-chart": ["pack", "mystic", "mystic"],
  "/video-store": ["pack", "decoder", "decoder"],
  "/year-ahead": ["me", ALL, ""],
};

/** What the merge changed on purpose, and nothing else: Saved is in every pack now, and a phone lists it, the Index with it, in Me. */
const NOW = { ...BEFORE, "/saved": ["me", ALL, ""], "/almanac": ["me", ALL, ""], "/almanac/144": ["me", ALL, ""] };

test("every page still lights the tab and the pack it did, but for Saved and the Index", () => {
  const listed = Object.values(PAGES).flatMap((p) => [p.href, ...(p.also ?? [])]).map((h) => h.split("?")[0]);
  for (const path of listed) assert.ok(path in NOW, `${path} is a new page: say in this list what lights on it`);
  for (const [path, [tab, carried, turned]] of Object.entries(NOW)) {
    assert.equal(phoneTabOf(path), tab, `the phone's tab on ${path}`);
    assert.equal(PACK_IDS.filter((id) => packCarries(id, path)).join(" "), carried, `the packs that carry ${path}`);
    for (const id of PACK_IDS) assert.equal(packFor(path, id), turned || id, `the pack ${path} turns on from ${id}`);
  }
});

test("with a pack on, only the Index lights another tab, and only for the Researcher, whose own page it is", () => {
  for (const [path, [tab]] of Object.entries(NOW))
    for (const id of PACK_IDS) {
      const own = id === "researcher" && path.startsWith("/almanac");
      assert.equal(phoneTabOf(path, id), own ? "pack" : tab, `${path} with ${id} on`);
    }
});

test("the bookmark is lit on all six tabs and on a number's own page, and nowhere else", () => {
  for (const path of ["/saved", "/diary", "/almanac", "/almanac/144"]) assert.ok(pageIsHere(PAGES.saved, path), path);
  for (const path of Object.keys(BEFORE).filter((p) => !/^\/(saved|diary|almanac)/.test(p))) assert.ok(!pageIsHere(PAGES.saved, path), path);
  for (const path of ["/savedthings", "/almanacs", "/diary-of"]) assert.ok(!pageIsHere(PAGES.saved, path), path);
});

test("Saved stands where the Dex stood in the menus, and the Researcher keeps the Index", () => {
  assert.deepEqual(EVERY.map((p) => p.label), ["Log", "Sync", "Saved", "Calendar", "Chat"]);
  assert.deepEqual(ME_PAGES.map((p) => p.label), ["Saved", "Calendar", "Chat", "Notifications"]);
  assert.deepEqual(MY_PAGES.map((p) => p.label), ["Profile", "Saved Reports"]);
  assert.equal(PAGES.saved.icon, "bookmark");
  assert.equal(packOf("researcher").pages[0], PAGES.index);
  // nothing the menus can print says Dex
  const words = [...Object.values(PAGES).map((p) => p.label), ...PACKS.flatMap((p) => [p.label, p.blurb]), ...SAVED_TABS.map((t) => t.label)];
  assert.ok(words.every((w) => !/\bdex\b/i.test(w)), words.filter((w) => /\bdex\b/i.test(w)).join());
});

test("the bar has the same six tabs in the same order, three and three, at the addresses they always had", () => {
  assert.deepEqual(SAVED_TABS.map((t) => [t.label, savedHref(t)]), [
    ["History", "/saved"],
    ["Published", "/saved?view=published"],
    ["Bookmarks", "/saved?view=bookmarks"],
    ["My numbers", "/diary"],
    ["Index", "/almanac"],
    ["Cyphers", "/almanac?view=cyphers"],
  ]);
  assert.deepEqual(SAVED_TABS.map((t) => t.half), ["phrases", "phrases", "phrases", "numbers", "numbers", "numbers"]);
  assert.deepEqual(PUBLIC_TABS.map((t) => t.label), ["Index", "Cyphers"]);
});

test("each address opens on its own tab, and a word it does not know on the first", () => {
  for (const t of SAVED_TABS) assert.equal(savedTabOf(t.page, new URL(savedHref(t), "https://x.test").searchParams.get("view")), t.id);
  assert.equal(savedTabOf("/saved", "history"), "history");
  assert.equal(savedTabOf("/saved", "cyphers"), "history");
  assert.equal(savedTabOf("/almanac", "bookmarks"), "index");
  assert.equal(savedTabOf("/diary", "cyphers"), "numbers");
});

test("someone who is not signed in gets to the Index by the same door, and every other page has one door", () => {
  assert.equal(doorOf(PAGES.saved, true), "/almanac");
  assert.equal(doorOf(PAGES.saved, false), "/saved");
  for (const p of Object.values(PAGES)) if (p !== PAGES.saved) assert.equal(doorOf(p, true), p.href, p.label);
  // the bookmark is lit where that door leads, or it would look like a way to somewhere else
  assert.ok(pageIsHere(PAGES.saved, doorOf(PAGES.saved, true)));
});

test("logging in or joining from a tab comes back to that very tab", () => {
  for (const t of SAVED_TABS)
    for (const [way, page] of [[logInTo(t.id), "/login"], [joinFrom(t.id), "/signup"]]) {
      const to = new URL(way, "https://x.test");
      assert.equal(to.pathname, page);
      assert.equal(safeNext(to.searchParams.get("next")), savedHref(t), t.label);
    }
});

test("a big count is short enough for a phone's tab, and never says more than there are", () => {
  assert.deepEqual([0, 7, 128, 999, 1000, 1793, 9999, 12486, 999_999, 1_250_000].map(shortCount), ["0", "7", "128", "999", "1k", "1.7k", "9.9k", "12k", "999k", "1.2m"]);
  const worth = (s) => parseFloat(s) * ({ k: 1000, m: 1_000_000 }[s.at(-1)] ?? 1);
  for (let n = 1; n < 2_000_000; n = Math.ceil(n * 1.07)) {
    assert.ok(shortCount(n).length <= 4, `${n} is ${shortCount(n)}`);
    // (a hair for the way 1.1 is kept in a computer)
    assert.ok(worth(shortCount(n)) <= n + 1e-6 && worth(shortCount(n)) > n * 0.9, `${n} is ${shortCount(n)}`);
  }
});
