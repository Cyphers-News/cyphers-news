import { connection, NextResponse, type NextRequest } from "next/server";
import { headlines, isTopic } from "@/lib/news/headlines";

/**
 * The day's headlines for News: the outlets' feeds, read on the server and
 * kept ten minutes a topic (see lib/news/headlines.ts). `?topic=` picks a
 * section (politics, tech, celebrity, science, sport); anything else is the
 * front pages. Public data, so the CDN may keep it too. `connection()`
 * keeps the build from baking one read in as the page's answer for ever.
 */
export async function GET(request: NextRequest) {
  await connection();
  const asked = request.nextUrl.searchParams.get("topic");
  const wire = await headlines(isTopic(asked) ? asked : "all");
  return NextResponse.json(wire, {
    headers: { "cache-control": "public, s-maxage=300, stale-while-revalidate=900" },
  });
}
