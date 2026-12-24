import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { PUBLIC_BUCKET, supabaseService } from "@/lib/supabase/service";
import { trustedJsonPost } from "@/lib/http/guard";
import { dropStoryPhoto, hideIfHeld, isStoryPath } from "@/lib/social/story-photos";

/**
 * Take down your own story. JSON body: { id }. The database decides
 * (story_delete, as the member): a story with no report waiting is deleted
 * and its photo path comes back, and the server deletes the photo; one
 * with a report waiting is hidden and kept for the moderator, and the
 * server moves its photo somewhere private.
 *
 * Without the service key the photo is deleted as the member, which works
 * until 20261217040000_stories_hardening.sql locks the stories folder; after
 * that a photo left behind is found by the daily clean-up a day later.
 */
export async function POST(req: NextRequest) {
  if (!trustedJsonPost(req)) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const supabase = await supabaseServer();
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims.sub;
  if (!uid) return NextResponse.json({ error: "Log in first." }, { status: 401 });

  const body = (await req.json().catch(() => null)) as { id?: unknown } | null;
  const id = typeof body?.id === "string" && /^[0-9a-f-]{36}$/i.test(body.id) ? body.id : null;
  if (!id) return NextResponse.json({ error: "Bad request." }, { status: 400 });

  const { data, error } = await supabase.rpc("story_delete", { story: id });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  const service = supabaseService();
  const path = typeof data === "string" ? data : null;
  if (path && isStoryPath(path, uid)) {
    if (service) await dropStoryPhoto(service, path);
    else await supabase.storage.from(PUBLIC_BUCKET).remove([path]);
  } else if (!path && service) {
    await hideIfHeld(service, id);
  }
  return NextResponse.json({ ok: true }, { headers: { "cache-control": "no-store" } });
}
