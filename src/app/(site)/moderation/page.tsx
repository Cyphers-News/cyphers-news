import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { supabaseServer } from "@/lib/supabase/server";
import { REVIEW_BUCKET, supabaseService } from "@/lib/supabase/service";
import { MemberLink, Notice, PageHead, Skeleton, When } from "@/components/community/ui";
import { PhraseDesk, ReportDesk, type QueuePhrase, type QueueReport } from "./AdminDesk";
import { APPROVED_SHOWN } from "./limits";
import { ModerationQueue, type QueueItem } from "./ModerationQueue";
import { ProjectQueue } from "./ProjectQueue";
import { StreamDesk } from "./StreamDesk";
import { StoryQueue, type QueueStory } from "./StoryQueue";
import { ContentQueue, type QueueContent } from "./ContentQueue";
import { readSnapshot } from "./snapshot";
import { VideoQueue, type QueueVideo } from "./VideoQueue";
import { DiscordPing } from "./DiscordPing";
import { discordWebhook } from "@/lib/moderation/report-ping";
import type { QueueProject, TeamCredits } from "@/lib/social/api";
import { CLIP_BUCKET } from "@/lib/uploads/clip-server";
import { CHAT_PHOTOS } from "@/lib/uploads/chat-photos";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

/** Who is looking decides everything here, so it renders on request. */
export const instant = false;

/** Admins only (the gold Admin bubble in the top bar opens it; /admin redirects here): the numbers (members, who joined, who is active), phrases put forward for the phrase database, member reports, the newest members and who is on now; then held pictures waiting for approval, pictures members have reported, videos waiting to be let up, reported stories, reported updates, comments, notes, phrases, profile links, films and segments, Discover projects to vet or that were reported, and Livestream's slots, pitches and live streams. */
export default function ModerationPage() {
  return (
    <Suspense fallback={<Skeleton rows={4} />}>
      <ModerationContent />
    </Suspense>
  );
}

