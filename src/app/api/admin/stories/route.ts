import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { REVIEW_BUCKET, supabaseService } from "@/lib/supabase/service";
import { trustedJsonPost } from "@/lib/http/guard";
import { dropStoryPhoto, isStoryPath, showStoryPhoto } from "@/lib/social/story-photos";

const ACTIONS = ["remove", "dismiss"] as const;
type Action = (typeof ACTIONS)[number];

/**
 * An admin's decision on a reported story. JSON body:
 * { id, action: "remove" | "dismiss", ban?: boolean }.
 *
 * The decision is the database's (admin_story_decide, called as the admin,
 * so admin_require checks them and admin_log records it). Removing deletes
 * the story there and hands back its photo, which only the service key can
 * delete (from the public bucket, or the private one if it was held).
 * Without the key the story still comes down, and the daily clean-up
 * deletes the photo as a leftover. Keeping a story puts a held photo back
 * on show while the story is still up.
 */
export async function POST(req: NextRequest) {
  if (!trustedJsonPost(req)) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const supabase = await supabaseServer();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims.sub) return NextResponse.json({ error: "Log in first." }, { status: 401 });
  const { data: admin } = await supabase.rpc("is_admin");
  if (admin !== true) return NextResponse.json({ error: "Admins only." }, { status: 403 });

  const body = (await req.json().catch(() => null)) as { id?: unknown; action?: unknown; ban?: unknown } | null;
  const id = typeof body?.id === "string" && /^[0-9a-f-]{36}$/i.test(body.id) ? body.id : null;
  const action = ACTIONS.includes(body?.action as Action) ? (body?.action as Action) : null;
  if (!id || !action) return NextResponse.json({ error: "Bad request." }, { status: 400 });

  const { data, error } = await supabase.rpc("admin_story_decide", { story: id, decision: action === "remove" ? "removed" : "dismissed" });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  const row = (Array.isArray(data) ? data[0] : data) as
    | { photo_path: string | null; author_id: string; kept_path?: string | null; kept_live?: boolean | null }
    | undefined;
  if (!row) return NextResponse.json({ error: "No such story." }, { status: 404 });

  let warning: string | undefined;
  const service = supabaseService();
  if (action === "remove" && row.photo_path) {
    // only ever a file in that member's own stories folder, public or kept privately
    if (service && isStoryPath(row.photo_path, row.author_id)) {
      if (!(await dropStoryPhoto(service, row.photo_path))) warning = "Story removed; its photo goes in tonight's clean-up.";
    } else {
      warning = "Story removed; its photo goes in tonight's clean-up (the service key is not set).";
    }
  }
  if (action === "dismiss" && row.kept_path && service && isStoryPath(row.kept_path, row.author_id)) {
    // kept: back on show if the story is still up; otherwise the private copy goes
    // (the story itself is deleted by the clean-up once its 24 hours are over)
    if (row.kept_live) await showStoryPhoto(service, row.kept_path);
    else await service.storage.from(REVIEW_BUCKET).remove([row.kept_path]);
  }

  if (body?.ban === true && action === "remove") {
    const { error: banError } = await supabase.rpc("admin_set_status", {
      target: row.author_id,
      new_status: "banned",
      reason: "Story against the rules",
      until: null,
    });
    if (banError) return NextResponse.json({ ok: true, warning: `Story removed, but the ban failed: ${banError.message}` });
  }
  return NextResponse.json({ ok: true, warning });
}
