import { isBanned } from "@/lib/news/banned";

/**
 * On this day, for Dates: what happened on a day of the year, from
 * Wikipedia's On this day feed, with pictures from Wikimedia Commons.
 *
 * Read on the server and kept a day a date in this process's memory (and by
 * the CDN, through the route's cache header), so Wikipedia is asked about
 * each date at most once a day an instance. Wikipedia asks automated readers
 * to say who they are: the site's own name and address go in the User-Agent,
 * as they do for the news feeds (lib/news/headlines.ts). Adding a contact
 * address there raises the feed's rate limit.
 *
 * Pictures: only files that live on Wikimedia Commons and that Commons gives
 * a free licence. Wikipedia's own non-free files (posters, logos, news
 * photos used under fair use) are kept on the English Wikipedia, not on
 * Commons, so they come back missing from Commons and are dropped; anything
 * Commons marks non-free is dropped too. Every picture carries its author,
 * its licence and the page it came from, and is shown with them.
 *
 * Stories that carry a word from the banned list (lib/news/banned.ts: no
 * stories about children) are left out, as they are on News.
 * Only the day's biggest stories are kept: each of the editors' picks and
 * the day's events is weighed by how many people read its own article in
 * the last 30 days (Wikipedia's page views, asked fifty titles at a time),
 * not the article it is filed under ("World War II:" before the battle) and
 * not a person's own page; the editors' picks count a little more. The
 * cards are the three biggest, and More only what comes near them. Without
 * the page views, the editors' picks alone, in their own order.
 */

export type HappeningKind = "selected" | "event" | "birth" | "death";

export type Picture = {
  /** The picture, about 960 pixels wide (Commons' own thumbnail). */
  src: string;
  width: number;
  height: number;
  /** The file's page on Commons, where its author and licence are set out. */
  page: string;
  author: string;
  licence: string;
  licenceUrl: string | null;
};

export type Happening = {
  kind: HappeningKind;
  year: number;
  text: string;
  /** The Wikipedia article it links to first. */
  link: { title: string; url: string } | null;
  picture: Picture | null;
};

export type OnThisDay = {
  month: number;
  day: number;
  /** The day's three biggest stories, with pictures where there are free ones. */
  cards: Happening[];
  /** The day's other big stories, words only: none that are small beside the cards. */
  more: Happening[];
  /** Every free picture of the day, the cards' first: for the export card's choice and collage. */
  pictures: { picture: Picture; year: number; text: string }[];
};

const UA = "Mozilla/5.0 (compatible; CyphersNews/1.0; +https://github.com/Cyphers-News/cyphers-news)";
const TIMEOUT = 10_000;
const KEEP = 24 * 60 * 60 * 1000;
/** A failed read is tried again sooner. */
const KEEP_FAILED = 10 * 60 * 1000;

/** The day keeps to history: the last few years' news is left out. */
const RECENT_YEARS = 10;
const MORE = 6;
/** How far back the page views go, in days (Wikipedia gives up to 60). */
const FAME_DAYS = 30;
/** More keeps a story read at least this share as much as the biggest one. */
const BIG_SHARE = 0.4;
const PICTURES = 12;

type FeedPage = {
  title?: string;
  titles?: { normalized?: string };
  /** Wikidata's short description: "1773 American political protest", "English writer (1866–1943)". */
  description?: string;
  content_urls?: { desktop?: { page?: string } };
  originalimage?: { source?: string };
};
type FeedItem = { text?: string; year?: number; pages?: FeedPage[] };
type Feed = Partial<Record<"selected" | "events" | "births" | "deaths", FeedItem[]>>;

type CommonsPage = {
  title: string;
  missing?: boolean;
  imageinfo?: {
    thumburl?: string;
    thumbwidth?: number;
    thumbheight?: number;
    descriptionurl?: string;
    extmetadata?: Record<string, { value?: string } | undefined>;
  }[];
};

type ViewsReply = {
  query?: {
    normalized?: { from: string; to: string }[];
    pages?: { title: string; pageviews?: Record<string, number | null> }[];
  };
};

const cached = new Map<string, { until: number; day: OnThisDay | null }>();
const pending = new Map<string, Promise<OnThisDay | null>>();

