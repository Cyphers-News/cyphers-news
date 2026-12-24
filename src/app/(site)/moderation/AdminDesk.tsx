"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { REPORT_REASONS } from "@/lib/community/types";
import { lineFor } from "@/lib/moderation/phrase-export";
import { miniBtn, primaryBtn } from "@/components/form-styles";
import { Confirm, CypherTag, Tabs, When } from "@/components/community/ui";
import { onlyPhoto } from "@/lib/uploads/chat-photos";
import { ReportedPicture, ReportedWords } from "./ReportedPicture";

/**
 * The Admin page's own desks: phrases members put forward
 * for the phrase database, and member reports. Each button posts to
 * /api/admin/review, which hands the decision to the database's own admin
 * functions (admin_phrase_decide, admin_report_status: admins only, and
 * logged). Nothing here holds or shows an email.
 */

const REASON = new Map(REPORT_REASONS);

export interface QueuePhrase {
  id: string;
  status: string;
  phrase: string;
  cipher: string | null;
  value: number | null;
  user_id: string | null;
  contributor_name: string | null;
  heart_count: number;
  like_count: number;
  laugh_count: number;
  ccru_count: number;
  total_count: number;
  final_text: string | null;
  reviewed_by_name: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface QueueReport {
  id: string;
  created_at: string;
  status: string;
  reporter_id: string | null;
  reporter_name: string | null;
  reported_id: string | null;
  reported_name: string | null;
  reason: string | null;
  detail: string | null;
  action_requested: string | null;
  message_body: string | null;
  admin_note: string | null;
  handled_by_name: string | null;
  handled_at: string | null;
  /** The photo on the reported message: a link made for the admin looking (admin_report_photo). */
  photo?: string;
}

async function review(body: Record<string, unknown>) {
  const res = await fetch("/api/admin/review", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const out = (await res.json().catch(() => ({}))) as { error?: string; done?: number; ids?: string[]; remaining?: number };
  if (!res.ok) throw new Error(out.error || "That did not work.");
  return out;
}

// ---------------------------------------------------------------- phrases

type Progress = { remaining: number; recent: number; exported: number };
export function PhraseDesk({ pending, approved, progress }: { pending: QueuePhrase[]; approved: QueuePhrase[]; progress: Progress }) {
  const [tab, setTab] = useState<"pending" | "approved">("pending");
  return (
    <div className="flex flex-col gap-3">
      <Tabs
        label="Phrase database queue"
        value={tab}
        onChange={setTab}
        items={[
          { key: "pending", label: "Waiting", count: pending.length },
          { key: "approved", label: "Approved, to add", count: progress.remaining },
        ]}
      />
      <p className="m-0 text-tiny text-ink-3 max-w-[60em]">
        {tab === "pending"
          ? "Three member reactions put a phrase here, or two if one is from the CCRU. Approval notifies the member and queues the phrase for the calculator."
          : "Copy this batch into public/db.txt and deploy it. Then check the live database to clear only the matching entries."}
      </p>
      {tab === "pending" ? (
        pending.length ? (
          <ul className="m-0 p-0 list-none grid gap-3 grid-cols-[repeat(auto-fill,minmax(280px,1fr))]">
            {pending.map((p) => (
              <PendingPhrase key={p.id} p={p} />
            ))}
          </ul>
        ) : (
          <p className="m-0 text-small text-ink-3">Nothing waiting. Phrases members put forward appear here.</p>
        )
      ) : (
        <ApprovedList rows={approved} progress={progress} />
      )}
    </div>
  );
}

function Counts({ p }: { p: QueuePhrase }) {
  const bits = [
    ["❤️", p.heart_count],
    ["👍", p.like_count],
    ["😂", p.laugh_count],
    ["📖", p.ccru_count],
  ] as const;
  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-tiny text-ink-3" title={`${p.total_count} reactions in all`}>
      {bits.map(([e, n]) => (
        <span key={e} className="inline-flex items-center gap-1">
          <span aria-hidden="true">{e}</span>
          <span className="num">{n}</span>
        </span>
      ))}
      <span className="num text-ink-4">· {p.total_count} in all</span>
    </span>
  );
}

function By({ id, name }: { id: string | null; name: string | null }) {
  const who = name || "a deleted account";
  return id ? (
    <Link href={`/members/${id}` as never} className="text-ink-1">
      {who}
    </Link>
  ) : (
    <span className="text-ink-2">{who}</span>
  );
}

function PendingPhrase({ p }: { p: QueuePhrase }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(() => lineFor(p));

  async function decide(decision: "approved" | "rejected", withText?: string) {
    setBusy(true);
    setNote(null);
    try {
      await review({ what: "phrase", id: p.id, decision, text: withText });
      router.refresh();
    } catch (e) {
      setNote((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const trimmed = text.trim();
  return (
    <li className="surface-card p-3 flex flex-col gap-2 text-small">
      <div className="flex items-center justify-between gap-2">
        <span className="microcap">Put forward</span>
        <When iso={p.created_at} />
      </div>
      <p className="m-0 text-[1.05rem] text-ink-1 break-words">{p.phrase}</p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <CypherTag name={p.cipher} value={p.value} />
        <span className="text-tiny text-ink-3">
          by <By id={p.user_id} name={p.contributor_name} />
        </span>
      </div>
      <Counts p={p} />
      {editing && (
        <label className="flex flex-col gap-1 text-tiny text-ink-3">
          As it goes into the database
          <input
            value={text}
            maxLength={500}
            onChange={(e) => setText(e.target.value)}
            className="w-full rounded-tile border border-line-ctrl bg-menu-2 px-2 py-1.5 text-small text-ink-1 focus:outline-none focus:border-primary"
          />
        </label>
      )}
      <div className="flex flex-wrap gap-2 pt-1">
        {editing ? (
          <>
            <button type="button" disabled={busy || !trimmed} onClick={() => void decide("approved", trimmed)} className={miniBtn}>
              Approve as written
            </button>
            <button type="button" disabled={busy} onClick={() => setEditing(false)} className={miniBtn}>
              Cancel
            </button>
          </>
        ) : (
          <>
            <button type="button" disabled={busy} onClick={() => void decide("approved")} className={miniBtn}>
              ✓ Approve
            </button>
            <button type="button" disabled={busy} onClick={() => setEditing(true)} className={miniBtn}>
              Edit, then approve
            </button>
            <Confirm label="Reject" confirm="Reject it?" danger onConfirm={() => decide("rejected")} />
          </>
        )}
      </div>
      {note && <p className="m-0 text-tiny text-danger-text">{note}</p>}
    </li>
  );
}

function ApprovedList({ rows: input, progress }: { rows: QueuePhrase[]; progress: Progress }) {
  const [busy, setBusy] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [result, setResult] = useState<{ ids: string[]; message: string } | null>(null);
  const rows = input.filter((row) => !result?.ids.includes(row.id));
  const router = useRouter();
  const [note, setNote] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const text = rows
    .map(lineFor)
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }))
    .join("\n");

  async function copy() {
    setNote(null);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setNote("Could not copy automatically: select the list and copy it by hand.");
    }
  }

  async function markExported() {
    if (busy || refreshing) return;
    setBusy(true);
    setNote(null);
    setCopied(false);
    try {
      const { done = 0, ids = [], remaining = progress.remaining - done } = await review({ what: "exported", ids: rows.map((r) => r.id) });
      const left = rows.length - done;
      setResult({
        ids,
        message: done
          ? `Verified and cleared ${done} of ${rows.length}. ${remaining} still approved.` +
            (left
              ? ` ${left} from this batch weren’t live and stayed in the queue.`
              : remaining
                ? " The list below is the next batch."
                : " Queue complete.")
          : "No matches in the live database yet. Nothing was cleared.",
      });
      startRefresh(() => router.refresh());
    } catch (e) {
      setNote((e as Error).message);
      startRefresh(() => router.refresh());
    } finally {
      setBusy(false);
    }
  }

  async function backToWaiting(id: string) {
    setNote(null);
    try {
      await review({ what: "phrase", id, decision: "pending" });
      router.refresh();
    } catch (e) {
      setNote((e as Error).message);
    }
  }

  return (
    <div className="surface-card p-3 flex flex-col gap-3 text-small">
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-ink-2">
        <strong className="text-primary">{progress.remaining} remaining</strong>
        <span>{progress.recent} exported in the last 24 hours</span>
        <span>{progress.exported} exported in total</span>
      </div>
      {result && !note && (
        <p role="status" className="m-0 text-ink-1 bg-lime-soft p-3 rounded-ctrl">
          {result.message}
        </p>
      )}
      {rows.length ? (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <b className="text-ink-1">
              Showing {rows.length} of {progress.remaining}
            </b>
            {progress.remaining > rows.length && (
              <span className="text-ink-2">{progress.remaining - rows.length} more behind this batch</span>
            )}
          </div>
          <textarea
            key={rows.map((r) => r.id).join(",")}
            readOnly
            value={text}
            rows={Math.min(12, Math.max(3, rows.length))}
            aria-label="Approved phrases, one a line, ready to paste into the phrase database"
            className="w-full resize-y rounded-tile border border-line-soft bg-menu-2 p-2 font-mono text-tiny text-ink-1"
          />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void copy()} className={miniBtn}>
              {copied ? "Copied ✓" : "📋 Copy the list"}
            </button>
            <button type="button" className={primaryBtn} disabled={busy || refreshing} onClick={markExported}>
              {busy ? "Checking the live site…" : refreshing ? "Updating list…" : "Check live & clear matches"}
            </button>
          </div>
          <details className="text-tiny text-ink-3">
            <summary className="cursor-pointer">Who approved what</summary>
            <ul className="m-0 mt-2 p-0 list-none flex flex-col gap-1.5">
              {rows.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-ink-1">{lineFor(r)}</span>
                  <span>
                    by <By id={r.user_id} name={r.contributor_name} />
                    {r.reviewed_by_name ? ` · approved by ${r.reviewed_by_name}` : ""}
                  </span>
                  <When iso={r.reviewed_at} />
                  <Confirm label="Back to waiting" confirm="Undo approval?" onConfirm={() => backToWaiting(r.id)} />
                </li>
              ))}
            </ul>
          </details>
        </>
      ) : (
        <p>{refreshing ? "Loading the next batch…" : "No approved entries waiting."}</p>
      )}
      {note && <p className="m-0 text-tiny text-danger-text">{note}</p>}
    </div>
  );
}

