import { NextResponse, type NextRequest } from "next/server";
import { cronAuthorised } from "@/lib/http/cron-auth";
import { PUBLIC_BUCKET, REVIEW_BUCKET, supabaseService } from "@/lib/supabase/service";
import { isStoryPath } from "@/lib/social/story-photos";

/**
 * Stories' daily clean-up, run by Vercel Cron (vercel.json), which sends
 * "Authorization: Bearer <CRON_SECRET>". Stories already stop showing after
 * 24 hours on their own; this deletes the old rows and their photos for
 * good, plus any story photo left a day with no story. Reported stories
 * wait for an admin. Rows go first, then files: a file that fails to go is
 * found again tomorrow as a leftover.
 *
 * Needs CRON_SECRET and the service key (SUPABASE_SECRET_KEY), both set on
 * the host by the site's owner. Answers counts only.
 */
export async function GET(req: NextRequest) {
  if (!cronAuthorised(req.headers.get("authorization"))) return NextResponse.json({ error: "Not allowed." }, { status: 401 });
  const service = supabaseService();
  if (!service) return NextResponse.json({ error: "The service key is not set." }, { status: 503 });

  const purge = await service.rpc("story_views_purge");
  if (purge.error) console.error("cron/stories viewer cleanup:", purge.error.message);
  const { data, error } = await service.rpc("stories_sweep_list", { lim: 500 });
  if (error) {
    console.error("cron/stories list:", error.message);
    return NextResponse.json({ error: "The list failed." }, { status: 502 });
  }
  const rows = (data ?? []) as { story: string | null; path: string | null }[];
  const ids = rows.flatMap((r) => (r.story ? [r.story] : []));
  // leftovers: story photos a day old with no story
  const candidates = rows.flatMap((r) => (!r.story && r.path ? [r.path] : []));

  let stories = 0;
  if (ids.length) {
    const done = await service.rpc("stories_sweep_done", { ids });
    if (done.error) {
      console.error("cron/stories delete:", done.error.message);
      return NextResponse.json({ error: "The delete failed." }, { status: 502 });
    }
    if (Array.isArray(done.data)) {
      // 20261217040000 on: the photos of exactly the rows it deleted
      const gone = done.data as { path: string | null }[];
      stories = gone.length;
      for (const g of gone) if (g.path) candidates.push(g.path);
    } else {
      // before it: a count, and every listed photo goes
      stories = Number(done.data ?? 0);
      for (const r of rows) if (r.story && r.path) candidates.push(r.path);
    }
  }

  // only ever files in a member's stories folder, public or kept privately
  // (a leftover can be listed from both buckets: once is enough, both are cleared)
  const paths = [...new Set(candidates.filter((p) => isStoryPath(p)))];
  let photos = 0;
  for (let i = 0; i < paths.length; i += 100) {
    const batch = paths.slice(i, i + 100);
    const gone = await service.storage.from(PUBLIC_BUCKET).remove(batch);
    if (gone.error) console.error("cron/stories files:", gone.error.message);
    else photos += gone.data?.length ?? 0;
    const kept = await service.storage.from(REVIEW_BUCKET).remove(batch);
    if (kept.error) console.error("cron/stories private files:", kept.error.message);
  }

  // for /moderation's "the clean-up has not run" notice (20261217040000)
  const ran = await service.rpc("job_ran", { job: "stories" });
  if (ran.error && !/does not exist|schema cache/i.test(ran.error.message)) console.error("cron/stories job_ran:", ran.error.message);

  console.info("cron/stories", JSON.stringify({ stories, photos, listed: rows.length }));
  return NextResponse.json({ stories, photos }, { headers: { "cache-control": "no-store" } });
}
