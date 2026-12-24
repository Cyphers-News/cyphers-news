import type { LinkCard } from "@/lib/community/extras";
import { pageOn, recognise, sharedOn, SITE, siteOf, type Known, type Page } from "./known.ts";
import { plain, readPage, tweetWords } from "./page.ts";
import { LinkRefused, safeFetch } from "./safe-fetch.ts";

/*
 * Finding out what a link is, for its card on Sync. Server only.
 *
 * Only YouTube, X and Instagram are ever asked (known.ts says which of their
 * addresses count): about a video or a post through the site's own oEmbed
 * address, which is written here, and about a channel or a profile through
 * its page. A redirect that leaves the site is not followed.
 */

export type Look = { card: Omit<LinkCard, "picture">; /** Where its picture may be, the best first. */ pictures: string[] };
type Card = Look["card"];
type Reader = typeof safeFetch;

const NOTHING = { title: null, words: null, author: null, handle: null };
// a page on YouTube says what it is behind 800 KB of its own code
const HTML = { accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5", max: 1536 * 1024, over: "cut", want: (t: string) => /html/.test(t) } as const;

const ask = (at: string, url: string) => at + encodeURIComponent(url);
const OEMBED = {
  youtube: (u: string) => ask("https://www.youtube.com/oembed?format=json&url=", u),
  tweet: (u: string) => ask("https://publish.x.com/oembed?omit_script=1&dnt=1&hide_thread=1&url=", u),
};

/** The address a card is kept under when it can be told without asking anybody. */
export const keyOf = (url: URL): string | null => (recognise(url) ?? pageOn(url))?.url ?? null;

/** Look at an address (from tidyAddress). Throws LinkRefused with words fit to show. */
export async function lookAt(url: URL, read: Reader = safeFetch): Promise<Look> {
  const known = recognise(url);
  if (known) return lookAtKnown(known, read);
  const page = pageOn(url);
  if (page) return lookAtPage(page, read);
  if (!siteOf(url.hostname)) throw new LinkRefused("other");

  // an address out of Instagram's app sends a browser on to the post it stands for
  const shared = sharedOn(url);
  const end = shared ? (await read(shared, { ...HTML, ms: 8000, stopAt: (u) => recognise(u) !== null || siteOf(u.hostname) !== SITE.instagram })).url : null;
  const led = end ? recognise(end) : null;
  // still on Instagram, but at its page for logging in: which post it is we were not told
  if (led?.kind !== "instagram") throw new LinkRefused(end && siteOf(end.hostname) === SITE.instagram ? "share" : "which");
  return lookAtKnown(led, read);
}

/** An oEmbed answer: anybody's guess what is in it, so every part goes through plain(). */
type Said = Partial<Record<"title" | "author_name" | "author_url" | "thumbnail_url" | "html" | "url", unknown>>;

/** What a site says about one of its addresses: "none" when there is no such thing for everybody, "home" when it plays only there, null when the site has a bad moment. */
async function oembed(kind: keyof typeof OEMBED, url: string, read: Reader): Promise<Said | "none" | "home" | null> {
  const got = await read(OEMBED[kind](url), { accept: "application/json", max: 256 * 1024, over: "refuse", ms: 6000, stopAt: (u) => siteOf(u.hostname) !== SITE[kind] }).catch(() => null);
  if (kind === "youtube" && got?.status === 401) return "home";
  if (got && [400, 401, 403, 404, 410].includes(got.status)) return "none";
  try {
    const o: unknown = got?.status === 200 ? JSON.parse(got.body.toString("utf8")) : null;
    return typeof o === "object" ? o : null;
  } catch {
    return null;
  }
}

/** A video or a post. */
async function lookAtKnown(known: Known, read: Reader): Promise<Look> {
  const { kind, ref, url } = known;
  const card: Card = { ...known, site: SITE[kind], ...NOTHING };
  if (kind === "instagram") return instagram(card, read);

  const pictures = kind === "youtube" ? [`https://i.ytimg.com/vi/${ref}/maxresdefault.jpg`, `https://i.ytimg.com/vi/${ref}/hqdefault.jpg`] : [];
  const said = await oembed(kind, url, read);
  if (said === "none") throw new LinkRefused("closed");
  if (said === "home") {
    // there for everybody, but its maker lets it play on YouTube only: an ordinary card that leads to it
    const page = await pageOf(url, read);
    return { card: { ...card, kind: "page", ref: null, title: page?.title ?? null, words: page?.words ?? null }, pictures };
  }
  // without an answer the link still plays, it only has no words
  if (!said) return { card, pictures };

  card.author = plain(said.author_name, 120);
  if (kind === "youtube") {
    card.title = plain(said.title, 200);
    card.handle = nameIn(said.author_url, "@");
  } else {
    card.words = tweetWords(said.html);
    // the address says whose it is only when X says so: a made-up name in front of a post's number works too
    const real = typeof said.url === "string" && URL.canParse(said.url) ? recognise(new URL(said.url)) : null;
    if (real?.ref === ref) card.url = real.url;
    card.handle = nameIn(said.author_url);
  }
  return { card, pictures };
}

/** The member's name at the end of the address of their own page. */
function nameIn(address: unknown, sign = ""): string | null {
  if (typeof address !== "string") return null;
  try {
    const last = decodeURIComponent(new URL(address).pathname.split("/").filter(Boolean).pop() ?? "");
    return last.startsWith(sign) ? plain(last.slice(sign.length), 60) : null;
  } catch {
    return null;
  }
}

/** Instagram answers oEmbed only to those with a key, but its page mostly says whose post it is and what it says. */
async function instagram(card: Card, read: Reader): Promise<Look> {
  const page = await pageOf(card.url, read);
  // Somebody on Instagram: "the words under it"
  const [, who, words] = /^(.{1,120}?) on Instagram: ["“]([\s\S]*?)["”]?$/.exec(page?.title ?? "") ?? [];
  if (!who) return { card, pictures: [] };
  return { card: { ...card, title: plain(words, 200), author: plain(who, 120) }, pictures: page!.pictures };
}

/** A playlist, a channel or a profile. */
async function lookAtPage({ site, url, called }: Page, read: Reader): Promise<Look> {
  const card: Card = { url, kind: "page", ref: null, site, ...NOTHING, title: called };
  const list = url.includes("/playlist?");
  if (site === "X" || list) {
    const said = await oembed(list ? "youtube" : "tweet", url, read);
    if (said === "none" || said === "home") throw new LinkRefused("closed");
    if (!said) return { card, pictures: [] };
    if (list) return { card: { ...card, title: plain(said.title, 200) ?? called, author: plain(said.author_name, 120) }, pictures: typeof said.thumbnail_url === "string" ? [said.thumbnail_url] : [] };
    // of a profile X only says that it is there, and how its name is written
    const real = typeof said.url === "string" && URL.canParse(said.url) ? pageOn(new URL(said.url)) : null;
    return { card: real?.url.toLowerCase() === url.toLowerCase() ? { ...card, url: real.url, title: real.called } : card, pictures: [] };
  }

  const page = await pageOf(url, read);
  if (site === "YouTube") return { card: { ...card, title: page?.title ?? called, words: page?.words ?? null }, pictures: page?.pictures ?? [] };
  // Somebody (@name) • Instagram photos and videos. Without a name it is the page for logging in
  const who = /^(.+ \(@[^)]+\)) •/.exec(page?.title ?? "")?.[1];
  return { card: { ...card, title: who ?? called }, pictures: who ? page!.pictures : [] };
}

/** What a page of one of the sites says about itself, or null. */
async function pageOf(url: string, read: Reader) {
  const site = siteOf(new URL(url).hostname);
  const got = await read(url, { ...HTML, ms: 7000, stopAt: (u) => siteOf(u.hostname) !== site }).catch(() => null);
  // Instagram turns servers away in many ways, so there it says nothing about the page
  if (site === "YouTube" && (got?.status === 404 || got?.status === 410)) throw new LinkRefused("gone");
  // YouTube asks about cookies at an address of its own
  return got?.status === 200 && !got.url.hostname.startsWith("consent.") ? readPage(new TextDecoder().decode(got.body), got.url) : null;
}