/** A real day of the year: February 29 counts. */
export function isDayOfYear(month: number, day: number): boolean {
  if (!Number.isInteger(month) || !Number.isInteger(day) || month < 1 || month > 12 || day < 1) return false;
  return day <= [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
}

/** The day's history, or null when Wikipedia could not be read. */
export async function onThisDay(month: number, day: number): Promise<OnThisDay | null> {
  const key = `${month}-${day}`;
  const kept = cached.get(key);
  if (kept && kept.until > Date.now()) return kept.day;
  const running = pending.get(key);
  if (running) return running;
  const job = read(month, day)
    .catch(() => null)
    .then((d) => {
      if (cached.size > 400) cached.clear();
      cached.set(key, { until: Date.now() + (d ? KEEP : KEEP_FAILED), day: d });
      return d;
    })
    .finally(() => pending.delete(key));
  pending.set(key, job);
  return job;
}

async function read(month: number, day: number): Promise<OnThisDay> {
  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  const res = await fetch(`https://en.wikipedia.org/api/rest_v1/feed/onthisday/all/${mm}/${dd}`, {
    headers: { "user-agent": UA, accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!res.ok) throw new Error(`Wikipedia: ${res.status}`);
  const feed = (await res.json()) as Feed;

  const items: (FeedItem & { kind: HappeningKind })[] = [
    ...(feed.selected ?? []).map((x) => ({ ...x, kind: "selected" as const })),
    ...(feed.events ?? []).map((x) => ({ ...x, kind: "event" as const })),
    ...(feed.deaths ?? []).map((x) => ({ ...x, kind: "death" as const })),
    ...(feed.births ?? []).map((x) => ({ ...x, kind: "birth" as const })),
  ].filter((x) => typeof x.text === "string" && x.text.trim() !== "" && typeof x.year === "number" && !isBanned(x.text));

  // the pictures worth asking Commons about: on Commons, from the first article of each story, in the feed's order
  const files: string[] = [];
  for (const it of items) {
    const f = commonsFile(it.pages?.[0]?.originalimage?.source);
    if (f && !files.includes(f)) files.push(f);
    if (files.length >= 50) break;
  }
  const free = await freePictures(files);

  const seen = new Set<string>();
  const happenings: Happening[] = [];
  const from = new Map<Happening, FeedItem & { kind: HappeningKind }>();
  for (const it of items) {
    const text = it.text!.trim();
    // the same story is often in both the editors' picks and the events
    const id = `${it.year}:${text.slice(0, 60)}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const p = it.pages?.[0];
    const file = commonsFile(p?.originalimage?.source);
    const url = p?.content_urls?.desktop?.page;
    const h: Happening = {
      kind: it.kind,
      year: it.year!,
      text,
      link: p && url && /^https:\/\/en\.wikipedia\.org\//.test(url) ? { title: p.titles?.normalized ?? p.title ?? "", url } : null,
      picture: (file && free.get(file)) || null,
    };
    happenings.push(h);
    from.set(h, it);
  }

  // history only (no births or deaths, nothing from the last few years), biggest first
  const before = new Date().getFullYear() - RECENT_YEARS;
  const pool = happenings.filter((h) => (h.kind === "selected" || h.kind === "event") && h.year <= before);
  const views = await readers([...new Set(pool.flatMap((h) => (from.get(h)?.pages ?? []).map(pageTitle).filter(Boolean)))]);
  const ranked = views ? biggest(pool, from, views) : pool.filter((h) => h.kind === "selected").map((h) => ({ h, size: 1 }));
  const cards = pickCards(ranked);
  const inCards = new Set(cards);
  const top = ranked[0]?.size ?? 0;
  const more = ranked
    .filter((r) => !inCards.has(r.h) && r.size >= top * BIG_SHARE)
    .slice(0, MORE)
    .map((r) => r.h);
  const pictures: OnThisDay["pictures"] = [];
  for (const h of [...cards, ...happenings]) {
    if (!h.picture || pictures.some((x) => x.picture.src === h.picture!.src)) continue;
    pictures.push({ picture: h.picture, year: h.year, text: h.text });
    if (pictures.length >= PICTURES) break;
  }
  return { month, day, cards, more, pictures };
}

/** A feed page's title as Wikipedia writes it ("Boston Tea Party"). */
function pageTitle(p: FeedPage): string {
  return p.titles?.normalized ?? (p.title ?? "").replace(/_/g, " ");
}

/** Wikipedia's page views of the articles over the last FAME_DAYS days, by title; null when they could not all be read. */
async function readers(titles: string[]): Promise<Map<string, number> | null> {
  const out = new Map<string, number>();
  const chunks: string[][] = [];
  for (let i = 0; i < titles.length; i += 50) chunks.push(titles.slice(i, i + 50));
  try {
    await Promise.all(
      chunks.map(async (chunk) => {
        const q = new URLSearchParams({ action: "query", prop: "pageviews", titles: chunk.join("|"), pvipdays: String(FAME_DAYS), format: "json", formatversion: "2" });
        const res = await fetch(`https://en.wikipedia.org/w/api.php?${q}`, {
          headers: { "user-agent": UA, accept: "application/json" },
          cache: "no-store",
          signal: AbortSignal.timeout(TIMEOUT),
        });
        if (!res.ok) throw new Error(`Wikipedia page views: ${res.status}`);
        const data = (await res.json()) as ViewsReply;
        const back = new Map((data.query?.normalized ?? []).map((n) => [n.to, n.from]));
        for (const pg of data.query?.pages ?? []) {
          const total = Object.values(pg.pageviews ?? {}).reduce<number>((sum, v) => sum + (v ?? 0), 0);
          out.set(back.get(pg.title) ?? pg.title, total);
        }
      }),
    );
  } catch {
    return null;
  }
  return out;
}