async function ModerationContent() {
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims.sub) notFound();
  const { data: admin } = await supabase.rpc("is_admin");
  if (admin !== true) notFound(); // everyone else gets the ordinary not-found page

  const [{ data: rows, error }, pendingProjects, reportedProjects, reportedStories, reportedContent, reportedMovies, reportedComments, waitingClips, jobs, edits] = await Promise.all([
    supabase.rpc("admin_picture_queue", { status_filter: "pending", lim: 200 }),
    supabase.rpc("admin_project_queue", { status_filter: "pending", lim: 200 }),
    supabase.rpc("admin_project_queue", { status_filter: "reported", lim: 200 }),
    supabase.rpc("admin_story_queue", { lim: 200 }),
    supabase.rpc("admin_content_queue", { lim: 200 }),
    supabase.rpc("admin_movie_queue", { lim: 200 }),
    supabase.rpc("admin_comment_queue", { lim: 200 }),
    supabase.rpc("admin_clip_queue", { lim: 200 }),
    supabase.rpc("admin_job_runs"),
    supabase.rpc("admin_project_edits"),
  ]);
  const pending = (pendingProjects.data ?? []) as QueueProject[];
  const reported = (reportedProjects.data ?? []) as QueueProject[];
  const ids = [...pending,...reported].map(p=>p.id);
  const review = ids.length ? await supabase.rpc("project_credits",{ids,review:true}) : {data:[],error:null};
  // what is reported about Movies has a queue of its own (20261223120000), and so have comments on Sync and stories (20261223210000), so that an Admin page from before them never meets a kind it cannot show. Here they are one list, taken in turn: each queue puts what matters first and one member's pile of reports last, and sorting them again would undo that
  const reportLists = [reportedContent.data ?? [], reportedMovies.data ?? [], reportedComments.data ?? []] as QueueContent[][];
  const reportedItems = Array.from({ length: Math.max(...reportLists.map((l) => l.length)) }, (_, i) => reportLists.map((l) => l[i])).flat().filter(Boolean);
  // PGRST202: there is no such queue yet, and so nothing to report
  const failed = (q: { error: { code?: string; message: string } | null }) => (q.error && q.error.code !== "PGRST202" ? q.error : null);
  const [moviesError, commentsError, clipsError] = [reportedMovies, reportedComments, waitingClips].map(failed);
  // members' videos: the page says nothing about them where the database does not have them yet
  const clipsOn = waitingClips.error?.code !== "PGRST202";
  const waiting = (waitingClips.data ?? []) as Omit<QueueVideo, "watch">[];
  const projectsOff = Boolean(pendingProjects.error || reportedProjects.error || review.error);
  const withTeam = (p:QueueProject) => ({...p,credits:((review.data??[]) as TeamCredits[]).find(c=>c.id===p.id)});

  // the Admin desk (16 Dec): the calculator's own admin functions, all admins-only and read-only here; none returns an email
  const [stats, pendingPhrases, approvedPhrases, progress, reports, reviewing, newest, online, joined, active] = await Promise.all([
    supabase.rpc("admin_stats"),
    supabase.rpc("admin_phrase_queue", { status_filter: "pending", sort: "recent", lim: 100 }),
    supabase.rpc("admin_phrase_queue", { status_filter: "approved", sort: "recent", lim: APPROVED_SHOWN }),
    supabase.rpc("admin_export_progress"),
    // asked for by name: among the newest hundred of every kind, an old one still open would be missing
    supabase.rpc("admin_reports", { status_filter: "open", sort: "newest", lim: 300 }),
    supabase.rpc("admin_reports", { status_filter: "reviewing", sort: "newest", lim: 300 }),
    supabase.rpc("admin_users", { q: null, sort: "recent", status_filter: null, lim: 8, off: 0 }),
    supabase.rpc("admin_online", { window_minutes: 5 }),
    countWithin(supabase, "recent", "joined_at", [7 * DAY, 30 * DAY]),
    countWithin(supabase, "active", "last_active_at", [DAY, 7 * DAY]),
  ]);
  const s = (Array.isArray(stats.data) ? stats.data[0] : null) as Stats | null;
  const bareReports = ([...(reports.data ?? []), ...(reviewing.data ?? [])] as QueueReport[]).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  // a video, and a photo in a chat, are in private buckets: they are shown through links made as the admin looking (the storage's own rules say who may), a video's good for an hour
  const [photos, clipLinks] = await Promise.all([
    photosOn(supabase, bareReports),
    waiting.length ? supabase.storage.from(CLIP_BUCKET).createSignedUrls(waiting.map((k) => k.path), 3600) : null,
  ]);
  const openReports = bareReports.map((r) => ({ ...r, photo: photos.get(r.id) }));
  const videos: QueueVideo[] = waiting.map((k) => ({ ...k, watch: clipLinks?.data?.find((l) => l.path === k.path)?.signedUrl || null }));
  // only the fields shown are kept: the member list also says whether an account has an email, which is never shown here
  const newestMembers = ((newest.data ?? []) as MemberRow[]).map(({ id, username, avatar, joined_at, last_active_at, status }) => ({ id, username, avatar, joined_at, last_active_at, status }));
  const onlineNow = ((online.data ?? []) as MemberRow[]).map(({ id, username, avatar, last_active_at }) => ({ id, username, avatar, last_active_at }));
  const service = supabaseService();

  // a reported update's video is kept while the report waits, even when the post or the account is gone: then only the service key can still make a link
  const kept = [...new Set(reportedItems.flatMap((it) => (it.kind === "post" ? readSnapshot(it.snapshot, it.author_id).videos : [])))];
  const keptLinks = kept.length ? await (service ?? supabase).storage.from(CLIP_BUCKET).createSignedUrls(kept, 3600) : null;
  const watch = Object.fromEntries((keptLinks?.data ?? []).flatMap((l) => (l.path && l.signedUrl ? [[l.path, l.signedUrl]] : [])));
  const contentItems = reportedItems.map((it) => (it.kind === "post" ? { ...it, watch } : it));

  let items: QueueItem[] = [];
  if (!error) {
    items = await Promise.all(
      ((rows ?? []) as Omit<QueueItem, "preview">[]).map(async (r) => {
        let preview = r.picture_url;
        if (r.source === "held" && r.review_path && service) {
          const signed = await service.storage.from(REVIEW_BUCKET).createSignedUrl(r.review_path, 600);
          preview = signed.data?.signedUrl ?? null;
        }
        return { ...r, preview };
      }),
    );
  }

  // a held story's photo is kept privately (20261217040000): show it through a short-lived link
  let storyItems = (reportedStories.data ?? []) as QueueStory[];
  if (service && storyItems.length) {
    storyItems = await Promise.all(
      storyItems.map(async (st) => {
        const path = st.photo_url?.split("/storage/v1/object/public/avatars/")[1];
        if (!path) return st;
        const signed = await service.storage.from(REVIEW_BUCKET).createSignedUrl(path, 600);
        return signed.data?.signedUrl ? { ...st, photo_url: signed.data.signedUrl } : st;
      }),
    );
  }

  // the daily story clean-up records each run; quiet for 36 hours means it is not running
  const sweep = jobs.error ? null : ((jobs.data ?? []) as { name: string; hours_since: number }[]).find((j) => j.name === "stories");
  const sweepLate = !jobs.error && (!sweep || Number(sweep.hours_since) > 36);
  // and the nightly clean-up of deleted accounts' pictures (20261217060000)
  const pictureSweep = jobs.error ? null : ((jobs.data ?? []) as { name: string; hours_since: number }[]).find((j) => j.name === "pictures");
  const pictureSweepLate = !jobs.error && (!pictureSweep || Number(pictureSweep.hours_since) > 36);

  return (
    <div className="flex flex-col gap-4 max-w-[960px]">
      <PageHead kicker="Admins only" title="Admin" />
      <nav aria-label="On this page" className="flex flex-wrap gap-1.5 -mt-1">
        {JUMPS.filter(([id]) => id !== "videos" || clipsOn).map(([id, label]) => (
          <a key={id} href={`#${id}`} className="rounded-full border border-line-soft bg-raised/40 px-3 py-1 text-tiny text-ink-2 no-underline hover:text-[#ffd166] hover:border-[rgba(255,209,102,0.55)]">
            {label}
          </a>
        ))}
      </nav>

      <h2 id="numbers" className={H2}>Numbers</h2>
      {s ? (
        <ul className="m-0 p-0 list-none grid gap-2 grid-cols-[repeat(auto-fill,minmax(150px,1fr))]">
          <Stat label="Members" n={s.users_total} />
          <Stat label="Joined today" n={s.users_new_today} />
          <Stat label="Joined this week" n={joined?.counts[0]} plus={joined?.plus[0]} />
          <Stat label="Joined in 30 days" n={joined?.counts[1]} plus={joined?.plus[1]} />
          <Stat label="On now" n={s.users_online} hint="active in the last 5 minutes" />
          <Stat label="Active today" n={active?.counts[0]} plus={active?.plus[0]} hint="in the last 24 hours" />
          <Stat label="Active this week" n={active?.counts[1]} plus={active?.plus[1]} hint="in the last 7 days" />
          <Stat label="Phrases waiting" n={s.phrase_queue_pending} gold href="#phrases" />
          <Stat label="Open reports" n={s.reports_open} gold href="#reports" />
          {clipsOn && !clipsError && <Stat label="Videos waiting" n={videos.length} gold href="#videos" />}
          <Stat label="Messages today" n={s.messages_today} />
          <Stat label="Suspended" n={s.users_suspended} />
          <Stat label="Banned" n={s.users_banned} />
          <Stat label="Admins" n={s.admins} />
        </ul>
      ) : (
        <Notice>The numbers did not load{stats.error ? `: ${stats.error.message}` : "."}</Notice>
      )}

      <h2 id="phrases" className={`${H2} mt-4`}>Phrases for the database</h2>
      {pendingPhrases.error || approvedPhrases.error || progress.error ? (
        <Notice>The phrase database queue did not load: {(pendingPhrases.error ?? approvedPhrases.error ?? progress.error)?.message}</Notice>
      ) : (
        <PhraseDesk progress={progress.data} pending={(pendingPhrases.data ?? []) as QueuePhrase[]} approved={(approvedPhrases.data ?? []) as QueuePhrase[]} />
      )}

      <h2 id="reports" className={`${H2} mt-4`}>Reports</h2>
      <DiscordPing ready={!!discordWebhook(process.env.DISCORD_REPORTS_WEBHOOK)} />
      {(reports.error ?? reviewing.error) ? <Notice>Member reports did not load: {(reports.error ?? reviewing.error)?.message}</Notice> : <ReportDesk items={openReports} />}

      <h2 id="members" className={`${H2} mt-4`}>Members</h2>
      <div className="grid gap-3 desk:grid-cols-2">
        <section className="surface-card p-3 flex flex-col gap-2 text-small">
          <span className="microcap">Newest</span>
          {newestMembers.length ? (
            <ul className="m-0 p-0 list-none flex flex-col gap-1.5">
              {newestMembers.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-2 min-w-0">
                  <MemberLink id={m.id} name={m.username} avatar={m.avatar} online={m.last_active_at}>
                    {m.status && m.status !== "active" && <span className="text-tiny text-danger-text">{m.status}</span>}
                  </MemberLink>
                  <When iso={m.joined_at} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="m-0 text-ink-3">{newest.error ? `Did not load: ${newest.error.message}` : "No members yet."}</p>
          )}
        </section>
        <section className="surface-card p-3 flex flex-col gap-2 text-small">
          <span className="microcap">On now · {onlineNow.length}</span>
          {onlineNow.length ? (
            <ul className="m-0 p-0 list-none flex flex-wrap gap-x-4 gap-y-1.5">
              {onlineNow.slice(0, 30).map((m) => (
                <li key={m.id} className="min-w-0">
                  <MemberLink id={m.id} name={m.username} avatar={m.avatar} online />
                </li>
              ))}
              {onlineNow.length > 30 && <li className="text-tiny text-ink-3">and {onlineNow.length - 30} more</li>}
            </ul>
          ) : (
            <p className="m-0 text-ink-3">{online.error ? `Did not load: ${online.error.message}` : "Nobody in the last 5 minutes."}</p>
          )}
        </section>
      </div>

      <h2 id="pictures" className={`${H2} mt-4`}>Pictures</h2>
      {error ? (
        <Notice>The picture review queue is not set up yet: run migration 20261215010000_picture_review.sql.</Notice>
      ) : (
        <>
          {!service && <Notice>The server&rsquo;s service key is not set, so held pictures cannot be shown or approved, and borderline uploads are refused instead of held.</Notice>}
          {pictureSweepLate && (
            <Notice>
              {pictureSweep
                ? "The nightly clean-up of deleted accounts' pictures has not finished a run in the last 36 hours, so their pictures are still in storage. Check that CRON_SECRET and SUPABASE_SECRET_KEY are set on the host."
                : "The nightly clean-up of deleted accounts' pictures has not reported a run yet. That is expected for a day after migration 20261217060000; after that, check that CRON_SECRET and SUPABASE_SECRET_KEY are set on the host."}
            </Notice>
          )}
          <ModerationQueue items={items} />
        </>
      )}
      {clipsOn && (
        <>
          <h2 id="videos" className={`${H2} mt-4`}>Videos</h2>
          {clipsError ? <Notice>The videos did not load: {clipsError.message}</Notice> : <VideoQueue items={videos} />}
        </>
      )}
      <h2 id="stories" className={`${H2} mt-4`}>Stories</h2>
      {reportedStories.error ? (
        <Notice>The story queue is not set up yet: run migration 20261216020000_social_stories.sql.</Notice>
      ) : (
        <>
          {sweepLate && (
            <Notice>
              {sweep
                ? "The daily story clean-up has not run in the last 36 hours, so old story photos are not being deleted. Check that CRON_SECRET and SUPABASE_SECRET_KEY are set on the host."
                : "The daily story clean-up has not reported a run yet. That is expected for a day after the stories migration; after that, check that CRON_SECRET and SUPABASE_SECRET_KEY are set on the host."}
            </Notice>
          )}
          <StoryQueue items={storyItems} />
        </>
      )}
      <h2 id="content" className={`${H2} mt-4`}>Updates, comments, notes, phrases, profiles and films</h2>
      {reportedContent.error ? (
        <Notice>This queue is not set up yet: run migration 20261217010000_content_reports.sql.</Notice>
      ) : (
        <>
          {moviesError && <Notice>Reports about Movies did not load: {moviesError.message}</Notice>}
          {commentsError && <Notice>Reports about comments did not load: {commentsError.message}</Notice>}
          <ContentQueue items={contentItems} />
        </>
      )}
      <h2 id="discover" className={`${H2} mt-4`}>Discover</h2>
      {edits.error && <Notice>Project edits could not load.</Notice>}
      {projectsOff ? (
        <Notice>The Discover queue is not set up yet: run migration 20261215030000_social_discover.sql.</Notice>
      ) : (
        <ProjectQueue edits={edits.data ?? []} pending={pending.map(withTeam)} reported={reported.map(withTeam)} />
      )}
      <h2 id="streams" className={`${H2} mt-4`}>Streams</h2>
      <StreamDesk />
    </div>
  );
}

