import { connection, NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { headlines, isTopic, type Topic } from "@/lib/news/headlines";
import { extractTerms } from "@/lib/news/terms";
import { pausedNow, pictureFor, pictureHost } from "@/lib/news/pictures";

/** A name as the Decode tab finds them: letters and digits, a few joiners, short. */
const TERM = /^[\p{L}\p{N}][\p{L}\p{N} '’\-&.]{0,47}$/u;

/**
 * The name as the Decode tab would show it for this topic, lower-cased, or
 * null: found by the same extractor in the headlines the server itself
 * read. Each drawing costs money and the name goes into the prompt, so a
 * caller cannot choose either: the names on offer are the day's headlines'
 * and nothing else. The topic's list is tried first, then the front page's,
 * since a reader may hold a list a few minutes older than this instance's.
 * The answer is the one spelling drawn and cached for the name, so asking
 * for "KEIR starmer" finds the same picture as "Keir Starmer" (PLAT-M1).
 */
async function canonical(term: string, topic: Topic): Promise<string | null> {
  const wanted = term.toLowerCase();
  for (const t of topic === "all" ? (["all"] as const) : [topic, "all" as const]) {
    const wire = await headlines(t);
    const { perTitle } = extractTerms(wire.headlines.map((h) => h.title));
    for (const names of perTitle) {
      for (const n of names) {
        const name = n.replace(/\s+/g, " ").trim().toLowerCase();
        if (name === wanted) return name;
      }
    }
  }
  return null;
}

/**
 * A picture for a name in the day's headlines, for members, from the image
 * API the host has a key for. 401 when the caller is not signed in (asked
 * first, so nobody else learns whether a key is set), 404 when the host has
 * none (the tab asks once and stops), 422 for a name that is not in the
 * headlines, 403 for a banned or suspended member, 429 once a member has
 * asked 100 times in a day, 503 while the brakes are on (or the allowance
 * cannot be checked), 502 when the provider would not draw it. The JSON
 * carries only what to put in an <img>.
 *
 * The allowance is the database's (image_request_allow, migration
 * 20261214040000): it holds across server instances, counts every ask that
 * gets this far, drawn or cached, and is asked as the member, so it is
 * theirs alone. Without it nothing is drawn.
 */
export async function GET(req: NextRequest) {
  await connection();
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims.sub) return new NextResponse(null, { status: 401 });
  const host = pictureHost();
  if (!host) return new NextResponse(null, { status: 404 });
  const term = (req.nextUrl.searchParams.get("term") ?? "").replace(/\s+/g, " ").trim();
  if (!TERM.test(term)) return NextResponse.json({ error: "A name, please." }, { status: 400 });
  const asked = req.nextUrl.searchParams.get("topic");
  const topic: Topic = isTopic(asked) ? asked : "all";
  const name = await canonical(term, topic);
  if (!name) return NextResponse.json({ error: "Only names in today's headlines are drawn." }, { status: 422 });
  const { data: allowed, error } = await supabase.rpc("image_request_allow");
  if (error) {
    console.error("decode/image allowance:", error.message);
    return paused();
  }
  if (allowed === "signed-out") return new NextResponse(null, { status: 401 });
  if (allowed === "account") return NextResponse.json({ error: "This account cannot ask for pictures." }, { status: 403 });
  if (allowed === "limit") {
    return NextResponse.json({ error: "That is a lot of pictures for one day." }, { status: 429, headers: { "retry-after": "3600" } });
  }
  if (allowed !== "ok") return paused();
  try {
    const picture = await pictureFor(name, host.base, host.model);
    return NextResponse.json({ src: picture.src }, { headers: { "cache-control": `private, max-age=${Math.min(picture.life, 3600)}` } });
  } catch (e) {
    // an error thrown inside a cached function reaches here without its class
    // or message in production, so the brake is read again rather than the error
    if (pausedNow()) return paused();
    console.error(`decode/image “${name}”:`, (e as Error).message);
    return NextResponse.json({ error: "The picture could not be drawn." }, { status: 502 });
  }
}

function paused() {
  return NextResponse.json({ error: "Drawing is paused for a while." }, { status: 503, headers: { "retry-after": "600" } });
}
