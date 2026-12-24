import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { trustedJsonPost } from "@/lib/http/guard";
import { PUBLIC_BUCKET, supabaseService } from "@/lib/supabase/service";
import { CLIP_BUCKET } from "@/lib/uploads/clip-server";

const ACTIONS = ["approve", "remove"] as const;
type Action = (typeof ACTIONS)[number];

/** A video's file as clip_start names it: its member's folder, then a name of its own. */
const CLIP_PATH = /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\/clip-[0-9a-f]{32}\.(?:mp4|webm|mov)$/;

/**
 * An admin's decision on a member's video for Sync. JSON body:
 * { id, action: "approve" | "remove", ban?: boolean }.
 *
 * The decision is the database's (admin_clip_decide, called as the admin, so
 * admin_require checks them and admin_log records it). "approve" lets
 * everybody play it; "remove" deletes the post it is on and hands back the
 * file, which only the service key can delete, with the still picture that
 * was the post's photo. Without the key the post still comes down, and the
 * nightly clean-up deletes both as leftovers.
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

  // the still is only known while the post is there: ask before it goes
  const waiting = action === "remove" ? await supabase.rpc("admin_clip_queue", { lim: 200 }) : null;
  const still = ((waiting?.data ?? []) as { id: string; still: string | null }[]).find((k) => k.id === id)?.still;

  const { data: path, error } = await supabase.rpc("admin_clip_decide", { clip: id, decision: action === "approve" ? "up" : "refused" });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  if (action === "approve") return NextResponse.json({ ok: true });

  let warning: string | undefined;
  const author = typeof path === "string" ? CLIP_PATH.exec(path)?.[1] : undefined;
  const service = supabaseService();
  if (service && author) {
    const gone = [await service.storage.from(CLIP_BUCKET).remove([path as string])];
    // only ever a file in that member's own posts folder
    const picture = still?.split(`/storage/v1/object/public/${PUBLIC_BUCKET}/`)[1];
    if (picture?.startsWith(`${author}/posts/`) && !picture.includes("..")) gone.push(await service.storage.from(PUBLIC_BUCKET).remove([picture]));
    if (gone.some((g) => g.error)) warning = "The video is down; its file goes in tonight's clean-up.";
  } else {
    warning = `The video is down; its file goes in tonight's clean-up${service ? "" : " (the service key is not set)"}.`;
  }

  if (body?.ban === true) {
    const { error: banError } = author
      ? await supabase.rpc("admin_set_status", { target: author, new_status: "banned", reason: "Video against the rules", until: null })
      : { error: { message: "the member could not be told from the video" } };
    if (banError) return NextResponse.json({ ok: true, warning: `The video is down, but the ban failed: ${banError.message}` });
  }
  return NextResponse.json({ ok: true, warning });
}
