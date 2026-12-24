import { NextResponse, type NextRequest } from "next/server";
import { almanacEntry } from "@/lib/almanac/data";
import { inAlmanac } from "@/lib/almanac/href";
import { supabaseServer } from "@/lib/supabase/server";
import { clientKey, withinLimit } from "@/lib/http/rate-limit";

// Same access as the Index's phrase sections. Only numbers leave the browser.
export async function GET(req: NextRequest) {
  if (!withinLimit("news-index:" + clientKey(req), 30, 60000))
    return new Response(null, { status: 429 });
  const raw = req.nextUrl.searchParams.get("values") ?? "";
  if (!/^\d{1,5}(,\d{1,5}){0,7}$/.test(raw))
    return new Response(null, { status: 400 });
  const db = await supabaseServer();
  const { data } = await db.auth.getClaims();
  if (!data?.claims.sub) return new Response(null, { status: 401 });
  const entries = await Promise.all(
    [...new Set(raw.split(",").map(Number).filter(inAlmanac))].map(
      almanacEntry,
    ),
  );
  const phrases = entries.flatMap((e) =>
    e
      ? [
          ...new Set(
            [...e.topMatches, ...e.keyDecodes, ...e.breakdowns].map(
              (x) => x.phrase,
            ),
          ),
        ].map((phrase) => ({
          phrase,
          n: e.n,
          topic: e.keyDecodes.find((d) => d.phrase === phrase)?.topic,
        }))
      : [],
  );
  return NextResponse.json(phrases, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
