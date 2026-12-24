/**
 * What somebody pasted into the video store's box, read as a film: a
 * Wikipedia link, an IMDb link, or the film's plain name.
 *
 * Pure, so the page can answer while a person types and the server can read
 * the same text the same way. Nothing here is fetched and no address from
 * the text is ever kept: a Wikipedia link gives its language and its
 * article's title, an IMDb link gives its number, and lookup.ts builds its
 * own addresses from those.
 *
 * No imports, so scripts/movies/check-lookup.ts can run it with node as it is.
 */

export type FilmRef =
  /** A Wikipedia article: its language ("en", "de") and its title, with spaces. */
  | { kind: "wiki"; lang: string; title: string }
  /** An IMDb title number: "tt0096256". */
  | { kind: "imdb"; id: string }
  /** A name as somebody would say it, with the year when they gave one. */
  | { kind: "title"; title: string; year: number | null };

/** Longer than this is a page of text, not a link or a name. */
const MAX_TEXT = 2000;
const MAX_NAME = 150;

/**
 * Anything in the text that looks like a web address: with https://, or a
 * bare host with something after it ("en.wikipedia.org/wiki/They_Live").
 * Quotes, brackets < > and spaces end it; round brackets do not, because
 * film articles are full of them ("Red_Dawn_(2012_film)").
 */
