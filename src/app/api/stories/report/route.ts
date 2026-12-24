import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseService } from "@/lib/supabase/service";
import { trustedJsonPost } from "@/lib/http/guard";
import { hideIfHeld } from "@/lib/social/story-photos";

const REASONS = ["sexual", "minor", "graphic", "hateful", "impersonation", "other"];

/**
 * Report a story. JSON body: { id, reason, detail? }. The report itself is
 * the database's (story_report, called as the member, so every check there
 * applies). If that report holds the story for a moderator, the server then
 * moves its photo somewhere private, so its public link stops working.
 * Answers { result: "ok" | "duplicate" | "limit" } or { error }.
 */
export async function POST(req: NextRequest) {
  if (!trustedJsonPost(req)) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const supabase = await supabaseServer();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims.sub) return NextResponse.json({ error: "Log in to report a story." }, { status: 401 });

  const body = (await req.json().catch(() => null)) as { id?: unknown; reason?: unknown; detail?: unknown } | null;
  const id = typeof body?.id === "string" && /^[0-9a-f-]{36}$/i.test(body.id) ? body.id : null;
  const reason = typeof body?.reason === "string" && REASONS.includes(body.reason) ? body.reason : null;
  const detail = typeof body?.detail === "string" ? body.detail.slice(0, 500) : null;
  if (!id || !reason) return NextResponse.json({ error: "Bad request." }, { status: 400 });

  const { data, error } = await supabase.rpc("story_report", { story: id, why: reason, more: detail || null });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  if (data === "ok") {
    const service = supabaseService();
    if (service) await hideIfHeld(service, id);
  }
  return NextResponse.json({ result: data }, { headers: { "cache-control": "no-store" } });
}
