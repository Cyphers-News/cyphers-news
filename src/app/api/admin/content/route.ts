import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { trustedJsonPost } from "@/lib/http/guard";
import { PUBLIC_BUCKET, supabaseService } from "@/lib/supabase/service";
import { CLIP_BUCKET } from "@/lib/uploads/clip-server";
import { readSnapshot } from "@/app/(site)/moderation/snapshot";

const ACTIONS = ["remove", "dismiss"] as const;
type Action = (typeof ACTIONS)[number];
const KINDS = ["post", "note", "phrase", "profile", "movie_tape", "movie_segment", "movie_comment", "comment", "story_comment"] as const;
type Kind = (typeof KINDS)[number];

/**
 * An admin's decision on a reported update, headline note, phrase or
 * profile, a comment on Sync or under a story, or a film on the Movies
 * shelves, a segment of one or a comment.
 * JSON body: { kind, id, action: "remove" | "dismiss", ban?: boolean }.
 *
 * The decision is the database's (admin_content_decide, called as the
 * admin, so admin_require checks them and admin_log records it). Removing
 * an update or a comment hands back its photo, which only the service key
 * can delete from the member's folder, with the video the report kept; without
 * the key the words still come down, and the nightly clean-up deletes the
 * files as leftovers.
 */
export async function POST(req: NextRequest) {
  if (!trustedJsonPost(req)) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const supabase = await supabaseServer();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims.sub) return NextResponse.json({ error: "Log in first." }, { status: 401 });
  const { data: admin } = await supabase.rpc("is_admin");
  if (admin !== true) return NextResponse.json({ error: "Admins only." }, { status: 403 });

  const body = (await req.json().catch(() => null)) as { kind?: unknown; id?: unknown; action?: unknown; ban?: unknown } | null;
  const kind = KINDS.includes(body?.kind as Kind) ? (body?.kind as Kind) : null;
  const id = typeof body?.id === "string" && /^[0-9a-f-]{36}$/i.test(body.id) ? body.id : null;
  const action = ACTIONS.includes(body?.action as Action) ? (body?.action as Action) : null;
  if (!kind || !id || !action) return NextResponse.json({ error: "Bad request." }, { status: 400 });

  // where an update's video is: known from its report, until that is decided
  const queue = kind === "post" && action === "remove" ? await supabase.rpc("admin_content_queue", { lim: 200 }) : null;
  const told = ((queue?.data ?? []) as { kind: string; target_id: string; author_id: string | null; snapshot: string }[]).find((q) => q.kind === "post" && q.target_id === id);
  const clips = told?.author_id ? readSnapshot(told.snapshot, told.author_id).videos : [];

  const { data, error } = await supabase.rpc("admin_content_decide", { report_kind: kind, target: id, decision: action === "remove" ? "removed" : "dismissed" });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  const row = (Array.isArray(data) ? data[0] : data) as { photo_path: string | null; author_id: string | null } | undefined;
  if (!row) return NextResponse.json({ error: "Nothing to decide." }, { status: 404 });

  let warning: string | undefined;
  // refused by the decision above, so nobody can open it any more: a file that will not go now goes at night
  if (clips.length) await supabaseService()?.storage.from(CLIP_BUCKET).remove(clips);
  if (row.photo_path && row.author_id) {
    const service = supabaseService();
    // only ever a file in that member's own folder: an update's photo, or a comment's
    const file = row.photo_path.startsWith(`${row.author_id}/`) && !row.photo_path.includes("..") ? row.photo_path.slice(row.author_id.length + 1) : "";
    if (!file.startsWith("posts/") && !/^comments\/[\w.-]+\.webp$/.test(file)) {
      warning = "Removed; its photo is not where the author's photos are kept, so it was left for a person to check.";
    } else if (!service) {
      warning = "Removed; its photo goes in tonight's clean-up (the service key is not set).";
    } else {
      const gone = await service.storage.from(PUBLIC_BUCKET).remove([row.photo_path]);
      if (gone.error) warning = "Removed; its photo goes in tonight's clean-up.";
    }
  }

  if (body?.ban === true && action === "remove" && row.author_id) {
    const { error: banError } = await supabase.rpc("admin_set_status", {
      target: row.author_id,
      new_status: "banned",
      reason: "Content against the rules",
      until: null,
    });
    if (banError) return NextResponse.json({ ok: true, warning: `Removed, but the ban failed: ${banError.message}` });
  }
  return NextResponse.json({ ok: true, warning });
}
