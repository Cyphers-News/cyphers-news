import { cacheLife } from "next/cache";
import { draw, flavourOf, type Picture } from "./picture-api";

/**
 * Pictures for the Decode tab's headlines that come without one: a drawing
 * for the headline's lead name, from whichever image API the host has a key
 * for (see .env.example). Drawn once per name, host and model, and kept in
 * the remote cache ("use cache: remote": shared by every server instance,
 * where the host provides one, as Vercel does) for as long as the provider
 * keeps the file, so a name in the news all week costs one picture. The
 * name is the lower-cased one the route found in the headlines, so other
 * spellings of it find the same entry. With no key the tab never asks.
 */

export type Host = { base: string; model: string };

const OPENAI = "https://api.openai.com/v1";
const XAI = "https://api.x.ai/v1";

/**
 * The key and host set in the environment, or null when there is none. The
 * key's name picks the host (IMAGE_API_KEY and OPENAI_API_KEY mean OpenAI,
 * XAI_API_KEY means xAI) unless IMAGE_API_BASE says otherwise, and the host
 * picks the model unless IMAGE_MODEL does.
 */
export function pictureHost(): (Host & { key: string }) | null {
  const key = process.env.IMAGE_API_KEY || process.env.OPENAI_API_KEY || process.env.XAI_API_KEY;
  if (!key) return null;
  const named = process.env.IMAGE_API_KEY || process.env.OPENAI_API_KEY ? OPENAI : XAI;
  const base = (process.env.IMAGE_API_BASE || named).replace(/\/+$/, "");
  const model = process.env.IMAGE_MODEL || (flavourOf(base) === "openai" ? "gpt-image-2.5-flare" : "grok-imagine-image");
  return { key, base, model };
}

/** Raised when the brakes are on: the tab shows initials and asks again later. */
export class Paused extends Error {
  constructor() {
    super("paused");
  }
}

/*
 * A soft brake on spend, per server instance: so many drawings an hour and
 * a day, counted only when a picture is really drawn (a cache hit costs
 * nothing and is not counted). Several instances each have their own
 * count, so the true ceiling is a small multiple. What one member can ask
 * for is limited in the database instead (image_request_allow), which
 * holds across instances.
 */
const AN_HOUR = 60;
const A_DAY = 300;
let hour = { from: 0, n: 0 };
let day = { from: 0, n: 0 };

/** Whether the brake is on now: read by the route, since a Paused thrown inside the cached function reaches it as a plain Error. */
export function pausedNow(): boolean {
  const now = Date.now();
  if (now - hour.from > 3_600_000) hour = { from: now, n: 0 };
  if (now - day.from > 86_400_000) day = { from: now, n: 0 };
  return hour.n >= AN_HOUR || day.n >= A_DAY;
}

function brake() {
  if (pausedNow()) throw new Paused();
  hour.n++;
  day.n++;
}

/**
 * The picture for a name. The host and model are part of the cache key, so
 * changing provider starts afresh; the key is read when the drawing is
 * made and is no part of what is kept.
 */
export async function pictureFor(term: string, base: string, model: string): Promise<Picture> {
  "use cache: remote";
  const host = pictureHost();
  if (!host) throw new Paused();
  brake();
  const picture = await draw(term, { base, model, key: host.key });
  cacheLife({ stale: 3600, revalidate: picture.life, expire: picture.life });
  return picture;
}
