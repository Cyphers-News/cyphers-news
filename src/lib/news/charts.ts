import { readFeed, type Desk, type Headline } from "./headlines";

/**
 * What is trending on each Decoder desk, from public charts that need no
 * key: Apple's iTunes top movies and top songs (US) for Movies and Music,
 * and for Media three rows: TV (TVmaze's schedule for today and tomorrow,
 * streaming and broadcast, most popular first, daily soaps and talk shows
 * left out), Streamers (Dexerto's Twitch, YouTube, Kick and TikTok desks)
 * and Games (Steam's fastest climbers in its most-played chart, its top
 * sellers and its new releases). (Apple Music's most-played feed timed out
 * two reads in three on 15 Dec 2026, so Music reads the iTunes chart.)
 * New beats old: the movie and song charts keep what came out in the last
 * year (so December's Christmas classics do not fill the music chart), and
 * fall back to the whole chart when that leaves too few. Kept half an hour
 * per desk on the server; a read that fails keeps the last good chart.
 * Checked against the live charts on 15 Dec 2026.
 *
 * Live streamer charts (who is live on Twitch, Kick or YouTube, by viewers)
 * need an API key from the platform, so the Streamers row is the streamer
 * news instead. TVmaze's data is CC BY-SA: the row credits it.
 *
 * Movies runs three rows: Coming soon (the newest trailers,
 * from the Rotten Tomatoes Trailers channel's public YouTube feed), the
 * trending chart, then actor news (The Hollywood Reporter, Deadline, Just
 * Jared). Music the same way: new music videos (iTunes top music videos),
 * the trending songs, then musician news (Billboard, NME). All keyless,
 * checked 16 Dec 2026.
 */

export type ChartItem = {
  id: string;
  rank: number;
  title: string;
  /** The artist, the studio, or nothing. */
  by: string | null;
  /** The genre or the kind of item. */
  kind: string | null;
  released: string | null;
  /** When a story was published (the Streamers row), ISO. */
  at?: string | null;
  /** Out in the last year (movies, music) or a new release (games). */
  isNew: boolean;
  art: string | null;
  href: string;
};

/** One row of cards: a desk has one (Movies, Music) or three (Media). */
export const SHELVES = ["trailers", "movies", "actors", "videos", "music", "musicians", "tv", "streamers", "games"] as const;
export type Shelf = (typeof SHELVES)[number];
export const DESK_SHELVES: Record<Desk, Shelf[]> = { movies: ["trailers", "movies", "actors"], music: ["videos", "music", "musicians"], media: ["tv", "streamers", "games"] };
/** The rows that are news or trailers, not a chart of names: drawn as stories, and kept out of the trending strip. */
export const STORY_SHELVES: readonly Shelf[] = ["trailers", "actors", "musicians", "streamers"];
export const isShelf = (s: string | null): s is Shelf => SHELVES.includes(s as Shelf);

export type Chart = { shelf: Shelf; items: ChartItem[]; at: string };

const KEEP = 30 * 60 * 1000;
const KEEP_EMPTY = 60 * 1000;
const TIMEOUT = 8000;
const SHOWN = 20;
const UA = "Mozilla/5.0 (compatible; CyphersNews/1.0; +https://github.com/Cyphers-News/cyphers-news)";
const YEAR = 365 * 24 * 60 * 60 * 1000;

const cached = new Map<Shelf, { until: number; chart: Chart }>();
const pending = new Map<Shelf, Promise<Chart>>();

/** A row's chart as last read, read afresh after half an hour. Never rejects: a chart that fails comes back empty. */
export function chart(shelf: Shelf): Promise<Chart> {
  const c = cached.get(shelf);
  if (c && Date.now() < c.until) return Promise.resolve(c.chart);
  let p = pending.get(shelf);
  if (!p) {
    p = READERS[shelf]()
      .catch(() => [] as ChartItem[])
      .then((read) => {
        // a chart that did not answer keeps the last one that did
        const items = read.length ? read : (c?.chart.items ?? []);
        const out: Chart = { shelf, items, at: new Date().toISOString() };
        cached.set(shelf, { until: Date.now() + (items.length ? KEEP : KEEP_EMPTY), chart: out });
        return out;
      })
      .finally(() => pending.delete(shelf));
    pending.set(shelf, p);
  }
  return p;
}

