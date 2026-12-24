"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { miniBtn } from "@/components/form-styles";
import { REASON_LABEL } from "@/lib/community/picture-report";

export interface QueueItem {
  id: string;
  user_id: string;
  owner_name: string;
  owner_status: string | null;
  kind: "avatar" | "banner" | "post";
  source: "held" | "report";
  review_path: string | null;
  picture_url: string | null;
  post_id: string | null;
  reasons: string[] | null;
  details: string[] | null;
  report_count: number;
  scores: { sexual?: number; minors?: number; graphic?: number } | null;
  created_at: string;
  preview: string | null;
}

const KIND = { avatar: "Profile picture", banner: "Header", post: "Post photo" } as const;
const pct = (n: number | undefined) => (typeof n === "number" ? `${Math.round(n * 100)}%` : "–");

/** The queue: each picture with why it is here and the buttons that decide it. */
export function ModerationQueue({ items }: { items: QueueItem[] }) {
  if (!items.length) return <p className="m-0 text-small text-ink-3">Nothing waiting. Held and reported pictures appear here.</p>;
  return (
    <ul className="m-0 p-0 list-none grid gap-3 grid-cols-[repeat(auto-fill,minmax(280px,1fr))]">
      {items.map((it) => (
        <Item key={it.id} it={it} />
      ))}
    </ul>
  );
}

function Item({ it }: { it: QueueItem }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [show, setShow] = useState(!it.reasons?.includes("minor"));

  async function decide(action: "approve" | "remove" | "dismiss", ban = false) {
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch("/api/admin/pictures", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: it.id, action, ban }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string; warning?: string };
      if (!res.ok) throw new Error(body.error || "That did not work.");
      if (body.warning) setNote(body.warning);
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
        <span className="microcap">{it.source === "held" ? "Held for review" : `Reported${it.report_count > 1 ? ` ×${it.report_count}` : ""}`}</span>
        {/* the server and the browser format a date in their own locale and zone */}
        <time dateTime={it.created_at} suppressHydrationWarning className="text-tiny text-ink-4">
          {new Date(it.created_at).toLocaleString("en-GB")}
        </time>
      </div>
      <div className="relative rounded-tile border border-line-soft overflow-hidden bg-page-base min-h-[120px] grid place-items-center">
        {it.preview && show ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={it.preview} alt="" referrerPolicy="no-referrer" className="max-h-[260px] w-auto max-w-full" />
        ) : it.preview ? (
          <button type="button" onClick={() => setShow(true)} className={miniBtn}>
            Reported as involving a minor. Show anyway
          </button>
        ) : (
          <span className="text-tiny text-ink-4">Picture not available</span>
        )}
      </div>
      <p className="m-0">
        {KIND[it.kind]} of{" "}
        <Link href={`/members/${it.user_id}`} className="text-ink-1">
          {it.owner_name}
        </Link>
        {it.owner_status && it.owner_status !== "active" && <span className="text-danger-text"> · {it.owner_status}</span>}
      </p>
      {it.source === "held" && it.scores && (
        <p className="m-0 text-tiny text-ink-3">
          Automatic check: sexual {pct(it.scores.sexual)}, minors {pct(it.scores.minors)}, graphic {pct(it.scores.graphic)}
        </p>
      )}
      {!!it.reasons?.length && <p className="m-0 text-tiny text-ink-3">Why: {it.reasons.map((r) => REASON_LABEL[r] ?? r).join(", ")}</p>}
      {it.details?.map((d, i) => (
        <p key={i} className="m-0 overflow-hidden text-tiny text-ink-2 italic break-words">
          <bdi>“{d}”</bdi>
        </p>
      ))}
      <div className="flex flex-wrap gap-2 pt-1">
        {it.source === "held" ? (
          <>
            <button type="button" disabled={busy || !it.preview} onClick={() => void decide("approve")} className={miniBtn}>
              Approve
            </button>
            <button type="button" disabled={busy} onClick={() => void decide("remove")} className={miniBtn}>
              Reject
            </button>
          </>
        ) : (
          <>
            <button type="button" disabled={busy} onClick={() => void decide("remove")} className={miniBtn}>
              Remove picture
            </button>
            <button type="button" disabled={busy} onClick={() => void decide("dismiss")} className={miniBtn}>
              Keep it
            </button>
          </>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (window.confirm(`Remove this picture and permanently ban ${it.owner_name}?`)) void decide("remove", true);
          }}
          className={`${miniBtn} text-danger-text`}
        >
          Remove and ban
        </button>
      </div>
      {note && <p className="m-0 text-tiny text-danger-text">{note}</p>}
    </li>
  );
}
