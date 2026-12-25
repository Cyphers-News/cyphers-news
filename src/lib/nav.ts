/**
 * The site's navigation, in one place. Every menu reads it: the Spine (the
 * rail down the left of every site page, and the drawer that pops out over
 * the calculator), the five tabs along the bottom of a phone, the top bar
 * and the calculator's drop-down bar, and the Legacy hub. A page is named
 * once, in PAGES; the lists below only say where each page shows.
 *
 * The six starterpacks (PACKS) are six ways of using Cyphers: Decoder
 * reads what is already out there (the news, films, dates), Legion (id "social") is the live
 * side (Livestream, Discover), Mystic is astrology, tarot, the Legacy
 * reports and gematria readings (it was called Esoteric), CCRU is the numogram, Encoder writes to
 * a number, and Researcher looks them up and learns the craft (the Index,
 * the Academy, and the calculator's Master Decoder game). The mode word by the logo (◆ Decoder) goes round them in
 * that order, and the Spine opens the pack that is on, the others folded
 * below it; a press on the open one folds it too. Each has its own light (it tints
 * the pack's heading and the glow of the page you are on, never the words):
 * Decoder lime, Mystic night blue, CCRU mint, Encoder cyan, Researcher
 * green (a true green, between Decoder's yellow-lime and CCRU's blue-mint),
 * Legion rose pink.
 * The Log, Sync, Saved, the calendar and Chat are in every pack (EVERY), a group the
 * rail opens and folds like a pack, and the top bar keeps them in its dock at
 * the right, Saved as a bookmark after the Log
 * (the order is in components/TopBar.tsx). Saved is one place with six tabs:
 * the phrases you keep, your number book and the Index,
 * whose pages keep their old addresses (components/nav/saved-tabs.ts), so the
 * bookmark stands for all of them (`also`). Someone who is not signed in keeps
 * nothing, so the same bookmark takes them to the Index, the part of it that is
 * open to everyone (`guest`). Researcher keeps the Index as a
 * page of its own as well. A few
 * pages are listed straight after another, in line with it (UNDER): your
 * profile and saved reports after the calculator, notifications after
 * Chat. Others live inside the
 * page they belong to, as its tabs, and light it in the rail (`also`): the
 * Movies, Music and Media desks in News, the Lodges in Sync, Insights in
 * Legacy, the identity encoder in Encrypt, the personal and brand gematria
 * reports in Gematria. The assistant tops the rail and Settings is pinned at
 * its foot (FOOT), with Membership and Privacy reached from it.
 */

export type PackId = "decoder" | "mystic" | "ccru" | "encoder" | "researcher" | "social";

/** The drawings in components/nav/NavIcon.tsx. */
export type IconName =
  | "calculator"
  | "news"
  | "movies"
  | "legion"
  | "dates"
  | "index"
  | "dex"
  | "bookmark"
  | "history"
  | "published"
  | "cryptogram"
  | "encrypt"
  | "team"
  | "live"
  | "discover"
  | "feed"
  | "lodges"
  | "messages"
  | "courses"
  | "sky"
  | "tarot"
  | "numogram"
  | "reports"
  | "ask"
  | "profile"
  | "bell"
  | "settings"
  | "gematria"
  | "timer"
  | "more"
  | "pack"
  | "page";

export type Page = {
  href: string;
  label: string;
  icon: IconName;
  /** Other paths the page stands for, besides its own and those under it. */
  also?: string[];
  /** Where it leads someone who is not signed in, when its own address is for members and part of it is not. */
  guest?: string;
  /** A page drawn by the calculator, not by the site: always a full load. */
  calc?: boolean;
};