/** Two names for the same war, so the one it is filed under is known by either. */
const ALIAS: Record<string, string> = { "first world war": "world war i", "second world war": "world war ii" };
const known = (s: string) => {
  // Wikipedia writes "World War\u00a0I" with a no-break space
  const n = s.replace(/\s+/g, " ").trim().toLowerCase();
  return ALIAS[n] ?? n;
};
/** A person's short description: their years, "(1866–1943)", "(born 1946)", or their office, "King of England from 1189 to 1199". */
const PERSON =
  /\((c\. ?)?\d{1,4}( BC)?\s*[–-]\s*(c\. ?)?\d{1,4}( BC)?\)|\(born \d{3,4}\)|^(\w+ )?(king|queen|emperor|empress|sultan|tsar|czar|pope|president|prime minister|chancellor|dictator|leader|monarch|ruler|duke|duchess|prince|princess|general|admiral)\b/i;

/**
 * The stories, biggest first, the same story once (the editors' telling
 * kept, when both have it). How big: the readers of the story's own
 * article, the one whose title or description carries the story's year,
 * leaving out the article it is filed under and anyone's own page; with
 * none, the two most read of its articles together, at a fifth, so a
 * famous name in a small story does not carry it. An editors' pick counts
 * a quarter more.
 */
function biggest(pool: Happening[], from: Map<Happening, FeedItem>, views: Map<string, number>): { h: Happening; size: number }[] {
  const scored = pool.map((h) => {
    const it = from.get(h);
    const filed = h.text.includes(": ") ? known(h.text.split(": ")[0]) : null;
    const pages = (it?.pages ?? []).filter((p) => pageTitle(p) && known(pageTitle(p)) !== filed);
    const year = new RegExp(`(?<!\\d)${h.year}(?!\\d)`);
    let own = 0;
    for (const p of pages) {
      const t = pageTitle(p);
      const d = p.description ?? "";
      if (PERSON.test(d) || !(year.test(d) || year.test(t))) continue;
      own = Math.max(own, views.get(t) ?? 0);
    }
    const most = pages.map((p) => views.get(pageTitle(p)) ?? 0).sort((x, y) => y - x);
    const pair = Math.sqrt((most[0] ?? 0) * (most[1] ?? 0)) / 5;
    const size = Math.max(own, pair) * (h.kind === "selected" ? 1.25 : 1);
    return { h, size, titles: new Set(pages.map(pageTitle)) };
  });
  scored.sort((x, y) => y.size - x.size || Number(y.h.kind === "selected") - Number(x.h.kind === "selected"));
  // the same story told twice (the editors' pick and the event) shares the year and an article: the bigger telling stays
  const kept: typeof scored = [];
  for (const s of scored) {
    if (s.size <= 0) continue;
    if (kept.some((k) => k.h.year === s.h.year && [...s.titles].some((t) => k.titles.has(t)))) continue;
    kept.push(s);
  }
  return kept.map(({ h, size }) => ({ h, size }));
}

