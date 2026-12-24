import { NextResponse, type NextRequest } from "next/server";
import { trustedJsonPost } from "@/lib/http/guard";
import { retryAfter, withinLimit } from "@/lib/http/rate-limit";
import { supabaseServer } from "@/lib/supabase/server";

/*
 * The door of the routes a member's browser calls with a little JSON: a video
 * (/api/upload/clip) and a link (/api/sync/link). Server only.
 */

const MAX_BODY = 4 * 1024;

type Door = {
  /** The brake's name, and how many one member gets in how long, per server. */
  what: string;
  most: number;
  windowMs: number;
  /** What to say, in words for the member. */
  logIn: string;
  notNow: string;
  tooMany: string;
};

/** An answer nobody may keep. */
export function say(body: object, status = 200, headers: Record<string, string> = {}): NextResponse {
  return NextResponse.json(body, { status, headers: { "cache-control": "no-store", ...headers } });
}

/**
 * The member who is asking and what they sent, or the refusal to hand back.
 * From this site, as JSON, signed in, not too often, and in good standing:
 * a banned or suspended member keeps a working session until it runs out, so
 * account_active() is asked, and when it has no answer nobody gets in.
 */
export async function memberPost(req: NextRequest, door: Door): Promise<{ uid: string; body: Record<string, unknown> } | NextResponse> {
  if (!trustedJsonPost(req)) return say({ error: "Not allowed." }, 403);
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getClaims();
  const uid = data?.claims.sub;
  if (!uid) return say({ error: door.logIn }, 401);
  if (!withinLimit(`${door.what}:${uid}`, door.most, door.windowMs)) return say({ error: door.tooMany }, 429, { "retry-after": retryAfter(door.windowMs) });

  const standing = await supabase.rpc("account_active");
  if (standing.error) {
    console.error(`${door.what} standing:`, standing.error.message);
    return say({ error: "This is paused for a moment. Please try again later." }, 503, { "retry-after": "600" });
  }
  if (standing.data !== true) return say({ error: door.notNow }, 403);

  const sent = Number(req.headers.get("content-length") ?? "0") > MAX_BODY ? null : await req.text().catch(() => "");
  if (sent === null || sent.length > MAX_BODY) return say({ error: "That is too long." }, 413);
  let body: unknown = null;
  try {
    body = JSON.parse(sent);
  } catch {}
  if (typeof body !== "object" || body === null || Array.isArray(body)) return say({ error: "Bad request." }, 400);
  return { uid, body: body as Record<string, unknown> };
}

type DbError = { code?: string; message: string };

/** Whether the database is older than this part of the site. */
export const notThere = (e: DbError) => e.code === "PGRST202" || e.code === "PGRST205" || /could not find the (function|table)|schema cache|does not exist/i.test(e.message);

/** The database's own sentence, when it refused in words meant for the member ("raise exception"), else null. */
export function refusal(e: DbError): string | null {
  if (e.code !== "P0001") return null;
  return /[.!?]$/.test(e.message) ? e.message : `${e.message}.`;
}