export const PAGES = {
  calculator: { href: "/", label: "Calculator", icon: "calculator", calc: true },
  news: { href: "/decode", label: "News", icon: "news", also: ["/movies", "/music", "/media"] },
  movies: { href: "/movies", label: "Movies", icon: "news" },
  /** The Decoder's own Movies page: the open-air video store (the Movies desk in News stays where it is). */
  movieStore: { href: "/video-store", label: "Movies", icon: "movies" },
  music: { href: "/music", label: "Music", icon: "news" },
  media: { href: "/media", label: "Media", icon: "news" },
  // the Log of finds (it was the Legion page; /legion forwards here, and the Social pack took the name Legion)
  legion: { href: "/log", label: "Log", icon: "legion", also: ["/leaders"] },
  dates: { href: "/dates", label: "Dates", icon: "dates" },
  index: { href: "/almanac", label: "Index", icon: "index" },
  /** Everything you keep, and the Index, behind one bookmark: six tabs over three addresses (components/nav/saved-tabs.ts). */
  saved: { href: "/saved", label: "Saved", icon: "bookmark", also: ["/diary", "/almanac"], guest: "/almanac" },
  /** Your private number book, a tab of Saved: the numbers you have seen and the ones you have caught (it was the Dex). */
  diary: { href: "/diary", label: "My numbers", icon: "dex" },
  cryptogram: { href: "/cryptogram", label: "Cryptogram", icon: "cryptogram" },
  encrypt: { href: "/encrypt", label: "Encrypt", icon: "encrypt", also: ["/identity-encoder"] },
  team: { href: "/team", label: "Team", icon: "team" },
  livestream: { href: "/livestream", label: "Livestream", icon: "live" },
  discover: { href: "/discover", label: "Discover", icon: "discover" },
  sync: { href: "/sync", label: "Sync", icon: "feed", also: ["/lodges"] },
  lodges: { href: "/lodges", label: "Lodges", icon: "lodges" },
  messages: { href: "/chat", label: "Chat", icon: "messages" },
  /** The member's year as a calendar: key days, notes and plans. Its icon sits in the top bar's dock, left of Chat; /year-ahead was its old address. */
  calendar: { href: "/calendar", label: "Calendar", icon: "dates", also: ["/year-ahead"] },
  academy: { href: "/academy", label: "Academy", icon: "courses" },
  /** The calculator's own sixty-second game, a tool of the calculator's page rather than a page: opened in place over the calculator, or the calculator loads with it open. */
  masterDecoder: { href: "/?open=masterdecoder", label: "Master Decoder", icon: "timer", calc: true },
  astrology: { href: "/astrology", label: "Astrology", icon: "sky", also: ["/tropical-chart", "/sidereal-chart", "/transits", "/reports", "/love-and-friendship", "/career-and-business", "/compatibility"] },
  tarot: { href: "/tarot", label: "Tarot", icon: "tarot" },
  numogram: { href: "/numogram", label: "Numogram", icon: "numogram" },
  legacy: {
    href: "/legacy",
    label: "Legacy",
    icon: "reports",
    also: ["/love-and-friendship", "/career-and-business", "/compatibility", "/reiki", "/insights"],
  },
  /** Mystic's gematria readings: a page of its own with the personal and the brand report as its tabs. */
  gematria: { href: "/gematria", label: "Gematria", icon: "gematria", also: ["/personal-gematria", "/brand-gematria"] },

  assistant: { href: "/assistant", label: "Assistant", icon: "ask" },
  profile: { href: "/profile", label: "Profile", icon: "profile" },
  notifications: { href: "/notifications", label: "Notifications", icon: "bell" },
  // a shortcut under the calculator to Legacy's Reports, where every saved reading is (the old /saved-reports forwards there)
  savedReports: { href: "/legacy/reports", label: "Saved Reports", icon: "page" },
  insights: { href: "/insights", label: "Insights", icon: "page" },
  personalGematria: { href: "/personal-gematria", label: "Personal gematria", icon: "page" },
  brandGematria: { href: "/brand-gematria", label: "Brand gematria", icon: "page" },
  identityEncoder: { href: "/identity-encoder", label: "Identity encoder", icon: "page" },
  tropical: { href: "/tropical-chart", label: "Tropical chart", icon: "page" },
  sidereal: { href: "/sidereal-chart", label: "Sidereal chart", icon: "page" },
  transits: { href: "/transits", label: "Transits", icon: "page" },
  love: { href: "/love-and-friendship", label: "Readings by topic", icon: "page" },
  career: { href: "/career-and-business", label: "Career and business", icon: "page" },
  compatibility: { href: "/compatibility", label: "Compatibility", icon: "page" },
  // the Akashic Records are Legacy's own page now; /akashic-records forwards
  akashic: { href: "/legacy", label: "Akashic Records", icon: "page" },
  reiki: { href: "/reiki", label: "Reiki", icon: "page" },
  privacy: { href: "/privacy", label: "Privacy and data", icon: "page" },
  membership: { href: "/membership", label: "Membership", icon: "page" },
  settings: { href: "/settings", label: "Settings", icon: "settings", also: ["/membership", "/privacy"] },
  about: { href: "/about", label: "About", icon: "page" },
} satisfies Record<string, Page>;