const READERS: Record<Shelf, () => Promise<ChartItem[]>> = {
  trailers: () => trailers(),
  movies: () => itunes("https://itunes.apple.com/us/rss/topmovies/limit=50/json", "itunes", "600x900", "https://tv.apple.com/"),
  actors: () => newsRow(ACTOR_DESKS, "actor"),
  videos: () => itunes("https://itunes.apple.com/us/rss/topmusicvideos/limit=50/json", "video", "640x360", "https://music.apple.com/"),
  music: () => itunes("https://itunes.apple.com/us/rss/topsongs/limit=100/json", "song", "600x600", "https://music.apple.com/"),
  musicians: () => newsRow(MUSICIAN_DESKS, "musician"),
  tv: () => tv(),
  streamers: () => newsRow(STREAM_DESKS, "dexerto"),
  games: () => media(),
};

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, { headers: { "user-agent": UA, accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT) });
  if (!res.ok) throw new Error(`${res.status}`);
  return res.json();
}

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const isRecent = (date: string | null) => !!date && Date.now() - Date.parse(date) < YEAR;
/** Apple's artwork, asked for at a size worth showing. */
const appleArt = (url: string | null, size: string) => (url ? url.replace(/\/\d+x\d+bb(?:-\d+)?\.(?:png|jpg|webp)$/, `/${size}bb.jpg`) : null);
/** The new ones first in chart order, then (only when there are too few) the rest. */
function newFirst(items: ChartItem[]): ChartItem[] {
  const fresh = items.filter((x) => x.isNew);
  const list = fresh.length >= 10 ? fresh : [...fresh, ...items.filter((x) => !x.isNew)];
  return list.slice(0, SHOWN).map((x, i) => ({ ...x, rank: i + 1 }));
}
/** Only https links and pictures, as the page shows them. */
const https = (u: string | null) => (u && /^https:\/\//.test(u) ? u : null);

type Label = { label?: string; attributes?: Record<string, string> };

/** An iTunes chart (movies or songs): the same shape for both. */
async function itunes(url: string, prefix: string, size: string, home: string): Promise<ChartItem[]> {
  const data = (await getJson(url)) as { feed?: { entry?: Record<string, unknown>[] } };
  const items: ChartItem[] = [];
  for (const e of data.feed?.entry ?? []) {
    const title = str((e["im:name"] as Label)?.label);
    const id = str((e.id as Label)?.attributes?.["im:id"]);
    if (!title || !id) continue;
    const images = (e["im:image"] as Label[] | undefined) ?? [];
    const links = ([] as Label[]).concat((e.link as Label | Label[] | undefined) ?? []);
    const released = str((e["im:releaseDate"] as Label)?.label);
    items.push({
      id: `${prefix}-${id}`,
      rank: items.length + 1,
      title,
      by: str((e["im:artist"] as Label)?.label),
      kind: str((e.category as Label)?.attributes?.label),
      released,
      isNew: isRecent(released),
      art: https(appleArt(str(images.at(-1)?.label), size)),
      href: https(str(links[0]?.attributes?.href)) ?? home,
    });
  }
  return newFirst(items);
}

/** Valve's own hardware sells on Steam too; it is not a game. */
const HARDWARE = /^Steam (Machine|Frame|Deck|Controller|Link)\b/i;

async function media(): Promise<ChartItem[]> {
  type Item = { id?: number; type?: number; name?: string; large_capsule_image?: string; header_image?: string };
  const data = (await getJson("https://store.steampowered.com/api/featuredcategories?cc=us&l=en")) as Record<string, { items?: Item[] } | undefined>;
  const seen = new Set<number>();
  const items: ChartItem[] = [];
  const take = (list: Item[] | undefined, isNew: boolean) => {
    for (const g of list ?? []) {
      const name = str(g.name);
      if (!name || typeof g.id !== "number" || g.type !== 0 || seen.has(g.id) || HARDWARE.test(name)) continue;
      seen.add(g.id);
      items.push({
        id: `steam-${g.id}`,
        rank: items.length + 1,
        title: name,
        by: null,
        kind: isNew ? "New on Steam" : "Top seller",
        released: null,
        isNew,
        art: https(str(g.large_capsule_image) ?? str(g.header_image)),
        href: `https://store.steampowered.com/app/${g.id}/`,
      });
    }
  };
  for (const g of await climbers()) {
    if (seen.has(g.id)) continue;
    seen.add(g.id);
    items.push({ ...g.item, rank: items.length + 1 });
  }
  take(data.top_sellers?.items, false);
  take(data.new_releases?.items, true);
  return items.slice(0, SHOWN).map((x, i) => ({ ...x, rank: i + 1 }));
}

/**
 * The games climbing Steam's most-played chart fastest this week (up ten
 * places or more, or new to it), with their names and pictures from the
 * store: one store read each, for the eight that climbed furthest.
 */
async function climbers(): Promise<{ id: number; item: ChartItem }[]> {
  type Rank = { rank?: number; appid?: number; last_week_rank?: number };
  const data = (await getJson("https://api.steampowered.com/ISteamChartsService/GetMostPlayedGames/v1/").catch(() => null)) as { response?: { ranks?: Rank[] } } | null;
  const up = (data?.response?.ranks ?? [])
    .filter((r): r is Required<Rank> => typeof r.appid === "number" && typeof r.rank === "number")
    .map((r) => ({ ...r, climb: r.last_week_rank ? r.last_week_rank - r.rank : 100 }))
    .filter((r) => r.climb >= 10)
    .sort((a, b) => b.climb - a.climb || a.rank - b.rank)
    .slice(0, 8);
  const found = await Promise.all(
    up.map(async (r) => {
      const d = (await getJson(`https://store.steampowered.com/api/appdetails?appids=${r.appid}&cc=us&l=en&filters=basic`).catch(() => null)) as Record<string, { success?: boolean; data?: { type?: string; name?: string; header_image?: string } }> | null;
      const g = d?.[String(r.appid)]?.data;
      const name = str(g?.name);
      if (!name || g?.type !== "game" || HARDWARE.test(name)) return null;
      const item: ChartItem = {
        id: `steam-${r.appid}`,
        rank: 0,
        title: name,
        by: null,
        kind: r.last_week_rank ? `#${r.rank} most played, up from #${r.last_week_rank}` : `#${r.rank} most played, new this week`,
        released: null,
        isNew: !r.last_week_rank,
        art: https(str(g?.header_image)),
        href: `https://store.steampowered.com/app/${r.appid}/`,
      };
      return { id: r.appid, item };
    }),
  );
  return found.filter((x): x is { id: number; item: ChartItem } => !!x);
}

type Show = {
  id?: number;
  name?: string;
  type?: string;
  language?: string | null;
  genres?: string[];
  premiered?: string | null;
  weight?: number;
  url?: string;
  image?: { original?: string; medium?: string } | null;
  schedule?: { days?: string[] };
  network?: { name?: string } | null;
  webChannel?: { name?: string } | null;
};
type Episode = { show?: Show; _embedded?: { show?: Show } };
/** Kinds of show worth a card: not the news, talk, sport or game shows. */
const TV_KINDS = new Set(["Scripted", "Reality", "Animation", "Documentary", "Variety", "Panel Show"]);

/**
 * On TV and streaming today and tomorrow (US broadcast, and streaming
 * everywhere), the most popular first by TVmaze's own weight. Shows on four
 * or more days a week (soaps, dailies) are left out: they would fill the row.
 */
async function tv(): Promise<ChartItem[]> {
  const day = (d: number) => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10);
  const reads = await Promise.all(
    [0, 1].flatMap((d) => [`https://api.tvmaze.com/schedule?country=US&date=${day(d)}`, `https://api.tvmaze.com/schedule/web?date=${day(d)}`]).map((u) => getJson(u).catch(() => [])),
  );
  const shows = new Map<number, Show>();
  for (const list of reads as Episode[][]) {
    for (const ep of Array.isArray(list) ? list : []) {
      const sh = ep.show ?? ep._embedded?.show;
      if (sh?.id && !shows.has(sh.id)) shows.set(sh.id, sh);
    }
  }
  return [...shows.values()]
    .filter((sh) => str(sh.name) && TV_KINDS.has(sh.type ?? "") && sh.language === "English" && (sh.image?.original || sh.image?.medium) && (sh.schedule?.days?.length ?? 0) < 4)
    .sort((a, b) => (b.weight ?? 0) - (a.weight ?? 0))
    .slice(0, SHOWN)
    .map((sh, i) => ({
      id: `tvmaze-${sh.id}`,
      rank: i + 1,
      title: str(sh.name)!,
      by: str(sh.webChannel?.name) ?? str(sh.network?.name),
      kind: str(sh.genres?.[0]) ?? str(sh.type),
      released: str(sh.premiered),
      isNew: isRecent(str(sh.premiered)),
      art: https(str(sh.image?.original) ?? str(sh.image?.medium)),
      href: https(str(sh.url)) ?? "https://www.tvmaze.com/",
    }));
}

