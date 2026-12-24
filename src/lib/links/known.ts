import type { LinkKind } from "@/lib/community/extras";

/*
 * The three sites whose links can be shared on Sync: YouTube, X and
 * Instagram. Every other address is refused: by the post box before anybody
 * is asked, by the site's server before it asks anybody (look.ts), and by the
 * database, which takes no card for anything else (link_cards_sites in
 * 20261224120000).
 *
 * What an address leads to is read out of it, and a clean address is made
 * from that. So nothing gets by that these sites only use to send people on
 * to somewhere else (youtube.com/redirect, l.instagram.com), nor the bits
 * that say who shared it with whom.
 *
 * No imports from the app but types: the post box loads it, and so does
 * tests/security/links.test.ts.
 */

/** A video or a post: it can play in place. */
export type Known = { kind: Exclude<LinkKind, "page">; ref: string; url: string };

/** What each site is called on a card. */
export const SITE = { youtube: "YouTube", tweet: "X", instagram: "Instagram" } as const satisfies Record<Known["kind"], string>;
export type Site = (typeof SITE)[Known["kind"]];

/** A playlist, a channel, a profile: an ordinary card leads to it. `called` is its title until its site says more. */
export type Page = { site: Site; url: string; called: string };

export const ONLY = "Only YouTube, X and Instagram links can be shared here.";
export const WHICH = "Only a video, post, playlist, channel or profile can be shared here.";

const NAMES: [Site, RegExp][] = [
  ["YouTube", /(?:^|\.)(?:youtube|youtube-nocookie)\.com$|(?:^|\.)youtu\.be$/],
  ["X", /(?:^|\.)(?:x|twitter)\.com$/],
  ["Instagram", /(?:^|\.)instagram\.com$/],
];

/** Whose address it is, whichever part of the site it is on; null for any other site. */
export function siteOf(host: string): Site | null {
  return NAMES.find(([, name]) => name.test(host))?.[0] ?? null;
}

/** Why an address can't be shared, in words fit to show; null when it can. */
export function whyNot(u: URL): string | null {
  if (!siteOf(u.hostname)) return ONLY;
  return recognise(u) || pageOn(u) || sharedOn(u) ? null : WHICH;
}

const YOUTUBE = /^(?:(?:www|m|music)\.)?youtube(?:-nocookie)?\.com$/;
const YOUTU_BE = /^(?:www\.)?youtu\.be$/;
const X = /^(?:(?:www|mobile|m)\.)?(?:x|twitter)\.com$/;
const INSTAGRAM = /^(?:(?:www|m)\.)?instagram\.com$/;

/** Pages of the sites themselves that stand where a member's name does. */
const X_OWN = /^(?:i|home|explore|search|settings|messages|notifications|intent|share|compose|login|logout|signup|tos|privacy|hashtag|jobs|account|oauth|download)$/i;
const INSTAGRAM_OWN = /^(?:p|reels?|tv|s|share|explore|accounts?|direct|stories|about|legal|developers?|web|challenge|oauth|api|emails?|archive|create|press|privacy|terms|directory)$/i;
/** Dots only between the rest: a name that is nothing but dots would lead to another page. */
const INSTAGRAM_NAME = /^[A-Za-z0-9_](?:[A-Za-z0-9._]{0,28}[A-Za-z0-9_])?$/;

const parts = (u: URL) => u.pathname.split("/").filter(Boolean);

