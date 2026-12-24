/**
 * The day's headlines, read from the outlets' public RSS feeds on the
 * server (the outlets set no CORS headers, so a browser cannot read them
 * itself) and kept for ten minutes a topic, so a busy News page costs the
 * outlets one read every ten minutes whatever the traffic. Nothing is
 * stored: the cache is this process's memory, and each instance fills its
 * own.
 *
 * Only what News needs is kept of each item: the headline, the link, the
 * outlet, when, and the outlet's own picture for the story when the feed
 * carries one (most do; TMZ's is read off the story's own page, and Google
 * News and a few others have none). The parser is a few regular expressions over the
 * XML, enough for these feeds and tolerant of a stray tag; an item it
 * cannot read is dropped, not fatal. So is a story on the banned word list
 * (banned.ts: no stories about children), by its headline or its summary.
 */

import { isBanned } from "./banned";

/** The topics News offers: All is the outlets' front pages, the rest their section feeds. Each has its own light, which News takes on while it is picked. */
export const TOPICS = [
  { key: "all", label: "All", light: "#a2ff57" },
  { key: "politics", label: "Politics", light: "#ff5a6e" },
  { key: "celebrity", label: "Celebrity", light: "#ff6fc8" },
  { key: "pop-culture", label: "Pop Culture", light: "#ffd36b" },
  { key: "science", label: "Science", light: "#5b8cff" },
  { key: "sport", label: "Sport", light: "#2ee6a8" },
  { key: "tech", label: "Tech", light: "#36d9ff" },
] as const;

/** The Decoder's other wires, each its own page with the News layout: new releases and the trade press. Each desk has its own light. */
export const DESKS = [
  { key: "movies", label: "Movies", light: "#ff5a6e", blurb: "New releases, trailers and the film trade, read through the cyphers." },
  { key: "music", label: "Music", light: "#36d9ff", blurb: "New music, tours and the charts, read through the cyphers." },
  { key: "media", label: "Media", light: "#ffd36b", blurb: "Games, streamers and creators: launches, Twitch, YouTube, Kick and TikTok news, read through the cyphers." },
] as const;

/** The light News is drawn in for a topic or a desk (All's lime when unknown). */
export function topicLight(t: string): string {
  return [...TOPICS, ...DESKS].find((x) => x.key === t)?.light ?? TOPICS[0].light;
}
export type Desk = (typeof DESKS)[number]["key"];

export type Topic = (typeof TOPICS)[number]["key"] | Desk;

export function isTopic(s: string | null | undefined): s is Topic {
  return !!s && Object.prototype.hasOwnProperty.call(FEEDS, s);
}

export type Headline = {
  /** A short hash of the link: the same across reads, for keys and "seen" sets. */
  id: string;
  title: string;
  link: string;
  source: string;
  /** When the outlet published it, ISO, or null when the feed gave no date that parses. */
  at: string | null;
  /** The outlet's picture for the story, https, or null. */
  image: string | null;
};

export type Wire = {
  headlines: Headline[];
  /** When the feeds were read, ISO. */
  fetchedAt: string;
  /** Each outlet, whether its feed answered, and how many of its stories made the list. */
  sources: { name: string; ok: boolean; n: number }[];
};

type Feed = {
  source: string;
  url: string;
  /** The feed carries no pictures, so each story that makes the list has its own page's og:image read (TMZ). */
  pagePictures?: true;
};

/*
 * Each topic's feeds, in the order their stories win a tie: a story two
 * outlets carry keeps the first one's link and picture. Google News last,
 * since it has no pictures and its titles end in the outlet's name (cut
 * off below). All is the front pages; the topics are the same outlets'
 * section feeds. The British desks (BBC, Sky) sit beside American ones
 * (NYT, NBC, Fox) and the louder end of the press (the New York Post,
 * The Daily Beast, TMZ, Page Six, Zero Hedge, The Intercept, Futurism),
 * chosen 14 Dec 2026 for feeds that answer this bot and carry pictures
 * that come at 1080p (Zero Hedge's are smaller, so its stories show the
 * sigil). (The Guardian's feeds answer this bot with a 403, Al Jazeera's
 * carry no pictures, and the Daily Mail's and Vice's top out below 1080p,
 * so they are not here.)
 */
