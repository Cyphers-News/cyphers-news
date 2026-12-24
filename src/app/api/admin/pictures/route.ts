import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { trustedJsonPost } from "@/lib/http/guard";
import { PUBLIC_BUCKET, REVIEW_BUCKET, supabaseService } from "@/lib/supabase/service";
import { storagePath, type UploadKind } from "@/lib/uploads/sanitize";

const ACTIONS = ["approve", "remove", "dismiss"] as const;
type Action = (typeof ACTIONS)[number];

/**
 * An admin's decision on one picture in the review queue. JSON body:
 * { id, action: "approve" | "remove" | "dismiss", ban?: boolean }.
 *
 * The decision itself is the database's (admin_picture_decide, called as the
 * admin, so admin_require checks them and admin_log records them). The file
 * work around it needs the service key: copying an approved picture from the
 * private review bucket into the member's public folder, deleting a removed
 * picture, and clearing the held copy once it is decided.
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

  const service = supabaseService();
  if (!service) return NextResponse.json({ error: "The server's service key is not set, so pictures cannot be moved." }, { status: 503 });

  const { data: row, error: rowError } = await service
    .from("picture_reviews")
    .select("id, user_id, kind, source, review_path, picture_url, status")
    .eq("id", id)
    .maybeSingle();
  if (rowError || !row) return NextResponse.json({ error: "No such picture." }, { status: 404 });
  if (row.status !== "pending") return NextResponse.json({ error: "Already decided." }, { status: 409 });
  if (action === "approve" && row.source !== "held") return NextResponse.json({ error: "Only held pictures can be approved." }, { status: 400 });

  // approve: copy the held picture into the member's public folder first
  let approvedPath: string | null = null;
  let approvedUrl: string | null = null;
  if (action === "approve") {
    const got = await service.storage.from(REVIEW_BUCKET).download(row.review_path as string);
    if (got.error || !got.data) return NextResponse.json({ error: "The held picture could not be read." }, { status: 502 });
    approvedPath = storagePath(row.user_id as string, row.kind as UploadKind);
    const put = await service.storage.from(PUBLIC_BUCKET).upload(approvedPath, got.data, { contentType: "image/webp", cacheControl: "3600", upsert: false });
    if (put.error) return NextResponse.json({ error: "The picture could not be published." }, { status: 502 });
    approvedUrl = service.storage.from(PUBLIC_BUCKET).getPublicUrl(approvedPath).data.publicUrl;
  }

  const decision = action === "approve" ? "approved" : action === "remove" || row.source === "held" ? "removed" : "dismissed";
  const { data: taken, error: decideError } = await supabase.rpc("admin_picture_decide", { review: id, decision, approved_url: approvedUrl });
  if (decideError) {
    if (approvedPath) void service.storage.from(PUBLIC_BUCKET).remove([approvedPath]);
    return NextResponse.json({ error: decideError.message }, { status: 400 });
  }

  // tidy the files: the held copy always goes; a removed public picture goes too
  if (row.source === "held" && row.review_path) await service.storage.from(REVIEW_BUCKET).remove([row.review_path as string]);
  if (typeof taken === "string") {
    const marker = `/storage/v1/object/public/${PUBLIC_BUCKET}/`;
    const at = taken.indexOf(marker);
    if (at >= 0) {
      const path = decodeURIComponent(taken.slice(at + marker.length));
      if (path.startsWith(`${row.user_id}/`)) await service.storage.from(PUBLIC_BUCKET).remove([path]);
    }
  }

  if (body?.ban === true && action === "remove") {
    const { error: banError } = await supabase.rpc("admin_set_status", {
      target: row.user_id,
      new_status: "banned",
      reason: "Picture against the rules",
      until: null,
    });
    if (banError) return NextResponse.json({ ok: true, warning: `Picture removed, but the ban failed: ${banError.message}` });
  }
  return NextResponse.json({ ok: true });
}