const STREAM_DESKS = [
  { source: "Twitch", url: "https://www.dexerto.com/twitch/feed/" },
  { source: "YouTube", url: "https://www.dexerto.com/youtube/feed/" },
  { source: "Kick", url: "https://www.dexerto.com/kick/feed/" },
  { source: "TikTok", url: "https://www.dexerto.com/tiktok/feed/" },
];

const ACTOR_DESKS = [
  { source: "The Hollywood Reporter", url: "https://www.hollywoodreporter.com/c/movies/movie-news/feed/" },
  { source: "Deadline", url: "https://deadline.com/v/film/feed/" },
  { source: "Just Jared", url: "https://www.justjared.com/feed/" },
];
const MUSICIAN_DESKS = [
  { source: "Billboard", url: "https://www.billboard.com/c/music/music-news/feed/" },
  { source: "NME", url: "https://www.nme.com/news/music/feed" },
];

/** The latest from a row's news desks, newest first, one story once (a story filed under two desks keeps the first). */
async function newsRow(desks: { source: string; url: string }[], prefix: string): Promise<ChartItem[]> {
  const reads = await Promise.all(desks.map((f) => readFeed(f).catch(() => [] as Headline[])));
  const seen = new Set<string>();
  return reads
    .flat()
    .filter((h) => (seen.has(h.link) ? false : (seen.add(h.link), true)))
    .sort((a, b) => (b.at ? Date.parse(b.at) : 0) - (a.at ? Date.parse(a.at) : 0))
    .slice(0, SHOWN)
    .map((h, i) => ({
      id: `${prefix}-${h.id}`,
      rank: i + 1,
      title: h.title,
      by: h.source,
      kind: null,
      released: null,
      at: h.at,
      isNew: false,
      art: h.image,
      href: h.link,
    }));
}