export type PageKey = keyof typeof PAGES;

export type Pack = {
  id: PackId;
  label: string;
  /** The pack's light: its heading and the glow of its pages. */
  light: string;
  /** The dot beside the heading. */
  dot: string;
  blurb: string;
  pages: Page[];
};

/** In the order the mode word goes round them. Sync (with the Lodges) is in every pack, not Legion; the News desks are tabs of News. */
export const PACKS: Pack[] = [
  { id: "decoder", label: "Decoder", light: "#a2ff57", dot: "#a2ff57", blurb: "Read the numbers in the news and in dates, and the propaganda in films", pages: [PAGES.news, PAGES.movieStore, PAGES.dates] },
  // named Legion; its id stays "social", so a mode kept in a browser still finds it
  { id: "social", label: "Legion", light: "#ff8fc8", dot: "#ff5fae", blurb: "Go live on the Cyphers channel, and find what members are making", pages: [PAGES.livestream, PAGES.discover] },
  { id: "mystic", label: "Mystic", light: "#a9c2ff", dot: "#7fa8ff", blurb: "Astrology, tarot, your soul's Legacy and gematria readings", pages: [PAGES.astrology, PAGES.tarot, PAGES.legacy, PAGES.gematria] },
  { id: "ccru", label: "CCRU", light: "#8dffd2", dot: "#3dffb0", blurb: "The numogram and its currents", pages: [PAGES.numogram] },
  { id: "encoder", label: "Encoder", light: "#7fe7ff", dot: "#36d9ff", blurb: "Make cyphers, write to a number, work as a team", pages: [PAGES.cryptogram, PAGES.encrypt, PAGES.team] },
  { id: "researcher", label: "Researcher", light: "#7dff8a", dot: "#41f55c", blurb: "Look numbers up in the Index, learn the craft in the Academy, race the clock in the Master Decoder", pages: [PAGES.index, PAGES.academy, PAGES.masterDecoder] },
];

/** A pack's old name, still in a returning visitor's browser: read as the pack it became. */
export const RENAMED_PACKS: Record<string, PackId> = { esoteric: "mystic" };

export const PACK_IDS: PackId[] = PACKS.map((p) => p.id);

export function isPack(s: unknown): s is PackId {
  return typeof s === "string" && (PACK_IDS as string[]).includes(s);
}

export function packOf(id: PackId): Pack {
  return PACKS.find((p) => p.id === id) ?? PACKS[0];
}

/** In every pack: the rail lists them under the packs, whichever is on, in a group that opens and folds like a pack. */
export const EVERY: Page[] = [PAGES.legion, PAGES.sync, PAGES.saved, PAGES.calendar, PAGES.messages];

/** Pages the rail lists straight after another, in line with it: your own pages after the calculator, notifications after Chat. */
const UNDER: Record<string, Page[]> = {
  [PAGES.calculator.href]: [PAGES.profile, PAGES.savedReports],
  [PAGES.messages.href]: [PAGES.notifications],
};

/** The pages listed with `p` in the rail (none for most). */
export function underOf(p: Page): Page[] {
  return UNDER[p.href] ?? [];
}

/** Every page in the group in every pack, those under them included. */
export const EVERY_ALL: Page[] = EVERY.flatMap((p) => [p, ...underOf(p)]);

/** The rail's first page, above the packs. */
export const HOME: Page = PAGES.calculator;

export type PageGroup = { title: string; pages: Page[] };

