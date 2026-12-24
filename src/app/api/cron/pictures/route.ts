import { NextResponse, type NextRequest } from "next/server";
import { cronAuthorised } from "@/lib/http/cron-auth";
import { supabaseService } from "@/lib/supabase/service";
import { orphansByBucket } from "@/lib/uploads/orphans";

const PAGE = 500;
const ROUNDS = 4; // up to 2,000 files a night: a backlog clears over a few nights

/**
 * The nightly picture clean-up, run by Vercel Cron (vercel.json), which sends
 * "Authorization: Bearer <CRON_SECRET>". Deleting an account no longer
 * touches its pictures (Supabase refuses deletes from storage.objects that
 * do not come through its Storage API), so this removes, through that API,
 * every file in the picture, chat photo and video buckets whose first folder
 * is an account that no longer exists, and since 20261223210000 the ones
 * nothing uses any more: a photo or video whose post or message is gone, a
 * video that was never posted, the picture of a link nobody shares
 * (pictures_orphan_list; lib/uploads/orphans.ts says what may go). A deleted
 * member's pictures stay at their address until the next run.
 *
 * Needs CRON_SECRET and the service key (SUPABASE_SECRET_KEY), both set on
 * the host by the site's owner. Answers counts only.
 */
export async function GET(req: NextRequest) {
  if (!cronAuthorised(req.headers.get("authorization"))) return NextResponse.json({ error: "Not allowed." }, { status: 401 });
  const service = supabaseService();
  if (!service) return NextResponse.json({ error: "The service key is not set." }, { status: 503 });

  // first the rows nobody finished or uses (videos sent but not posted, links looked up but not shared): their files are on the list right after
  const tidied = await service.rpc("loose_ends_tidy");
  if (tidied.error && !/does not exist|schema cache/i.test(tidied.error.message)) console.error("cron/pictures tidy:", tidied.error.message);

  let listed = 0;
  let removed = 0;
  let failed = 0;
  for (let round = 0; round < ROUNDS; round++) {
    const { data, error } = await service.rpc("pictures_orphan_list", { lim: PAGE });
    if (error) {
      if (/does not exist|schema cache/i.test(error.message)) {
        return NextResponse.json({ error: "The picture clean-up is not installed yet (migration 20261217060000)." }, { status: 503 });
      }
      console.error("cron/pictures list:", error.message);
      return NextResponse.json({ error: "The list failed." }, { status: 502 });
    }
    const rows = (data ?? []) as { bucket: unknown; path: unknown }[];
    listed += rows.length;
    let goneThisRound = 0;
    for (const [bucket, paths] of orphansByBucket(rows)) {
      for (let i = 0; i < paths.length; i += 100) {
        const batch = paths.slice(i, i + 100);
        const gone = await service.storage.from(bucket).remove(batch);
        if (gone.error) {
          failed += batch.length;
          console.error("cron/pictures files:", bucket, gone.error.message);
        } else {
          goneThisRound += gone.data?.length ?? 0;
        }
      }
    }
    removed += goneThisRound;
    // done, or nothing would go this round (the same list again would loop)
    if (rows.length < PAGE || goneThisRound === 0) break;
  }

  // for /moderation's "the clean-up has not run" notice
  if (!failed) {
    const ran = await service.rpc("job_ran", { job: "pictures" });
    if (ran.error) console.error("cron/pictures job_ran:", ran.error.message);
  }

  console.info("cron/pictures", JSON.stringify({ listed, removed, failed, tidied: tidied.data ?? null }));
  return NextResponse.json({ removed, failed }, { headers: { "cache-control": "no-store" } });
}