/** The Rotten Tomatoes Trailers channel on YouTube: its public feed, no key. */
const TRAILER_FEED = "https://www.youtube.com/feeds/videos.xml?channel_id=UCi8e0iOVk1fEOogdfu4YgfA";
/** "Karōshi Trailer #2 (2027)": the film, what the video is, and the year. */
const TRAILER = /^(.+?)\s+((?:Final |Official |Teaser |Red Band |International )*(?:Trailer|Teaser)(?: #\d+)?)\s*\((\d{4})\)\s*$/i;
const unescape = (s: string) => s.replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/** Coming soon: the newest trailers, one per film (its latest), the film's name on the card so it decodes. */
async function trailers(): Promise<ChartItem[]> {
  const res = await fetch(TRAILER_FEED, { headers: { "user-agent": UA, accept: "application/atom+xml, application/xml, text/xml" }, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT) });
  if (!res.ok) throw new Error(`${res.status}`);
  const xml = await res.text();
  const seen = new Set<string>();
  const items: ChartItem[] = [];
  for (const m of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const e = m[1];
    const id = /<yt:videoId>([\w-]{6,20})<\/yt:videoId>/.exec(e)?.[1];
    const name = /<title>([^<]*)<\/title>/.exec(e)?.[1];
    const at = /<published>([^<]*)<\/published>/.exec(e)?.[1] ?? null;
    const t = name ? TRAILER.exec(unescape(name).trim()) : null;
    if (!id || !t) continue;
    const film = t[1].trim();
    const key = film.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({
      id: `trailer-${id}`,
      rank: items.length + 1,
      title: film,
      by: `${t[2]} · ${t[3]}`,
      kind: null,
      released: null,
      at,
      isNew: false,
      art: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
      href: `https://www.youtube.com/watch?v=${id}`,
    });
    if (items.length >= SHOWN) break;
  }
  return items;
}
