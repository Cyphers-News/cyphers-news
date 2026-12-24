"use client";
import { previewFeedback } from "@/lib/community/posts";

import { EditProject } from "./CreatorProjects";
import Link from "next/link";
import { useState } from "react";
import { categoryLabel, hostOf, projects, REPORT_REASONS, type Project } from "@/lib/social/api";
import { NavIcon } from "@/components/nav/NavIcon";
import s from "./social.module.css";

/**
 * One project in the showcase: its cover, category, name, a line on it, who
 * made it and who shared it (always told apart), and the way out to it. The
 * link leaves Cyphers in a new tab with noopener, nofollow and ugc. A member
 * can report a project that is not theirs.
 */
export function ProjectCard({ p, userId }: { p: Project; userId: string | null }) {
  const [reporting, setReporting] = useState(false);
  const [why, setWhy] = useState<string>("spam");
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const sharer = <Who id={p.submitter_id} name={p.submitter_name ?? "a member"} />;
  const role = p.credits?.role;
  const makers = p.credits?.extra ?? [];
  const canEdit = !!userId && (p.developer_id === userId || makers.some(c => c.member === userId));
  const maker = p.developer_id ? (
    <Who id={p.developer_id} name={p.developer_name ?? "Member"} />
  ) : p.developer_name && p.developer_url ? (
    <a href={p.developer_url} target="_blank" rel="noopener noreferrer nofollow ugc">{p.developer_name}</a>
  ) : p.developer_name ? <b>{p.developer_name}</b> : null;

  async function send() {
    if (previewFeedback) {
      setNote("Local test complete. No report was sent.");
      setReporting(false);
      return;
    }
    setBusy(true);
    try {
      const r = await projects.report(p.id, why);
      setNote(
        r === "duplicate"
          ? "You've reported this one already."
          : r === "limit"
            ? "That's a lot of reports for one hour. Try again later."
            : "Thanks. An admin will take a look.",
      );
      setReporting(false);
    } catch (e) {
      setNote((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className={`${s.glass} ${s.lift} ${s.project}`}>
      <a
        href={p.url}
        target="_blank"
        rel="noopener noreferrer nofollow ugc"
        className={s.cover}
        aria-label={`${p.title}, opens ${hostOf(p.url)} in a new tab`}
      >
        {p.cover_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={p.cover_url}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        ) : (
          <NavIcon name="discover" size={46} />
        )}
      </a>
      <div className={s.projectBody}>
        <span className={s.tag}>{categoryLabel(p.category)}</span>
        <p className="m-0 text-[1.15rem] font-semibold text-ink-1 leading-tight">{p.title}</p>
        {p.description && (
          <p className="m-0 text-small text-ink-3 leading-snug line-clamp-3 whitespace-pre-line">{p.description}</p>
        )}
        {maker && <div className={s.credit}>By {maker}{role && role !== "Maker" && <> · {role}</>}</div>}
        {makers.map((c, i) => (
          <div key={i} className={s.credit}>
            {!maker && !i && "By "}
            {c.member ? <Who id={c.member} name={c.name} /> : c.site ? (
              <a href={c.site} target="_blank" rel="noopener noreferrer nofollow ugc">{c.name}</a>
            ) : <b>{c.name}</b>}
            {c.role !== "Maker" && <> · {c.role}</>}
          </div>
        ))}
        {p.credit_pending && <div className={s.credit}>Awaiting maker confirmation</div>}
        {p.developer_id !== p.submitter_id && <div className={s.credit}>Shared by {sharer}</div>}
        {canEdit && <EditProject project={p} />}
        <div className="flex items-center justify-between gap-3 mt-auto pt-1">
          <a
            href={p.url}
            target="_blank"
            rel="noopener noreferrer nofollow ugc"
            className="num text-tiny text-ink-2 no-underline hover:text-ink-1 truncate"
          >
            {hostOf(p.url)} ↗
          </a>
          {userId && userId !== p.submitter_id && !reporting && (
            <button
              type="button"
              onClick={() => setReporting(true)}
              className="bg-transparent border-0 p-0 text-tiny text-ink-3 hover:text-ink-1 cursor-pointer"
            >
              Report
            </button>
          )}
        </div>
        {reporting && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <select
              value={why}
              onChange={(e) => setWhy(e.target.value)}
              aria-label="Why"
              className="rounded-ctrl bg-well border border-line-ctrl text-ink-1 text-tiny px-2 py-1"
            >
              {REPORT_REASONS.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={busy}
              onClick={send}
              className="rounded-full border border-line-ctrl bg-raised text-ink-1 text-tiny px-3 py-1 cursor-pointer disabled:opacity-60"
            >
              {previewFeedback ? "Test report locally" : "Send report"}
            </button>
            <button
              type="button"
              onClick={() => setReporting(false)}
              className="bg-transparent border-0 p-0 text-tiny text-ink-3 hover:text-ink-1 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        )}
        {note && <p className="m-0 text-tiny text-ink-3">{note}</p>}
      </div>
    </article>
  );
}

function Who({ id, name }: { id: string; name: string }) {
  return (
    <Link href={`/members/${id}` as never} className="text-ink-2 font-semibold no-underline hover:text-ink-1">
      {name}
    </Link>
  );
}