const GOOGLE = (section: string) => `https://news.google.com/rss/headlines/section/topic/${section}?hl=en-GB&gl=GB&ceid=GB:en`;
const sections: Record<Exclude<Topic, "pop-culture">, Feed[]> = {
  all: [
    { source: "BBC", url: "https://feeds.bbci.co.uk/news/rss.xml" },
    { source: "BBC", url: "https://feeds.bbci.co.uk/news/world/rss.xml" },
    { source: "Sky", url: "https://feeds.skynews.com/feeds/rss/home.xml" },
    { source: "Sky", url: "https://feeds.skynews.com/feeds/rss/world.xml" },
    { source: "NYT", url: "https://rss.nytimes.com/services/xml/rss/nyt/HomePage.xml" },
    { source: "NYT", url: "https://rss.nytimes.com/services/xml/rss/nyt/World.xml" },
    { source: "NBC News", url: "https://feeds.nbcnews.com/nbcnews/public/news" },
    { source: "Fox News", url: "https://moxie.foxnews.com/google-publisher/latest.xml" },
    { source: "New York Post", url: "https://nypost.com/feed/" },
    { source: "The Daily Beast", url: "https://www.thedailybeast.com/arc/outboundfeeds/rss/articles/" },
    { source: "TMZ", url: "https://www.tmz.com/rss.xml", pagePictures: true },
    { source: "Zero Hedge", url: "https://cms.zerohedge.com/fullrss2.xml" },
    { source: "Google News", url: "https://news.google.com/rss?hl=en-GB&gl=GB&ceid=GB:en" },
  ],
  politics: [
    { source: "BBC", url: "https://feeds.bbci.co.uk/news/politics/rss.xml" },
    { source: "Sky", url: "https://feeds.skynews.com/feeds/rss/politics.xml" },
    { source: "NYT", url: "https://rss.nytimes.com/services/xml/rss/nyt/Politics.xml" },
    { source: "NBC News", url: "https://feeds.nbcnews.com/nbcnews/public/politics" },
    { source: "Fox News", url: "https://moxie.foxnews.com/google-publisher/politics.xml" },
    { source: "New York Post", url: "https://nypost.com/politics/feed/" },
    { source: "The Intercept", url: "https://theintercept.com/feed/?lang=en" },
    { source: "Zero Hedge", url: "https://cms.zerohedge.com/fullrss2.xml" },
  ],
  tech: [
    { source: "BBC", url: "https://feeds.bbci.co.uk/news/technology/rss.xml" },
    { source: "Sky", url: "https://feeds.skynews.com/feeds/rss/technology.xml" },
    { source: "NYT", url: "https://rss.nytimes.com/services/xml/rss/nyt/Technology.xml" },
    { source: "Gizmodo", url: "https://gizmodo.com/feed" },
    { source: "Futurism", url: "https://futurism.com/feed" },
    { source: "Fox News", url: "https://moxie.foxnews.com/google-publisher/tech.xml" },
    { source: "Google News", url: GOOGLE("TECHNOLOGY") },
  ],
  celebrity: [
    { source: "TMZ", url: "https://www.tmz.com/rss.xml", pagePictures: true },
    { source: "Page Six", url: "https://pagesix.com/feed/" },
    { source: "E! News", url: "https://www.eonline.com/syndication/feeds/rssfeeds/topstories.xml" },
    { source: "BBC", url: "https://feeds.bbci.co.uk/news/entertainment_and_arts/rss.xml" },
    { source: "Sky", url: "https://feeds.skynews.com/feeds/rss/entertainment.xml" },
    { source: "Fox News", url: "https://moxie.foxnews.com/google-publisher/entertainment.xml" },
    { source: "Google News", url: GOOGLE("ENTERTAINMENT") },
  ],
  science: [
    { source: "BBC", url: "https://feeds.bbci.co.uk/news/science_and_environment/rss.xml" },
    { source: "NYT", url: "https://rss.nytimes.com/services/xml/rss/nyt/Science.xml" },
    { source: "Live Science", url: "https://www.livescience.com/feeds/all" },
    { source: "Space.com", url: "https://www.space.com/feeds/all" },
    { source: "Google News", url: GOOGLE("SCIENCE") },
  ],
  // the NYT's sport feed has been empty since its sport desk moved to The Athletic; ESPN's carries no pictures
  sport: [
    { source: "BBC", url: "https://feeds.bbci.co.uk/sport/rss.xml" },
    { source: "BBC", url: "https://feeds.bbci.co.uk/sport/football/rss.xml" },
    { source: "New York Post", url: "https://nypost.com/sports/feed/" },
    { source: "Fox News", url: "https://moxie.foxnews.com/google-publisher/sports.xml" },
    { source: "Google News", url: GOOGLE("SPORTS") },
  ],
  movies: [
    { source: "ScreenRant", url: "https://screenrant.com/feed/movie-news/" },
    { source: "Variety", url: "https://variety.com/v/film/feed/" },
    { source: "Collider", url: "https://collider.com/feed/" },
    { source: "/Film", url: "https://www.slashfilm.com/feed/" },
    { source: "The Hollywood Reporter", url: "https://www.hollywoodreporter.com/c/movies/feed/" },
  ],
  music: [
    { source: "Pitchfork", url: "https://pitchfork.com/feed/feed-news/rss" },
    { source: "Stereogum", url: "https://www.stereogum.com/feed/" },
    { source: "Consequence", url: "https://consequence.net/feed/" },
    { source: "NME", url: "https://www.nme.com/news/music/feed" },
    { source: "Billboard", url: "https://www.billboard.com/c/music/feed/" },
    { source: "Rolling Stone", url: "https://www.rollingstone.com/music/feed/" },
  ],
  // games and the streaming world: the games press, then Dexerto's streamer desks (Twitch, YouTube, Kick, TikTok)
  media: [
    { source: "Dexerto", url: "https://www.dexerto.com/twitch/feed/" },
    { source: "Dexerto", url: "https://www.dexerto.com/youtube/feed/" },
    { source: "Dexerto", url: "https://www.dexerto.com/kick/feed/" },
    { source: "Dexerto", url: "https://www.dexerto.com/tiktok/feed/" },
    { source: "Polygon", url: "https://www.polygon.com/rss/index.xml" },
    { source: "Kotaku", url: "https://kotaku.com/rss" },
    { source: "Eurogamer", url: "https://www.eurogamer.net/feed" },
    { source: "Rock Paper Shotgun", url: "https://www.rockpapershotgun.com/feed" },
    { source: "PC Gamer", url: "https://www.pcgamer.com/rss/" },
    { source: "GameSpot", url: "https://www.gamespot.com/feeds/mashup/" },
  ],
};