const LINKS = /(?:\b[a-z][a-z0-9+.-]{0,30}:\/\/|(?<![\p{L}\p{N}@._%/=-])(?:[a-z0-9-]+\.)+[a-z]{2,24}(?::\d+)?(?=[/?#]))[^\s<>"“”«»`\\^{}|]*/giu;
/** The front of a link bitten off by a hurried copy: "ttps://en.wikipedia…", "https:/en.wikipedia…", "//en.wikipedia…". Mended only in front of the two sites we read. */
const BITTEN = /(?<=^|\s)(?:h?t?t?ps?)?:?\/{1,2}(?=(?:[a-z-]{1,20}\.){0,3}(?:wikipedia\.org|imdb\.com)\/)/gi;
/** Marks nobody sees: phones put them round a shared link, and web pages inside a long one. The joiners U+200C and U+200D are not here, because Persian and Hindi titles are spelled with them. */
const UNSEEN = /[\u00ad\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]+/g;

/** An address that is no web page, or no page of ours: a script, a file, a machine by its number, somebody's e-mail. Asked of one word at a time. */
const NO_PAGE = [
  /^(?:javascript|data|mailto|file|blob|about|tel|sms|view-source|vbscript):\S/i,
  /^(?:localhost|\d{1,3}(?:\.\d{1,3}){3}|\[[0-9a-f]*:[0-9a-f:.]*\])(?=[:/?#]|$)/i,
  /^[^\s@]+@[^\s@.]+\.[^\s@]+$/,
];
/** A host in any alphabet with something after it: "пример.рф/фильм", or "en.wikipediа.org/wiki/…" with one letter that is not what it looks like. */
const HOST_AND_MORE = /^(?:[\p{L}\p{N}-]+[.。．｡])+[\p{L}\p{N}-]{2,}[.。．｡]?(?::\d{2,5}(?=[/?#]|$)|\/|[?#](?=.))/u;
/** A bare site name with nothing after it ("netflix.com"): a link too, though not one to a film. */
const SITE =
  /^(?:[\p{L}\p{N}-]+\.)+(?:com|org|net|tv|io|co|uk|gov|edu|mil|int|app|info|biz|xyz|online|site|website|store|blog|dev|wiki|ru|de|fr|es|nl|pl|cn|jp|au|ca|eu|ch|cz|br|mx|kr|tw|hk|nz|gr|tr|ua|se|dk|рф|укр|бел|中国|中國|한국)$/iu;
/** The endings that are words too, in small letters only: "youtu.be" is a site, and "Let.It.Be" and "The.Lego.Movie" are names. */
const SITE_IN_SMALL = /^(?:[\p{L}\p{N}-]+\.)+(?:it|be|me|us|ai|page|link|movie|film)$/u;

/** A Wikipedia's language as it stands in front of its name: "de", "simple", "be-tarask", "zh-min-nan". A look-alike letter has become "xn--…" by the time it gets here, and is no language. */
export const isLang = (s: string) => s.length <= 12 && /^(?:simple|[a-z]{2,3}(?:-[a-z]{1,9}){0,2})$/.test(s);
/** Four editions answer to a country's name too, and only send a visitor on; lookup.ts follows nobody anywhere, so it asks the real one. */
const REAL_NAME: Record<string, string> = { jp: "ja", cz: "cs", dk: "da", nb: "no" };
const WIKIPEDIA = /^(?:([a-z-]+)\.)?wikipedia\.org$/;
const IMDB = /^(?:[a-z0-9-]+\.)*imdb\.com$/;
/** A title's page on IMDb, with or without a language folder ("/de/", "/es-es/") and whatever follows. */
const IMDB_PATH = /^\/{1,2}(?:[a-z]{2}(?:-[a-z]{2,4})?\/)?title\/(tt\d{7,10})(?![a-z0-9])/i;
/** An IMDb number on its own, or in the middle of a few words. */
const IMDB_ID = /(?<![\p{L}\p{N}])tt\d{7,10}(?![\p{L}\p{N}])/iu;
/** IMDb's numbers for other things, a person ("nm0000118") or a list, and a title's number that lost or gained figures: none of them a film's name. */
const OTHER_ID = /^(?:tt\d+|(?:nm|ls|co|ch|ev|ur|vi|rm)\d{5,})$/i;

/** Pages of Wikipedia that are not articles: a picture's page, a category, a talk page, a search. */
const NOT_ARTICLES =
  /^(?:(?:talk|user|user talk|wikipedia|wp|project|file|image|file talk|media|mediawiki|template|template talk|help|category|category talk|portal|draft|draft talk|module|timedtext|special)\s*:|main page$)/i;

/** The first year anybody could mean: the oldest films are from 1888. */
const FIRST_YEAR = 1888;
/** Films are announced a few years ahead of coming out. */
const YEARS_AHEAD = 6;

/**
 * The film somebody means, or null when the text is a link to anything that
 * is not a film's page on Wikipedia or IMDb (never read as a name), or is
 * nothing at all. Of several links the first good one wins, so a link
 * shared with its title or a note around it still works.
 */
export function parseFilmLink(text: string): FilmRef | null {
  if (typeof text !== "string" || text.length > MAX_TEXT) return null;
  const t = text
    .replace(UNSEEN, "")
    .replace(/[\u0000-\u001f\u007f\s]+/g, " ")
    .trim()
    .replace(BITTEN, "https://");
  // an address of this kind first in the text is all there is to it, whatever link it has inside
  if (!t || NO_PAGE[0].test(t)) return null;

  const links = [...t.matchAll(LINKS)];
  for (const m of links) {
    const ref = fromLink(m[0], m.index > 0 ? t[m.index - 1] : "", m[0].length === t.length);
    if (ref) return ref;
  }
  if (links.length || t.split(" ").some(isAddress)) return null;

  const id = IMDB_ID.exec(t);
  if (id) return { kind: "imdb", id: id[0].toLowerCase() };
  return OTHER_ID.test(t) ? null : fromName(t);
}

/**
 * Whether one word of the text is an address, of any site or of none, that
 * LINKS did not take for a link it could read. Word by word, so that a long
 * text costs no more than its length.
 */
function isAddress(word: string): boolean {
  const w = word.replace(/^[("'“‘«<{]+|[)"'”’»>},;!]+$/gu, "");
  if (w.includes("://") || /^www\.[\p{L}\p{N}]/iu.test(w) || HOST_AND_MORE.test(w) || NO_PAGE.some((r) => r.test(w))) return true;
  return w.split(/[^\p{L}\p{N}.-]+/u).some((part) => {
    const s = part.replace(/\.+$/, "");
    return SITE.test(s) || SITE_IN_SMALL.test(s);
  });
}

/** One link: `before` is the character it follows, `alone` is true when the link is all that was pasted. */
function fromLink(raw: string, before: string, alone: boolean): FilmRef | null {
  const link = trimLink(raw, before, alone);
  let u: URL;
  try {
    u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(link) ? link : `https://${link}`);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  // a name and password in front of the host is how a link is dressed up as another site's
  if (u.username || u.password || (u.port && u.port !== "80" && u.port !== "443")) return null;
  const host = u.hostname.toLowerCase().replace(/\.$/, "");

  if (IMDB.test(host)) {
    const id = IMDB_PATH.exec(u.pathname)?.[1];
    return id ? { kind: "imdb", id: id.toLowerCase() } : null;
  }

  // "www." and the mobile site's "m." say nothing about the language
  const w = WIKIPEDIA.exec(host.replace(/^www\./, "").replace(/(^|\.)m\.(?=wikipedia\.org$)/, "$1"));
  const lang = REAL_NAME[w?.[1] ?? ""] ?? w?.[1] ?? "en";
  if (!w || !isLang(lang)) return null;
  const title = articleTitle(u, lang);
  return title ? { kind: "wiki", lang, title } : null;
}

/**
 * The link without the punctuation of the sentence around it. A closing
 * bracket goes only when nothing inside the link opened it, and a full stop
 * stays when it belongs to the title ("Monsters,_Inc.", "R.I.P.D."). An
 * exclamation mark always stays: "Airplane" is the machine, "Airplane!" the
 * film.
 */
function trimLink(raw: string, before: string, alone: boolean): string {
  let s = raw;
  for (;;) {
    const c = s.at(-1) ?? "";
    if (/[,;:*]/.test(c)) s = s.slice(0, -1);
    else if (c === "." && !/(?:[._(/][\p{L}]|[_(/](?:Inc|Jr|Sr|Dr|Mr|Mrs|Vol|Co|Ltd|St|Bros|Pt))\.$/iu.test(s)) s = s.slice(0, -1);
    else if ((c === ")" || c === "]") && count(s, c) > count(s, c === ")" ? "(" : "[")) s = s.slice(0, -1);
    else if (/['’‘]/.test(c) && !alone && /['’‘]/.test(before)) s = s.slice(0, -1);
    else return s;
  }
}

const count = (s: string, c: string) => s.split(c).length - 1;

/** The article a Wikipedia address is for, with spaces: from /wiki/Title, or ?title=Title on the older address. */
function articleTitle(u: URL, lang: string): string | null {
  // Chinese, Serbian and a few others put the script in the folder: /zh-tw/Title, or /zh/Title for the text as it was written
  const folder = /^\/{1,2}([^/]+)\/(.+)$/.exec(u.pathname);
  const inPath = folder && (folder[1] === "wiki" || folder[1] === lang || folder[1].startsWith(`${lang}-`)) ? folder[2] : null;
  const asked = inPath !== null && !/^index\.php$/i.test(inPath) ? decode(inPath) : u.searchParams.get("title");
  if (!asked) return null;
  const title = titleOf(asked.replace(/\/+$/, ""));
  // marks no article's title can hold; "|" would also ask Wikipedia for two pages at once
  if (!title || title.length > 250 || /[<>[\]{}|\u0000-\u001f\ufffd]/.test(title) || NOT_ARTICLES.test(title)) return null;
  return title;
}

/** Percent encoding read back, leaving alone what is not encoding: "100%_Wolf" is a film. */
function decode(s: string): string {
  return s.replace(/(?:%[0-9a-f]{2})+/gi, (m) => {
    try {
      return decodeURIComponent(m);
    } catch {
      return m;
    }
  });
}

/**
 * A film's name, with the year when there is one at the end: "They Live
 * 1988", "They Live (1988)", "They Live, 1988", or an article's own title,
 * "Red Dawn (2012 film)". A name that is only a year ("1984", "2012") is
 * the name. "Wonder Woman 1984" cannot be told from a name and a year here;
 * lookup.ts tries it both ways.
 */
function fromName(text: string): FilmRef | null {
  let s = text
    .replace(/_/g, " ")
    // the page title a browser shares with a link, and IMDb's with its stars: "They Live (1988) ⭐ 7.2 | Action, Horror"
    .replace(/\s+[-–—|]\s+(?:[WV]i[kc]ip[eé]di|Википеди|IMDb).*$/iu, "")
    .replace(/\s*[⭐★].*$/u, "")
    .replace(/\s+/g, " ")
    .trim();
  s = unquote(s);
  let year: number | null = null;
  // "(2012 film)", "(film)", "(1988 American TV film)": the part Wikipedia adds to tell two apart; or "2012 film", "(2012) movie", as people say it
  const told =
    /^(.*\S)\s*\((?:(\d{4})\s+)?(?:[\p{L}-]+\s+){0,3}(?:film|movie|documentary|short)\)$/iu.exec(s) ?? /^(.*[^\s(]),?\s+\(?(\d{4})\)?\s+(?:film|movie)$/iu.exec(s);
  if (told) {
    s = told[1];
    year = asYear(told[2]);
  } else {
    const dated = /^(.*[\p{L}\p{N}!?.'’)"”*])(?:\s*[([]\s*(\d{4})\s*[)\]]|(?:\s*,\s*|\s+[-–—]\s+|\s+)(\d{4}))$/u.exec(s);
    const y = asYear(dated?.[2] ?? dated?.[3]);
    if (dated && y) {
      s = dated[1];
      year = y;
    }
  }
  s = unquote(s.trim());
  if (!/[\p{L}\p{N}]/u.test(s) || s.length > MAX_NAME) return null;
  return { kind: "title", title: s, year };
}

/** Quotation marks round the whole name, taken off. */
function unquote(s: string): string {
  const m = /^(["'“”‘’«])(.+)(["'“”‘’»])$/u.exec(s);
  return m && !/["“”«»]/.test(m[2]) ? m[2].trim() : s;
}

function asYear(s: string | undefined): number | null {
  const y = Number(s);
  return s && y >= FIRST_YEAR && y <= new Date().getFullYear() + YEARS_AHEAD ? y : null;
}

/** A title as it goes in an address: "Red Dawn (2012 film)" is "Red_Dawn_(2012_film)". */
export function slugOf(wikiTitle: string): string {
  return wikiTitle.trim().replace(/\s+/g, "_");
}

/** An address's title as it is read: "Red_Dawn_(2012_film)" is "Red Dawn (2012 film)". */
export function titleOf(slug: string): string {
  return slug.replace(/[_\s]+/g, " ").trim();
}
