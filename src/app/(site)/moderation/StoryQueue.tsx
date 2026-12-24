"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { miniBtn } from "@/components/form-styles";
import { REASON_LABEL } from "@/lib/community/picture-report";
import st from "@/components/social/stories.module.css";

export interface QueueStory {
  id: string;
  user_id: string;
  owner_name: string;
  owner_status: string | null;
  body: string | null;
  photo_url: string | null;
  bg: string;
  audience: "members" | "friends";
  withdrawn: boolean;
  created_at: string;
  expires_at: string;
  reasons: string[] | null;
  details: string[] | null;
  report_count: number;
  first_report: string;
  /** Who reported it, each with how many of their earlier story reports were dismissed (20261217040000 on). */
  reporters?: string[] | null;
}

/** Reported stories: each with why it is here and the buttons that decide it. Waiting ones are kept past their 24 hours. */
export function StoryQueue({ items }: { items: QueueStory[] }) {
  if (!items.length) return <p className="m-0 text-small text-ink-3">Nothing waiting. Reported stories appear here.</p>;
  return (
    <ul className="m-0 p-0 list-none grid gap-3 grid-cols-[repeat(auto-fill,minmax(260px,1fr))]">
      {items.map((it) => (
        <Item key={it.id} it={it} />
      ))}
    </ul>
  );
}

function Item({ it }: { it: QueueStory }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [show, setShow] = useState(!it.reasons?.includes("minor"));

  async function decide(action: "remove" | "dismiss", ban = false) {
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch("/api/admin/stories", {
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
        <span className="microcap">Reported{it.report_count > 1 ? ` ×${it.report_count}` : ""}</span>
        <time dateTime={it.first_report} suppressHydrationWarning className="text-tiny text-ink-4">
          {new Date(it.first_report).toLocaleString("en-GB")}
        </time>
      </div>
      <div className={`${st.wrap} ${st.preview} ${it.photo_url ? "" : st.ground}`} style={{ height: 260 }} data-bg={it.photo_url ? undefined : it.bg}>
        {it.photo_url && show ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={it.photo_url} alt="" referrerPolicy="no-referrer" className={st.photo} />
            {it.body && <p className={`${st.caption} m-0`}>{it.body}</p>}
          </>
        ) : it.photo_url ? (
          <button type="button" onClick={() => setShow(true)} className={st.pick}>
            Reported as involving a minor. Show anyway
          </button>
        ) : (
          <p className={`${st.words} m-0`}>{it.body}</p>
        )}
      </div>
      <p className="m-0">
        Story by{" "}
        <Link href={`/members/${it.user_id}`} className="text-ink-1">
          {it.owner_name}
        </Link>
        {it.owner_status && it.owner_status !== "active" && <span className="text-danger-text"> · {it.owner_status}</span>}
        <span className="text-ink-3"> · {it.audience === "friends" ? "friends only" : "members"}</span>
        {it.withdrawn && <span className="text-ink-3"> · taken down by its author</span>}
      </p>
      {!!it.reasons?.length && <p className="m-0 text-tiny text-ink-3">Why: {it.reasons.map((r) => REASON_LABEL[r] ?? r).join(", ")}</p>}
      {!!it.reporters?.length && <p className="m-0 text-tiny text-ink-3">Reported by: {it.reporters.join(", ")}</p>}
      {it.details?.map((d, i) => (
        <p key={i} className="m-0 overflow-hidden text-tiny text-ink-2 italic break-words">
          <bdi>“{d}”</bdi>
        </p>
      ))}
      <div className="flex flex-wrap gap-2 pt-1">
        <button type="button" disabled={busy} onClick={() => void decide("remove")} className={miniBtn}>
          Remove story
        </button>
        <button type="button" disabled={busy} onClick={() => void decide("dismiss")} className={miniBtn}>
          Keep it
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (window.confirm(`Remove this story and permanently ban ${it.owner_name}?`)) void decide("remove", true);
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
