import type { NextRequest } from "next/server";

/*
 * A small in-memory rate limit for public routes.
 *
 * Honest limits: each server instance keeps its own count, and Vercel runs
 * several instances and recycles them, so this slows one client hammering
 * one instance; it is not a global quota. A global one needs a shared store
 * (Upstash Redis or Vercel's KV, for example), or the
 * database. The database's own caps (publishing, chat, reports, uploads)
 * stay the real limits for anything that writes.
 */

type Bucket = { hits: number[] };
const buckets = new Map<string, Bucket>();
let lastSweep = 0;

/** The client's address as Vercel reports it, else a shared "unknown" key. */
export function clientKey(req: NextRequest): string {
  const real = req.headers.get("x-real-ip");
  if (real) return real.trim();
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return "unknown";
}

/** True when this call is within `max` calls per `windowMs` for `key`; counts it if so. */
export function withinLimit(key: string, max: number, windowMs: number, now = Date.now()): boolean {
  const since = now - windowMs;
  const b = buckets.get(key) ?? { hits: [] };
  b.hits = b.hits.filter((t) => t > since);
  if (b.hits.length >= max) {
    buckets.set(key, b);
    return false;
  }
  b.hits.push(now);
  buckets.set(key, b);
  if (now - lastSweep > 60_000 || buckets.size > 10_000) {
    lastSweep = now;
    for (const [k, v] of buckets) if (!v.hits.some((t) => t > now - 3_600_000)) buckets.delete(k);
  }
  return true;
}

/** Seconds until a client over the limit may try again, for Retry-After. */
export function retryAfter(windowMs: number): string {
  return String(Math.ceil(windowMs / 1000));
}