// ---------------------------------------------------------------- reports

export function ReportDesk({ items }: { items: QueueReport[] }) {
  if (!items.length)
    return (
      <p className="m-0 text-small text-ink-3">No open reports. Reports members send about each other and their messages appear here.</p>
    );
  return (
    <ul className="m-0 p-0 list-none grid gap-3 grid-cols-[repeat(auto-fill,minmax(280px,1fr))]">
      {items.map((r) => (
        <Report key={r.id} r={r} />
      ))}
    </ul>
  );
}

function Report({ r }: { r: QueueReport }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function setStatus(status: "reviewing" | "actioned" | "dismissed") {
    setBusy(true);
    setNote(null);
    try {
      await review({ what: "report", id: r.id, status });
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
        <span className={`microcap ${r.status === "reviewing" ? "text-[#ffd166]" : ""}`}>Report · {r.status}</span>
        <When iso={r.created_at} />
      </div>
      <p className="m-0">
        <By id={r.reporter_id} name={r.reporter_name} /> <span className="text-ink-3">reported</span>{" "}
        <By id={r.reported_id} name={r.reported_name} />
      </p>
      {r.reason && <p className="m-0 text-tiny text-ink-2">Why: {REASON.get(r.reason) ?? r.reason}</p>}
      {r.detail && (
        <p className="m-0 overflow-hidden text-tiny text-ink-2 italic break-words">
          <bdi>“{r.detail}”</bdi>
        </p>
      )}
      {/* a photo that came without words is stored with "📷 Photo": the picture says it */}
      {r.message_body && !(r.photo && onlyPhoto(r.message_body)) && <ReportedWords words={r.message_body} minor={r.reason === "minor"} />}
      {r.photo && <ReportedPicture src={r.photo} minor={r.reason === "minor"} />}
      {r.action_requested && <p className="m-0 text-tiny text-ink-3">Asked for: {r.action_requested}</p>}
      {r.admin_note && <p className="m-0 text-tiny text-ink-3">Note: {r.admin_note}</p>}
      {r.handled_by_name && (
        <p className="m-0 text-tiny text-ink-4">
          Picked up by {r.handled_by_name} <When iso={r.handled_at} />
        </p>
      )}
      <div className="flex flex-wrap gap-2 pt-1">
        {r.status === "open" && (
          <button type="button" disabled={busy} onClick={() => void setStatus("reviewing")} className={miniBtn}>
            I&rsquo;m on it
          </button>
        )}
        <Confirm label="Dealt with" confirm="Mark it dealt with?" onConfirm={() => setStatus("actioned")} />
        <Confirm label="Dismiss" confirm="Dismiss it?" onConfirm={() => setStatus("dismissed")} />
        {r.reported_id && (
          <Link href={`/members/${r.reported_id}` as never} className={`${miniBtn} no-underline`}>
            Their profile
          </Link>
        )}
      </div>
      {note && <p className="m-0 text-tiny text-danger-text">{note}</p>}
    </li>
  );
}