/** The three biggest stories, picture or not (one without shows its year large), oldest first. */
function pickCards(ranked: { h: Happening; size: number }[]): Happening[] {
  return ranked
    .slice(0, 3)
    .map((r) => r.h)
    .sort((x, y) => x.year - y.year);
}

/** The file name of a picture kept on Commons ("Name.jpg"), from its upload address; null for one kept anywhere else. */
function commonsFile(src: string | undefined): string | null {
  if (!src) return null;
  let u: URL;
  try {
    u = new URL(src);
  } catch {
    return null;
  }
  if (u.hostname !== "upload.wikimedia.org" || !u.pathname.startsWith("/wikipedia/commons/")) return null;
  const parts = u.pathname.split("/").filter(Boolean);
  // /wikipedia/commons/a/ab/Name.jpg, or a thumbnail: /wikipedia/commons/thumb/a/ab/Name.jpg/330px-Name.jpg
  const name = parts[2] === "thumb" ? parts[5] : parts[4];
  if (!name) return null;
  try {
    return decodeURIComponent(name).replace(/_/g, " ");
  } catch {
    return null;
  }
}

/** Ask Commons about the files: the free ones come back, by file name, with author and licence. */
async function freePictures(files: string[]): Promise<Map<string, Picture>> {
  const out = new Map<string, Picture>();
  if (!files.length) return out;
  const q = new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "2",
    prop: "imageinfo",
    iiprop: "url|extmetadata",
    iiurlwidth: "960",
    iiextmetadatafilter: "Artist|Credit|LicenseShortName|LicenseUrl|NonFree",
    titles: files.map((f) => `File:${f}`).join("|"),
  });
  try {
    const res = await fetch(`https://commons.wikimedia.org/w/api.php?${q}`, {
      headers: { "user-agent": UA, accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT),
    });
    if (!res.ok) return out;
    const data = (await res.json()) as { query?: { pages?: CommonsPage[]; normalized?: { from: string; to: string }[] } };
    for (const p of data.query?.pages ?? []) {
      const ii = p.imageinfo?.[0];
      const meta = ii?.extmetadata ?? {};
      const licence = plain(meta.LicenseShortName?.value);
      if (p.missing || !ii?.thumburl || !licence || /^true$/i.test(meta.NonFree?.value ?? "") || /non-?free|fair use/i.test(licence)) continue;
      if (!/^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(ii.thumburl)) continue;
      const author = plain(meta.Artist?.value) || plain(meta.Credit?.value) || "Unknown author";
      out.set(p.title.replace(/^File:/, ""), {
        src: ii.thumburl,
        width: ii.thumbwidth ?? 960,
        height: ii.thumbheight ?? 640,
        page: ii.descriptionurl && /^https:\/\/commons\.wikimedia\.org\//.test(ii.descriptionurl) ? ii.descriptionurl : `https://commons.wikimedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, "_"))}`,
        author: author.length > 80 ? `${author.slice(0, 79)}…` : author,
        licence,
        licenceUrl: meta.LicenseUrl?.value && /^https?:\/\//.test(meta.LicenseUrl.value) ? meta.LicenseUrl.value : null,
      });
    }
  } catch {
    // no pictures, then: the words still show
  }
  return out;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'" };

/** Commons' HTML as plain text: tags out, entities read, space tidied. */
function plain(html: string | undefined): string {
  if (!html) return "";
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
      if (ENTITIES[e]) return ENTITIES[e];
      if (e[0] === "#") {
        const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : "";
      }
      return m;
    })
    .replace(/\s+/g, " ")
    .trim();
}
