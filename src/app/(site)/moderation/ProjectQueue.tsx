"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { call, adminProjects, categoryLabel, hostOf, REPORT_REASONS, type QueueProject } from "@/lib/social/api";
import { inputClass, miniBtn } from "@/components/form-styles";

const REASON = Object.fromEntries(REPORT_REASONS.map((r) => [r.key, r.label])) as Record<string, string>;

/**
 * Discover's queue for admins: projects waiting for a first check (approve
 * or decline, with a reason the member sees), and projects on show that
 * members have reported (take it down, or keep it and clear the reports).
 * Each decision is written to the admin log by the database.
 */
export function ProjectQueue({ pending, reported, edits }: { edits: Revision[]; pending: QueueProject[]; reported: QueueProject[] }) {
  return (
    <div className="flex flex-col gap-4">
      {edits.length > 0 && <h3 className="microcap m-0">Project edits · {edits.length}</h3>}
      {edits.map(e => <ReviewEdit key={e.id} edit={e} />)}
      {edits.length === 0 && pending.length === 0 && reported.length === 0 && <p className="m-0 text-small text-ink-3">Nothing waiting. New and reported projects appear here.</p>}
      {pending.length > 0 && <List title={`Waiting for a check · ${pending.length}`} items={pending} />}
      {reported.length > 0 && <List title={`Reported · ${reported.length}`} items={reported} />}
    </div>
  );
}

function List({ title, items }: { title: string; items: QueueProject[] }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="microcap m-0">{title}</h3>
      <ul className="m-0 p-0 list-none grid gap-3 grid-cols-[repeat(auto-fill,minmax(300px,1fr))]">
        {items.map((p) => (
          <Item key={p.id} p={p} />
        ))}
      </ul>
    </section>
  );
}

function Item({ p }: { p: QueueProject }) {
  const router = useRouter();
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const onShow = p.status === "approved";

  async function decide(decision: "approved" | "declined" | "removed" | "kept") {
    setBusy(true);
    setNote(null);
    try {
      await adminProjects.decide(p.id, decision, why.trim() || undefined);
      router.refresh();
    } catch (e) {
      setNote((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const maker = p.developer_member_id
    ? p.developer_member_id === p.submitter_id
      ? "the member who shared it"
      : `${p.developer_member_name ?? "a member"} (tagged, asked to confirm once approved)`
    : `${p.developer_name ?? "?"}${p.developer_url ? ` · ${hostOf(p.developer_url)}` : ""} (not a member)`;

  return (
    <li className="surface-card p-3 flex flex-col gap-2 text-small">
      <div className="flex items-center justify-between gap-2">
        <span className="microcap">{categoryLabel(p.category)}</span>
        {/* the server and the browser format a date in their own locale and zone */}
        <time dateTime={p.created_at} suppressHydrationWarning className="text-tiny text-ink-4">
          {new Date(p.created_at).toLocaleString("en-GB")}
        </time>
      </div>
      {p.cover_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={p.cover_url} alt="" referrerPolicy="no-referrer" className="w-full max-h-[180px] object-cover rounded-tile border border-line-soft" />
      )}
      <p className="m-0 font-semibold text-ink-1">{p.title}</p>
      <a href={p.url} target="_blank" rel="noopener noreferrer nofollow ugc" className="num text-tiny break-all">
        {p.url}
      </a>
      {p.description && <p className="m-0 text-ink-2 whitespace-pre-line">{p.description}</p>}
      <p className="m-0 text-ink-3">
        Shared by{" "}
        <Link href={`/members/${p.submitter_id}` as never} className="text-ink-2">
          {p.submitter_name}
        </Link>
        . Made by {maker} · {p.credits?.role ?? "Maker"}.
        {p.credits?.extra.map((c,i)=><span key={i} className="block break-words">{c.member?<Link href={`/members/${c.member}` as never}>{c.name}</Link>:c.name} · {c.role} {c.site}</span>)}
      </p>
      {onShow && (
        <p className="m-0 text-ink-2">
          {p.report_count} report{p.report_count === 1 ? "" : "s"}: {p.reasons.map((r) => REASON[r] ?? r).join(", ")}
          {p.details.length > 0 && <bdi className="block overflow-hidden text-ink-3 break-words">“{p.details.join("” “")}”</bdi>}
        </p>
      )}
      <input className={inputClass} maxLength={300} value={why} onChange={(e) => setWhy(e.target.value)} placeholder={onShow ? "Why it's taken down (the member sees this)" : "Why not (the member sees this)"} />
      <div className="flex flex-wrap gap-2">
        {onShow ? (
          <>
            <button type="button" disabled={busy} className={miniBtn} onClick={() => decide("removed")}>
              Take it down
            </button>
            <button type="button" disabled={busy} className={miniBtn} onClick={() => decide("kept")}>
              Keep it, clear reports
            </button>
          </>
        ) : (
          <>
            <button type="button" disabled={busy} className={miniBtn} onClick={() => decide("approved")}>
              Approve
            </button>
            <button type="button" disabled={busy} className={miniBtn} onClick={() => decide("declined")}>
              Decline
            </button>
          </>
        )}
      </div>
      {note && <p className="m-0 text-tiny text-danger-text">{note}</p>}
    </li>
  );
}

type Fields = Pick<QueueProject, "title" | "url" | "description" | "category">;
type Revision = Fields & { id: string; editor_name: string | null; editor: string; previous: Fields };

function ReviewEdit({ edit }: { edit: Revision }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function decide(accept: boolean) {
    setBusy(true);
    try {
      await call<void>("admin_review_project_edit", { eid: edit.id, accept });
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <article className="surface-card p-4 space-y-3 text-small">
      <Link href={`/members/${edit.editor}` as never}>{edit.editor_name ?? "Member"}</Link> requested changes
      <div className="grid gap-3 sm:grid-cols-2">
        {[edit.previous, edit].map((row, i) => (
          <div key={i} className="min-w-0 break-words">
            <b>{i ? "Proposed" : "Current"} · {categoryLabel(row.category)}</b>
            <p>{row.title}</p>
            <a href={row.url} target="_blank" rel="noopener noreferrer nofollow ugc">{row.url}</a>
            <p className="whitespace-pre-line">{row.description}</p>
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        <button className={miniBtn} disabled={busy} onClick={() => decide(true)}>Approve edit</button>
        <button className={miniBtn} disabled={busy} onClick={() => decide(false)}>Decline edit</button>
      </div>
      {error && <p role="alert">{error}</p>}
    </article>
  );
}
