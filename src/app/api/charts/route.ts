import { connection, NextResponse, type NextRequest } from "next/server";
import { chart, isShelf } from "@/lib/news/charts";

/**
 * One row of what is trending on a Decoder desk
 * (`?shelf=trailers|movies|actors|videos|music|musicians|tv|streamers|games`), from public charts read on the
 * server and kept half an hour (lib/news/charts.ts). Public data, so the CDN
 * may keep it too.
 */
export async function GET(request: NextRequest) {
  await connection();
  const asked = request.nextUrl.searchParams.get("shelf");
  if (!isShelf(asked)) return NextResponse.json({ error: "Unknown chart." }, { status: 404 });
  return NextResponse.json(await chart(asked), {
    headers: { "cache-control": "public, s-maxage=900, stale-while-revalidate=1800" },
  });
}