/** The video or post an address leads to. Its ref has the shape link_cards_ref (20261223210000) holds it to. */
export function recognise(u: URL): Known | null {
  const host = u.hostname;
  const path = parts(u);
  const [a = "", b = ""] = path;

  const near = YOUTU_BE.test(host);
  if (near || YOUTUBE.test(host)) {
    const short = !near && a === "shorts";
    const said = near ? a : a === "watch" && path.length === 1 ? (u.searchParams.get("v") ?? "") : ["shorts", "live", "embed", "v", "e"].includes(a) ? b : "";
    // a time put on by hand often comes with the wrong sign: youtu.be/…&t=42, watch?v=…?t=42
    const id = said.split(/[?&]/)[0];
    // two words stand where a video's name does, and one of them is as long
    if (!/^[A-Za-z0-9_-]{11}$/.test(id) || id === "videoseries" || id === "live_stream") return null;
    // a Short keeps its own address: it stands upright
    return { kind: "youtube", ref: id, url: short ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}` };
  }

  if (X.test(host)) {
    // /name/status/1, /i/status/1, /i/web/status/1, with /photo/1 or /video/1 behind it
    const at = a === "i" && b === "web" ? 2 : 1;
    const id = path[at + 1] ?? "";
    if (!/^status(?:es)?$/.test(path[at] ?? "") || !/^[0-9]{1,20}$/.test(id)) return null;
    const who = a !== "i" && /^[A-Za-z0-9_]{1,20}$/.test(a) ? a : "i";
    return { kind: "tweet", ref: id, url: `https://x.com/${who}/status/${id}` };
  }

  if (INSTAGRAM.test(host)) {
    // /p/x, /reel/x, and the newer /name/p/x; what stands behind /share/p/ is not the post's own code
    const at = /^(?:p|reels?|tv)$/.test(a) ? 0 : 1;
    const what = path[at] ?? "";
    const code = path[at + 1] ?? "";
    if ((at && (!INSTAGRAM_NAME.test(a) || INSTAGRAM_OWN.test(a))) || !/^(?:p|reels?|tv)$/.test(what) || !/^[A-Za-z0-9_-]{5,20}$/.test(code)) return null;
    // /reels/audio/1 is the page of a sound
    if (code === "audio") return null;
    const ref = `${what.startsWith("reel") ? "reel" : "p"}/${code}`;
    return { kind: "instagram", ref, url: `https://www.instagram.com/${ref}/` };
  }
  return null;
}

/** A channel's name as it stands in an address, in whatever letters. Nothing in it can end the address or lead it elsewhere. */
function nameOf(part: string): string | null {
  try {
    const name = decodeURIComponent(part);
    // written out it has to fit link_cards_url (20261223210000)
    return /^[\p{L}\p{M}\p{N}_.·-]+$/u.test(name) && encodeURIComponent(name).length <= 450 ? name : null;
  } catch {
    return null;
  }
}

/** The other pages of the three sites worth sharing. */
export function pageOn(u: URL): Page | null {
  const path = parts(u);
  const [a = "", b = ""] = path;

  if (YOUTUBE.test(u.hostname)) {
    const page = (rest: string, called: string): Page => ({ site: "YouTube", url: `https://www.youtube.com/${rest}`, called });
    const list = a === "playlist" || (a === "embed" && b === "videoseries") ? (u.searchParams.get("list") ?? "") : "";
    if (/^[A-Za-z0-9_-]{10,80}$/.test(list)) return page(`playlist?list=${list}`, "A playlist on YouTube");
    if (a === "channel") return /^UC[A-Za-z0-9_-]{22}$/.test(b) ? page(`channel/${b}`, "A channel on YouTube") : null;
    if (a === "clip" || a === "post") return /^Ug[A-Za-z0-9_-]{10,80}$/.test(b) ? page(`${a}/${b}`, `A ${a} on YouTube`) : null;
    // /@name, and the older /c/name and /user/name; what comes behind is a part of the channel
    const old = a === "c" || a === "user";
    const name = nameOf(old ? b : (/^(?:@|%40)(.+)$/i.exec(a)?.[1] ?? ""));
    if (!name) return null;
    return old ? page(`${a}/${encodeURIComponent(name)}`, "A channel on YouTube") : page(`@${encodeURIComponent(name)}`, `@${name}`);
  }

  // some write the @ in an address too
  const who = a.replace(/^(?:@|%40)/i, "");
  // behind a name only the parts of the same page: anything else was meant for something no card can show
  if (X.test(u.hostname) && /^[A-Za-z0-9_]{1,15}$/.test(who) && !X_OWN.test(who) && (path.length === 1 || /^(?:with_replies|media|highlights|articles)$/.test(b)))
    return { site: "X", url: `https://x.com/${who}`, called: `@${who}` };
  if (INSTAGRAM.test(u.hostname) && INSTAGRAM_NAME.test(who) && !INSTAGRAM_OWN.test(who) && (path.length === 1 || /^(?:reels|tagged|profilecard)$/.test(b)))
    return { site: "Instagram", url: `https://www.instagram.com/${who.toLowerCase()}/`, called: `@${who.toLowerCase()}` };
  return null;
}

/** The address Instagram's app sometimes hands out for a post: only Instagram knows which one it leads to. */
export function sharedOn(u: URL): string | null {
  const at = INSTAGRAM.test(u.hostname) ? /^\/share\/((?:p\/|reel\/)?[A-Za-z0-9_-]{5,40})\/?$/.exec(u.pathname) : null;
  return at && `https://www.instagram.com/share/${at[1]}`;
}