/** Pinned at the foot of the rail, never scrolled away: Settings, as big as a door gets, and About beside it. Membership and Privacy are in Settings. */
export const FOOT = { settings: PAGES.settings, about: PAGES.about };

/** The rail's first door, above the calculator. */
export const ASK: Page = PAGES.assistant;

/** A phone's five tabs: the calculator, the pack that is on, the Log, Sync, and Me (Settings first, then your own pages, Saved, the calendar and Chat). */
export type PhoneTab = { id: "calc" | "pack" | "legion" | "sync" | "me"; label: string; icon: IconName; page?: Page };
export const PHONE_TABS: PhoneTab[] = [
  { id: "calc", label: "Calc", icon: "calculator", page: PAGES.calculator },
  { id: "pack", label: "Pack", icon: "pack" },
  { id: "legion", label: "Log", icon: "legion", page: PAGES.legion },
  { id: "sync", label: "Sync", icon: "feed", page: PAGES.sync },
  { id: "me", label: "Me", icon: "profile" },
];

/** Me on a phone: what is in every pack but has no tab of its own, with what sits under it. */
export const ME_PAGES: Page[] = EVERY_ALL.filter((p) => p !== PAGES.legion && p !== PAGES.sync);

/** Me on a phone: your own pages, which sit under the calculator in the rail (the calculator's tab goes straight to it). */
export const MY_PAGES: Page[] = underOf(HOME);

/** Legacy › Reports: where each kind of reading is made (components/legacy/ReportsShelf.tsx). The Akashic Records are Legacy's own page, above it. */
export const LEGACY_GROUPS: PageGroup[] = [
  { title: "Astrology", pages: [PAGES.astrology, PAGES.love, PAGES.compatibility, PAGES.transits, PAGES.calendar] },
  { title: "Tarot and gematria", pages: [PAGES.tarot, PAGES.personalGematria, PAGES.brandGematria] },
  { title: "Soul", pages: [PAGES.reiki, PAGES.insights] },
];

function under(pathname: string, base: string): boolean {
  if (base === "/") return pathname === "/";
  return pathname === base || pathname.startsWith(base + "/");
}

/** True when the page at `pathname` is this one: its own address, anything under it, or one it also stands for. */
export function pageIsHere(p: Page, pathname: string): boolean {
  return under(pathname, p.href) || (p.also ?? []).some((a) => under(pathname, a));
}

/** Where a menu's door to this page leads, for a member and for someone who is signed out. */
export function doorOf(p: Page, signedOut: boolean): string {
  return (signedOut && p.guest) || p.href;
}

/** True when the pack carries the page at `pathname`, itself or as one of the pages in every pack. */
export function packCarries(id: PackId, pathname: string): boolean {
  return packOf(id).pages.some((p) => pageIsHere(p, pathname)) || EVERY_ALL.some((p) => pageIsHere(p, pathname));
}

/** The pack to show on a page: the one that is on when it carries the page (or the page is in none), else the first that does. */
export function packFor(pathname: string, current: PackId): PackId {
  if (packCarries(current, pathname)) return current;
  return PACKS.find((p) => p.pages.some((q) => pageIsHere(q, pathname)))?.id ?? current;
}

/**
 * The phone tab lit on the page at `pathname`, with the pack that is on. What
 * is in every pack lights Me, where a phone lists it; only the Index is a
 * pack's own page as well, and lights the pack's tab while Researcher is on.
 */
export function phoneTabOf(pathname: string, pack?: PackId): PhoneTab["id"] | null {
  if (pathname === "/") return "calc";
  if (pageIsHere(PAGES.legion, pathname)) return "legion";
  if (pageIsHere(PAGES.sync, pathname)) return "sync";
  if (pack && packOf(pack).pages.some((p) => pageIsHere(p, pathname))) return "pack";
  if (ME_PAGES.some((p) => pageIsHere(p, pathname))) return "me";
  if (PACKS.some((p) => p.pages.some((q) => pageIsHere(q, pathname)))) return "pack";
  if ([...MY_PAGES, FOOT.settings, FOOT.about, ASK].some((p) => pageIsHere(p, pathname))) return "me";
  return null;
}
