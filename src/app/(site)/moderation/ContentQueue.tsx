"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { miniBtn } from "@/components/form-styles";
import { CONTENT_REASONS, type ContentKind } from "@/lib/community/content-report";
import { ReportedPicture, ReportedVideo, ReportedWords } from "./ReportedPicture";
import { pictureAt, readSnapshot } from "./snapshot";

export interface QueueContent {
  kind: ContentKind;
  target_id: string;
  author_id: string | null;
  author_name: string | null;
  author_status: string | null;
  snapshot: string;
  still_there: boolean;
  reasons: string[] | null;
  details: string[] | null;
  report_count: number;
  first_report: string;
  /** Links to the videos the report kept, by path, made for the admin looking. */
  watch?: Record<string, string>;
}

const KIND: Record<ContentKind, { title: string; remove: string }> = {
  post: { title: "Update", remove: "Remove update" },
  note: { title: "Headline note", remove: "Remove note" },
  phrase: { title: "Published phrase", remove: "Remove phrase" },
  profile: { title: "Profile name and links", remove: "Clear links" },
  movie_tape: { title: "Film on the Movies shelves", remove: "Remove film" },
  movie_segment: { title: "Film segment", remove: "Remove segment" },
  movie_comment: { title: "Film comment", remove: "Remove comment" },
  comment: { title: "Comment on Sync", remove: "Remove comment" },
  story_comment: { title: "Comment on a story", remove: "Remove comment" },
};
/** What became of a thing that is no longer there, where its author may not be the one who deleted it. */
const GONE: Partial<Record<ContentKind, string>> = { movie_tape: "no longer on the shelves", movie_segment: "since deleted", movie_comment: "since deleted", comment: "since deleted", story_comment: "no longer there" };
const REASON = Object.fromEntries(CONTENT_REASONS);

/** Reported updates, headline notes, phrases, profiles, comments on Sync and under stories, and the films, segments and comments in Movies: the words as reported, why, and the buttons that decide. */
export function ContentQueue({ items }: { items: QueueContent[] }) {
  // a decided card goes at once: what came of it is said above the others, or a ban that failed would never be read
  const [said, setSaid] = useState<{ text: string; bad: boolean } | null>(null);
  return (
    <>
      <p role="status" className={said ? `m-0 text-small ${said.bad ? "text-danger-text" : "text-ink-2"}` : "sr-only"}>
        {said?.text}
      </p>
      {items.length ? (
        <ul className="m-0 p-0 list-none grid gap-3 grid-cols-[repeat(auto-fill,minmax(280px,1fr))]">
          {items.map((it) => (
            <Item key={`${it.kind}:${it.target_id}`} it={it} onDecided={(text, bad) => setSaid({ text, bad })} />
          ))}
        </ul>
      ) : (
        <p className="m-0 text-small text-ink-3">Nothing waiting. Reported updates, comments, notes, phrases, profile links and films appear here.</p>
      )}
    </>
  );
}

function Item({ it, onDecided }: { it: QueueContent; onDecided: (said: string, bad: boolean) => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  // a kind from a newer database than this page: it must not take the whole page away
  const k = KIND[it.kind] ?? { title: "Something else", remove: "Remove it" };
  // a film's words come from Wikipedia: the member only added it
  const film = it.kind === "movie_tape";
  // an update or a comment may be a picture: show it, not its address
  const told = it.kind === "post" || it.kind === "comment" || it.kind === "story_comment" ? readSnapshot(it.snapshot, it.author_id) : { words: it.snapshot, pictures: [], videos: [], post: null };
  // a report keeps an update's words, photo and video: a link or a find on it is only seen on the post
  const post = it.still_there ? (it.kind === "post" ? it.target_id : told.post) : null;
  const who = it.author_name ?? "a deleted account";

  async function decide(action: "remove" | "dismiss", ban = false) {
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch("/api/admin/content", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: it.kind, id: it.target_id, action, ban }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string; warning?: string };
      if (!res.ok) throw new Error(body.error || "That did not work.");
      onDecided(body.warning ?? `${action === "remove" ? "Removed" : "Kept"}: ${k.title.toLowerCase()} by ${who}.`, Boolean(body.warning));
      router.refresh();
    } catch (e) {
      setNote((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="surface-card p-3 flex flex-col gap-2 text-small">
      <div className="flex items-center justify-between gap-2">
        <span className="microcap">
          {k.title} · reported{it.report_count > 1 ? ` ×${it.report_count}` : ""}
        </span>
        <time dateTime={it.first_report} suppressHydrationWarning className="text-tiny text-ink-4">
          {new Date(it.first_report).toLocaleString("en-GB")}
        </time>
      </div>
      {told.words && <ReportedWords words={told.words} minor={it.reasons?.includes("minor")} />}
      {!told.words && !told.pictures.length && !told.videos.length && <p className="m-0 text-tiny text-ink-3">No words{post ? ": see the post for what is on it" : ""}.</p>}
      {told.pictures.map((path) => (
        <ReportedPicture key={path} src={pictureAt(path)} minor={it.reasons?.includes("minor")} />
      ))}
      {told.videos.map((path) => (
        <ReportedVideo key={path} src={it.watch?.[path] ?? null} minor={it.reasons?.includes("minor")} />
      ))}
      <p className="m-0">
        {film ? "Added by" : "By"}{" "}
        {it.author_id ? (
          <Link href={`/members/${it.author_id}`} className="text-ink-1">
            {who}
          </Link>
        ) : (
          who
        )}
        {it.author_status && it.author_status !== "active" && <span className="text-danger-text"> · {it.author_status}</span>}
        {post && (
          <>
            {" "}
            ·{" "}
            <Link href={`/sync?post=${post}`} className="text-ink-1">
              See the post
            </Link>
          </>
        )}
        {!it.still_there && <span className="text-ink-3"> · {GONE[it.kind] ?? "since deleted by its author"}</span>}
      </p>
      {film && it.still_there && (
        <p className="m-0 text-tiny text-ink-3">The words are Wikipedia’s, not the member’s. Removing the film also removes what members wrote about it, and it stays off the shelves until an administrator adds it again.</p>
      )}
      {!!it.reasons?.length && <p className="m-0 text-tiny text-ink-3">Why: {it.reasons.map((r) => REASON[r] ?? r).join(", ")}</p>}
      {it.details?.map((d, i) => (
        <p key={i} className="m-0 overflow-hidden text-tiny text-ink-2 italic break-words">
          <bdi>“{d}”</bdi>
        </p>
      ))}
      <div className="flex flex-wrap gap-2 pt-1">
        <button type="button" disabled={busy} onClick={() => void decide("remove")} className={miniBtn}>
          {it.still_there ? k.remove : "Close it"}
        </button>
        <button type="button" disabled={busy} onClick={() => void decide("dismiss")} className={miniBtn}>
          Keep it
        </button>
        {it.author_id && !film && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (window.confirm(`Remove this and permanently ban ${who}?`)) void decide("remove", true);
            }}
            className={`${miniBtn} text-danger-text`}
          >
            Remove and ban
          </button>
        )}
      </div>
      {note && <p className="m-0 text-tiny text-danger-text">{note}</p>}
    </li>
  );
}