// Use the same round-robin selection and duplicate checks across all culture outlets.
const FEEDS: Record<Topic, Feed[]> = {
  ...sections,
  "pop-culture": DESKS.flatMap(({ key }) => sections[key]),
};

const KEEP = 10 * 60 * 1000;
/** A read that found nothing (every feed down) is tried again sooner. */
const KEEP_EMPTY = 60 * 1000;
const MAX = 80;
const TIMEOUT = 8000;
const UA = "Mozilla/5.0 (compatible; CyphersNews/1.0; +https://github.com/Cyphers-News/cyphers-news)";

const cached = new Map<Topic, { until: number; wire: Wire }>();
const pending = new Map<Topic, Promise<Wire>>();

/** A topic's headlines as last read, reading afresh once the last read is ten minutes old. Never rejects: a feed that fails is reported in `sources`. */
export function headlines(topic: Topic = "all"): Promise<Wire> {
  const c = cached.get(topic);
  if (c && Date.now() < c.until) return Promise.resolve(c.wire);
  let p = pending.get(topic);
  if (!p) {
    p = readFeeds(FEEDS[topic])
      .then((wire) => {
        cached.set(topic, { until: Date.now() + (wire.headlines.length ? KEEP : KEEP_EMPTY), wire });
        return wire;
      })
      .finally(() => {
        pending.delete(topic);
      });
    pending.set(topic, p);
  }
  return p;
}

