"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { miniBtn } from "@/components/form-styles";
import { Confirm } from "@/components/community/ui";
import { pictureAt } from "./snapshot";

/** One video waiting (admin_clip_queue): the post it is on (none when its member deleted it before anybody looked), and `watch`, a link made for the admin looking that works for an hour. */
export interface QueueVideo {
  id: string;
  path: string;
  type: string;
  bytes: number;
  seconds: number | null;
  created_at: string;
  post_id: string | null;
  words: string | null;
  still: string | null;
  author_id: string;
  author_name: string;
  author_status: string | null;
  watch: string | null;
}

const length = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
const size = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

/** Members' videos for Sync, oldest first. Nobody but their author can play one until an admin lets it up here. */
export function VideoQueue({ items }: { items: QueueVideo[] }) {
  // a decided video's card goes at once: what came of it is said above the others
  const [said, setSaid] = useState<string | null>(null);
  return (
    <>
      <p role="status" className={said ? "m-0 text-small text-ink-2" : "sr-only"}>
        {said}
      </p>
      {items.length ? (
        <ul className="m-0 p-0 list-none grid gap-3 grid-cols-[repeat(auto-fill,minmax(280px,1fr))]">
          {items.map((it) => (
            <Item key={it.id} it={it} onDecided={setSaid} />
          ))}
        </ul>
      ) : (
        <p className="m-0 text-small text-ink-3">Nothing waiting. Videos members post on Sync wait here until you let them up.</p>
      )}
    </>
  );
}

function Item({ it, onDecided }: { it: QueueVideo; onDecided: (said: string) => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [stuck, setStuck] = useState(false);
  // every refresh of the page makes new links: keep the first, or the video being watched starts again
  const [first] = useState(it.watch);
  const watch = first ?? it.watch;
  // the still is the post's photo, in the public bucket
  const still = it.still?.split("/storage/v1/object/public/avatars/")[1];
  const about = [it.seconds === null ? null : length(Number(it.seconds)), size(Number(it.bytes))].filter(Boolean).join(" · ");

  async function decide(action: "approve" | "remove", ban = false) {
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch("/api/admin/clips", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: it.id, action, ban }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string; warning?: string };
      if (!res.ok) throw new Error(body.error || "That did not work. Try again.");
      onDecided(body.warning ?? (action === "approve" ? `The video by ${it.author_name} is up: everybody can watch it now.` : `The video by ${it.author_name} is down${it.post_id ? ", and so is the post it was on" : ""}.`));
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
        <span className="microcap">Waiting for your OK</span>
        {/* the server and the browser format a date in their own locale and zone */}
        <time dateTime={it.created_at} suppressHydrationWarning className="text-tiny text-ink-4">
          {new Date(it.created_at).toLocaleString("en-GB")}
        </time>
      </div>
      <div className="relative rounded-tile border border-line-soft overflow-hidden bg-page-base min-h-[120px] grid place-items-center">
        {watch ? (
          <video
            controls
            playsInline
            preload="none"
            src={watch}
            poster={still ? pictureAt(still) : undefined}
            onError={() => setStuck(true)}
            onLoadedMetadata={() => setStuck(false)}
            aria-label={`Video by ${it.author_name}`}
            className="block w-full max-h-[320px] bg-black"
          />
        ) : (
          <span className="text-tiny text-ink-4">The video could not be opened. Reload the page to try again.</span>
        )}
      </div>
      {stuck && (
        <p role="alert" className="m-0 text-tiny text-danger-text">
          The video did not play. Reload the page, or open it in another browser.
        </p>
      )}
      {!it.post_id && <p className="m-0 text-tiny text-ink-3">Its member has deleted the post since. Take the video down to delete the file as well.</p>}
      {it.words && <p className="m-0 whitespace-pre-wrap break-words border border-line-soft bg-menu-2 p-2 text-ink-1">{it.words}</p>}
      <p className="m-0">
        By{" "}
        <Link href={`/members/${it.author_id}`} className="text-ink-1">
          {it.author_name}
        </Link>
        {it.author_status && it.author_status !== "active" && <span className="text-danger-text"> · {it.author_status}</span>}
        <span className="num text-tiny text-ink-3 whitespace-nowrap"> · {about}</span>
      </p>
      <div className="flex flex-wrap gap-2 pt-1">
        {it.post_id && (
          <button type="button" disabled={busy || !watch} onClick={() => void decide("approve")} className={miniBtn}>
            Let it up
          </button>
        )}
        <Confirm label="Take it down" confirm="Take it down?" danger onConfirm={() => decide("remove")} />
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (window.confirm(`Take this video down and permanently ban ${it.author_name}?`)) void decide("remove", true);
          }}
          className={`${miniBtn} text-danger-text`}
        >
          Take down and ban
        </button>
      </div>
      {note && (
        <p role="alert" className="m-0 text-tiny text-danger-text">
          {note}
        </p>
      )}
    </li>
  );
}
