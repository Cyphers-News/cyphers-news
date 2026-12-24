/**
 * The GIF search behind "GIFs" in the picker, for the ones people know from
 * everywhere, beside the site's own: KLIPY, docs.klipy.com. It is off until the site has a key.
 *
 * What they ask of a site shapes how it is used here. The visitor's own
 * browser asks them, never our server; their files are shown from where they
 * are and never copied; what they found stands by itself, all of it, in their
 * order; the search box says "Search KLIPY"; and what is theirs is marked so.
 *
 * What we ask of ourselves: they are asked nothing before somebody presses GIF
 * (the picker opens on their search), and are told nothing about who is asking. Their calls could carry a
 * number for each member, to learn what somebody likes: it is left out, and
 * so is the one that says which GIF was sent.
 */
import { canKeep, type Found } from "./gifs.ts";
import type { Page } from "./types";

/** Made at partner.klipy.com. Every visitor's browser has it, and is meant to: it says which site is asking, and opens nothing. */
const KEY = process.env.NEXT_PUBLIC_KLIPY_KEY?.trim() ?? "";
export const GIF_SEARCH = KEY !== "";
export const GIF_SEARCH_API = "https://api.klipy.com";

/** One they offer: what a message would keep of it, and the small pictures of the picker. */
export type Offer = Found & { small: string; still: string | null; first: string | null };

type Shot = { url?: unknown; width?: unknown; height?: unknown; size?: unknown };
type Good = { url: string; width: number; height: number; size?: unknown };
type Sizes = Partial<Record<"hd" | "md" | "sm" | "xs", { webp?: Shot; jpg?: Shot }>>;

/** A phone on a slow line has to load it: above this the next size down goes. */
const HEAVY = 900_000;

/** One of their answers read, or null for one that could not be sent: it has to be a moving picture in a file of theirs. */
export function readOffer(raw: unknown): Offer | null {
  const { type, title, file, blur_preview: blur } = (raw ?? {}) as { type?: unknown; title?: unknown; file?: Sizes; blur_preview?: unknown };
  if (type !== "gif" || !file || typeof file !== "object") return null;
  const good = (s: Shot | undefined): s is Good => typeof s?.url === "string" && canKeep(s.url) && whole(s.width) && whole(s.height);
  const all = [file.hd, file.md, file.sm, file.xs].map((s) => s?.webp).filter(good);
  const small = all.find((s) => s === file.sm?.webp) ?? all.at(-1);
  if (!small) return null;
  const send = all.find((s) => !(Number(s.size) > HEAVY)) ?? small;
  const still = [file.sm, file.md, file.xs].map((s) => s?.jpg?.url).find((u) => typeof u === "string" && canKeep(u));
  return {
    url: send.url,
    wide: send.width,
    high: send.height,
    // "Shocked Cat GIF": that it is one is said beside it
    says: typeof title === "string" ? title.replace(/\s+/g, " ").replace(/ gif$/i, "").trim().slice(0, 80) : "",
    small: small.url,
    still: (still as string | undefined) ?? null,
    // a few hundred bytes of the picture, come with the answer: something is there while the rest loads
    first: typeof blur === "string" && /^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]{1,8000}$/.test(blur) ? blur : null,
  };
}
const whole = (n: unknown) => Number.isInteger(n) && (n as number) >= 10 && (n as number) <= 9999;

/** What has been asked in this visit: going back a tab, or to a word looked for before, asks nobody again. */
const had = new Map<string, Promise<Page<Offer>>>();

/** A page of what they have for these words, or of what is popular today when there are none. */
export function searchGifs(words: string, page: number): Promise<Page<Offer>> {
  const q = words.trim().replace(/\s+/g, " ").toLowerCase();
  const name = `${page} ${q}`;
  const before = had.get(name);
  if (before) return before;
  const now = ask(q, page);
  had.set(name, now);
  if (had.size > 40) had.delete(had.keys().next().value!);
  now.catch(() => had.delete(name));
  return now;
}

async function ask(q: string, page: number): Promise<Page<Offer>> {
  // medium: what a family film may show (their G and PG)
  const terms = new URLSearchParams({ page: String(page), per_page: "48", content_filter: "medium", format_filter: "webp,jpg" });
  if (q) terms.set("q", q);
  let answer: { result?: unknown; data?: { data?: unknown; has_next?: unknown } } | null = null;
  try {
    const res = await fetch(`${GIF_SEARCH_API}/api/v1/${encodeURIComponent(KEY)}/gifs/${q ? "search" : "trending"}?${terms}`, { credentials: "omit", signal: AbortSignal.timeout(12_000) });
    if (res.ok) answer = await res.json();
  } catch {
    // no line, too slow, or something in the browser that stops it: the same to whoever is looking for a GIF
  }
  const list = answer?.data?.data;
  if (!answer?.result || !Array.isArray(list)) throw new Error("The GIF search didn’t answer. Try again in a bit: the Cyphers GIFs are always here.");
  const read = list.map(readOffer).filter((o) => o !== null);
  const rows = [...new Map(read.map((o) => [o.url, o])).values()];
  return { rows, total_count: rows.length, next_cursor: page + 1, has_more: answer.data?.has_next === true, snapshot_at: "" };
}