const newestFirst = (a: Headline, b: Headline) => (b.at ? Date.parse(b.at) : 0) - (a.at ? Date.parse(a.at) : 0);

async function readFeeds(feeds: Feed[]): Promise<Wire> {
  const results = await Promise.allSettled(feeds.map(readFeed));
  const seen = new Set<string>();
  const lists: Headline[][] = [];
  const sources = new Map<string, Wire["sources"][number]>();
  results.forEach((r, i) => {
    const feed = feeds[i];
    const tally = sources.get(feed.source) ?? { name: feed.source, ok: false, n: 0 };
    sources.set(feed.source, tally);
    const mine: Headline[] = [];
    lists.push(mine);
    if (r.status !== "fulfilled") return;
    tally.ok = true;
    for (const h of r.value.sort(newestFirst)) {
      // the same story from two feeds, or two outlets, is one headline: the
      // same words, or the same article under two headlines (the BBC does that)
      const key = h.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
      if (!key || seen.has(key) || seen.has(h.id)) continue;
      seen.add(key);
      seen.add(h.id);
      mine.push(h);
    }
  });
  // each feed's newest in turn, so a busy outlet (The Daily Beast files a
  // hundred a day) cannot crowd the rest off the list: every publication
  // the switcher offers has stories to show
  const out: Headline[] = [];
  const needPage: { h: Headline; feed: Feed }[] = [];
  for (let k = 0; out.length < MAX && lists.some((l) => k < l.length); k++) {
    lists.forEach((l, i) => {
      if (k >= l.length || out.length >= MAX) return;
      const h = l[k];
      out.push(h);
      sources.get(feeds[i].source)!.n++;
      if (!h.image && feeds[i].pagePictures) needPage.push({ h, feed: feeds[i] });
    });
  }
  await Promise.all(
    needPage.map(async ({ h, feed }) => {
      h.image = await pagePicture(h.link, feed);
    }),
  );
  out.sort(newestFirst);
  return { headlines: out, fetchedAt: new Date().toISOString(), sources: [...sources.values()] };
}

/** Story pages already read for their picture, kept while this process lives: each page is read once, not every ten minutes. */
const pagePictures = new Map<string, string | null>();

/**
 * The story's picture from its own page (og:image), for a feed that
 * carries none. Only a page on the feed's own host is read, and only its
 * head is looked at. A page that fails to answer is tried again at the next
 * read; one without a picture is remembered as such.
 */
async function pagePicture(link: string, feed: Feed): Promise<string | null> {
  const known = pagePictures.get(link);
  if (known !== undefined) return known;
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.hostname !== new URL(feed.url).hostname) return null;
  try {
    const res = await fetch(url, {
      headers: { "user-agent": UA, accept: "text/html" },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT),
    });
    if (!res.ok) return null;
    const head = (await res.text()).slice(0, 300_000);
    const tag = /<meta\b[^>]*\bproperty=["']og:image["'][^>]*>/i.exec(head)?.[0];
    const found = tag ? attrOf(tag, "content") : null;
    const picture = found && /^https:\/\//i.test(found) ? larger(found) : null;
    if (pagePictures.size > 2000) pagePictures.clear();
    pagePictures.set(link, picture);
    return picture;
  } catch {
    return null;
  }
}

