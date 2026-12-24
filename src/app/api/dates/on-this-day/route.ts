import { connection, NextResponse, type NextRequest } from "next/server";
import { isDayOfYear, onThisDay } from "@/lib/dates/on-this-day";

/**
 * On this day for Dates: `?m=12&d=14` is the day's history from Wikipedia,
 * with free pictures from Wikimedia Commons (lib/dates/on-this-day.ts).
 * Kept a day by this server and by the CDN: the same date asks Wikipedia at
 * most once a day. Public data. `connection()` keeps the build from baking
 * one read in as the answer for ever.
 */
export async function GET(request: NextRequest) {
  await connection();
  const m = Number(request.nextUrl.searchParams.get("m"));
  const d = Number(request.nextUrl.searchParams.get("d"));
  if (!isDayOfYear(m, d)) return NextResponse.json({ error: "Give a month (1–12) and a day of it." }, { status: 400 });
  const day = await onThisDay(m, d);
  if (!day) {
    return NextResponse.json({ error: "Wikipedia could not be read just now." }, { status: 502, headers: { "cache-control": "no-store" } });
  }
  return NextResponse.json(day, {
    headers: { "cache-control": "public, s-maxage=86400, stale-while-revalidate=3600" },
  });
}