const H2 = "display m-0 text-[1.9rem] leading-none scroll-mt-20";
const JUMPS = [
  ["numbers", "Numbers"],
  ["phrases", "Phrases"],
  ["reports", "Reports"],
  ["members", "Members"],
  ["pictures", "Pictures"],
  ["videos", "Videos"],
  ["stories", "Stories"],
  ["content", "Updates & comments"],
  ["discover", "Discover"],
  ["streams", "Streams"],
] as const;

interface Stats {
  users_total: number;
  users_online: number;
  users_new_today: number;
  reports_total: number;
  reports_open: number;
  users_banned: number;
  users_suspended: number;
  admins: number;
  messages_today: number;
  rejections_today: number;
  phrase_queue_pending: number;
}

/** A row of admin_users / admin_online, as far as this page reads it (admin_users also says whether an account has an email: never read here). */
interface MemberRow {
  id: string;
  username: string;
  avatar: string | null;
  joined_at: string;
  last_active_at: string | null;
  status: string | null;
}

/**
 * The photo on each reported message, by report, as a link that works for
 * ten minutes. admin_report_photo says which report has one, a report at a
 * time, so only the newest are asked about; where the database does not know
 * photos in chats yet, the first answer says so and nothing more is asked.
 */
async function photosOn(supabase: Awaited<ReturnType<typeof supabaseServer>>, reports: QueueReport[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const [first, ...rest] = reports.slice(0, 100);
  if (!first) return out;
  const ask = (r: QueueReport) => supabase.rpc("admin_report_photo", { report: r.id });
  const one = await ask(first);
  if (one.error) return out;
  const paths = [one, ...(await Promise.all(rest.map(ask)))].map((a) => (typeof a.data === "string" ? a.data : null));
  const wanted = [...new Set(paths.filter((p) => p !== null))];
  if (!wanted.length) return out;
  const { data } = await supabase.storage.from(CHAT_PHOTOS).createSignedUrls(wanted, 600);
  const links = new Map((data ?? []).map((l) => [l.path, l.signedUrl]));
  [first, ...rest].forEach((r, i) => {
    const link = links.get(paths[i]);
    if (link) out.set(r.id, link);
  });
  return out;
}

const DAY = 86_400_000;
const PAGE = 200;
const CAP = 1000;

/**
 * How many members joined (or were last active) within each window, by
 * reading admin_users newest first, 200 at a time, until a page goes past
 * the longest window. It stops at 1,000 members; a window still full at
 * that point is shown with a + (at least that many).
 */
async function countWithin(supabase: Awaited<ReturnType<typeof supabaseServer>>, sort: "recent" | "active", field: "joined_at" | "last_active_at", windows: number[]) {
  const now = Date.now();
  const oldest = now - Math.max(...windows);
  const counts = windows.map(() => 0);
  let seen = 0;
  let capped = false;
  for (;;) {
    const { data, error } = await supabase.rpc("admin_users", { q: null, sort, status_filter: null, lim: PAGE, off: seen });
    if (error) return null;
    const rows = (data ?? []) as MemberRow[];
    let past = false;
    for (const r of rows) {
      const at = r[field] ? new Date(r[field] as string).getTime() : NaN;
      if (!(at >= oldest)) {
        past = true;
        break;
      }
      windows.forEach((w, i) => {
        if (at >= now - w) counts[i]++;
      });
      seen++;
    }
    if (past || rows.length < PAGE) break;
    if (seen >= CAP) {
      capped = true;
      break;
    }
  }
  return { counts, plus: counts.map((c) => capped && c === seen) };
}

function Stat({ label, n, plus, hint, gold, href }: { label: string; n: number | null | undefined; plus?: boolean; hint?: string; gold?: boolean; href?: string }) {
  const lit = gold && !!n;
  const body = (
    <>
      <span className={`num text-[1.6rem] leading-none ${lit ? "text-[#ffd166]" : "text-ink-1"}`}>
        {n === null || n === undefined ? "–" : n.toLocaleString("en-GB")}
        {plus ? "+" : ""}
      </span>
      <span className="text-tiny text-ink-3">{label}</span>
    </>
  );
  const box = `surface-card p-3 flex flex-col gap-1.5 no-underline ${lit ? "shadow-[0_0_0_1px_rgba(255,209,102,0.45),0_0_16px_-6px_rgba(255,209,102,0.7)]" : ""}`;
  return (
    <li title={hint}>
      {href ? (
        <a href={href} className={`${box} hover:brightness-110`}>
          {body}
        </a>
      ) : (
        <div className={box}>{body}</div>
      )}
    </li>
  );
}