/** One feed's stories, as the page shows them (pictures upsized); throws when the feed does not answer. */
export async function readFeed(feed: Feed): Promise<Headline[]> {
  const res = await fetch(feed.url, {
    headers: { "user-agent": UA, accept: "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.1" },
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!res.ok) throw new Error(`${feed.source}: ${res.status}`);
  const xml = await res.text();
  const out: Headline[] = [];
  for (const m of xml.matchAll(ITEM)) {
    const h = parseItem(m[1], feed.source);
    if (h) out.push(h);
  }
  return out;
}

const ITEM = /<item\b[^>]*>([\s\S]*?)<\/item>/g;

function parseItem(item: string, source: string): Headline | null {
  let title = text(item, "title");
  const link = text(item, "link") ?? attrOf(openTags(item, "atom:link")[0] ?? "", "href");
  if (!title || !link || !/^https?:\/\//i.test(link)) return null;
  // the headline and the summary's opening (a few feeds, Zero Hedge's, carry
  // the whole article there, and a word deep in it is not what the story is about)
  if (isBanned(`${title} ${tidy(text(item, "description") ?? "").slice(0, 300)}`)) return null;
  let outlet = source;
  if (source === "Google News") {
    // "Headline - Outlet", with the outlet in <source> too
    const named = text(item, "source");
    if (named) {
      outlet = named;
      const suffix = ` - ${named}`;
      if (title.endsWith(suffix)) title = title.slice(0, -suffix.length).trim();
    }
  }
  const date = text(item, "pubDate") ?? text(item, "dc:date") ?? text(item, "published");
  const t = date ? Date.parse(date) : NaN;
  return {
    id: hash(link),
    title: tidy(title),
    link,
    source: outlet,
    at: Number.isNaN(t) ? null : new Date(t).toISOString(),
    image: picture(item),
  };
}

/** The https picture the item carries: the thumbnail, a media:content or enclosure that is an image. Of several, the widest, made larger still where the host serves a bigger rendition. */
function picture(item: string): string | null {
  const found: { url: string; w: number }[] = [];
  for (const name of ["media:thumbnail", "media:content", "enclosure"]) {
    for (const tag of openTags(item, name)) {
      const url = attrOf(tag, "url");
      if (!url || !/^https:\/\//i.test(url)) continue;
      const type = attrOf(tag, "type") ?? "";
      const medium = attrOf(tag, "medium") ?? "";
      const looks = /\.(jpe?g|png|webp|gif|avif)(\?|$)/i.test(url);
      if (!(name === "media:thumbnail" || medium === "image" || /^image\//i.test(type) || looks)) continue;
      found.push({ url, w: Number(attrOf(tag, "width")) || 0 });
    }
  }
  if (!found.length) {
    // a few feeds (Zero Hedge) put the picture in the story's text instead
    const body = `${text(item, "content:encoded") ?? ""} ${text(item, "description") ?? ""}`;
    const src = /<img\b[^>]*\bsrc=["'](https:\/\/[^"']+)["']/i.exec(body)?.[1];
    return src ? larger(src) : null;
  }
  found.sort((a, b) => a.w - b.w);
  return larger(found[found.length - 1].url);
}

/**
 * News shows the pictures big (the lead is most of the page wide), so each
 * comes at 1080p or more: the same picture in the largest rendition the
 * outlet's image host serves, where its naming makes that a plain
 * substitution. Sky, the BBC and Fox serve 1920×1080; the NYT's
 * superJumbo is the original crop, 2048 wide, where the feed's own is an
 * 1800 square (the page falls back to that square if a superJumbo is ever
 * missing: fallbackPicture); NBC's widest named size is 2000; the New York
 * Post, Page Six and The Intercept resize to any width asked; The Daily
 * Beast's feed points at the full original (7000 wide), so it is asked for
 * 1920; Gizmodo's original is the file without its size suffix. Live
 * Science, Space.com, Futurism, E! News and TMZ come 1920 or more already.
 * The page itself drops any picture that still comes in under 1080p.
 * Checked against the live feeds on 14 Dec 2026. Added 15 Dec 2026: Variety
 * and the Gamer Network (Eurogamer, Rock Paper Shotgun) resize to 1920 when
 * asked; Kotaku's original is the file without its size suffix; GameSpot,
 * Stereogum and Consequence are asked for 1920 but top out lower; the
 * Mirror and Daily Star (Reach) serve 1200 at most; Dexerto 1600.
 */
function larger(url: string): string {
  return url
    .replace(/^(https:\/\/e3\.365dm\.com\/\d+\/\d+\/)\d+x\d+\//, "$11920x1080/")
    .replace(/^(https:\/\/static01\.nyt\.com\/images\/.*)-mediumSquareAt3X(\.\w+)$/, "$1-superJumbo$2")
    .replace(/^(https:\/\/ichef\.bbci\.co\.uk\/ace\/standard\/)\d+\//, "$11920/")
    .replace(/^(https:\/\/a57\.foxnews\.com\/.+?\/uploads\/\d{4}\/\d{2}\/)\d+\/\d+\//, "$11920/1080/")
    .replace(/^(https:\/\/media-cldnry\.s-nbcnews\.com\/image\/upload\/)t_fit_\d+w\//, "$1t_fit-2000w/")
    .replace(/^https:\/\/(nypost|pagesix)\.com\/(wp-content%2F[^?]+)(\?.*)?$/, (_, host: string, path: string) => `https://${host}.com/${decodeURIComponent(path)}?w=1920`)
    .replace(/^(https:\/\/theintercept\.com\/wp-content\/uploads\/[^?]+)\?.*$/, "$1?w=1920")
    .replace(/^(https:\/\/gizmodo\.com\/app\/uploads\/.+)-\d+x\d+(\.\w+)$/, "$1$2")
    .replace(/^(https:\/\/kotaku\.com\/app\/uploads\/.+)-\d+x\d+(\.\w+)$/, "$1$2")
    .replace(/^(https:\/\/variety\.com\/wp-content\/uploads\/[^?]+)(\?.*)?$/, "$1?w=1920")
    .replace(/^(https:\/\/www\.dexerto\.com\/cdn-image\/[^?]+\?(?:.*&)?)width=\d+/, "$1width=1920")
    .replace(/^(https:\/\/assetsio\.gnwcdn\.com\/[^?]+\?(?:.*&)?)width=\d+/, "$1width=1920")
    .replace(/^(https:\/\/(?:www\.gamespot\.com|lede-admin\.stereogum\.com)\/[^?]+)\?w=\d+/, "$1?w=1920")
    .replace(/^(https:\/\/consequence\.net\/wp-content\/uploads\/[^?]+)(\?.*)?$/, "$1?w=1920")
    .replace(/^(https:\/\/i2-prod\.(?:mirror|dailystar)\.co\.uk\/.+\/ALTERNATES\/)s\d+\//, "$1s1200/")
    .replace(/^(https:\/\/[\w-]+\.web\.arc-cdn\.net\/resizer\/v2\/[^?]+\?.*?)width=(\d+)&height=(\d+)/, (all, head: string, w: string, h: string) =>
      Number(w) > 1920 ? `${head}width=1920&height=${Math.round((Number(h) * 1920) / Number(w))}` : all,
    );
}

/** The picture to try when a larger rendition is missing: the feed's own, or null where there is no other. */
export function fallbackPicture(url: string): string | null {
  const m = /^(https:\/\/static01\.nyt\.com\/images\/.*)-superJumbo(\.\w+)$/.exec(url);
  return m ? `${m[1]}-mediumSquareAt3X${m[2]}` : null;
}

function esc(name: string): string {
  return name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** The text of the first `<name>` element, CDATA unwrapped and entities decoded, or null. */
function text(item: string, name: string): string | null {
  const m = new RegExp(`<${esc(name)}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${esc(name)}>`, "i").exec(item);
  if (!m) return null;
  const raw = m[1].trim();
  const cdata = /^<!\[CDATA\[([\s\S]*?)\]\]>$/.exec(raw);
  const s = decode(decode((cdata ? cdata[1] : raw).trim()));
  return s || null;
}

/** Every opening `<name …>` tag, as written. */
function openTags(item: string, name: string): string[] {
  return [...item.matchAll(new RegExp(`<${esc(name)}\\b[^>]*>`, "gi"))].map((m) => m[0]);
}

function attrOf(tag: string, name: string): string | null {
  const m = new RegExp(`\\s${esc(name)}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(tag);
  if (!m) return null;
  const v = decode(m[1] ?? m[2] ?? "");
  return v || null;
}

const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  ndash: "–", mdash: "—", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”",
  hellip: "…", pound: "£", euro: "€", copy: "©", reg: "®", trade: "™",
};

function decode(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, body: string) => {
    if (body[0] === "#") {
      const n = body[1].toLowerCase() === "x" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : all;
    }
    return NAMED[body.toLowerCase()] ?? all;
  });
}

/** Tags out, whitespace folded: a headline is one line of plain text. */
function tidy(s: string): string {
  return s.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
}

function hash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
