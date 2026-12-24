import { timingSafeEqual } from "node:crypto";

/**
 * Whether a request carries the cron secret: Vercel Cron sends
 * "Authorization: Bearer <CRON_SECRET>" to the paths in vercel.json.
 * No secret set on the host means nobody may run the jobs. Compared in
 * constant time.
 */
export function cronAuthorised(authorization: string | null, secret = process.env.CRON_SECRET): boolean {
  if (!secret) return false;
  const given = Buffer.from(authorization ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return given.length === want.length && timingSafeEqual(given, want);
}
