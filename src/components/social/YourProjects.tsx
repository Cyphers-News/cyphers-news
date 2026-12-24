"use client";

import { useEffect, useRef, useState } from "react";
import { categoryLabel, hostOf, NotSetUp, projects, type MyProject } from "@/lib/social/api";
import { badges } from "@/components/community/badges-store";
import { miniBtn } from "@/components/form-styles";
import s from "./social.module.css";

const STATUS: Record<MyProject["status"], string> = {
  pending: "Waiting for a check",
  approved: "On show",
  declined: "Not approved",
  removed: "Taken down",
};

/**
 * A member's own corner of Discover: projects that tag them as the maker
 * (confirm or decline the credit), then what they shared, with where each
 * one stands and the admin's reason when it was not approved. `version`
 * reloads it after a new project is sent. Hidden until there is something
 * to show, and before the database is set up.
 */
export function YourProjects({ version, onChange }: { version: number; onChange: () => void }) {
  const [rows, setRows] = useState<MyProject[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sure, setSure] = useState<string | null>(null);

  const [tick, setTick] = useState(0);
  const box = useRef<HTMLElement>(null);
  const shown = Boolean(rows && (rows.length || error));

  useEffect(() => {
    let alive = true;
    projects
      .mine()
      .then((r) => {
        if (!alive) return;
        setRows(r);
        setError(null);
      })
      .catch((e) => {
        if (!alive) return;
        if (e instanceof NotSetUp) setRows([]);
        else setError((e as Error).message);
      });
    return () => {
      alive = false;
    };
  }, [version, tick]);

  // arriving from a notification (/discover#yours): the section only exists once loaded
  useEffect(() => {
    if (shown && window.location.hash === "#yours") box.current?.scrollIntoView({ block: "start" });
  }, [shown]);

  async function act(fn: () => Promise<void>) {
    setError(null);
    try {
      await fn();
      setSure(null);
      setTick((t) => t + 1);
      onChange();
      badges.refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!rows || (!rows.length && !error)) return null;
  const asks = rows.filter((r) => !r.is_submitter && r.credit_pending);
  const own = rows.filter((r) => r.is_submitter);

  return (
    <section ref={box} id="yours" aria-labelledby="yours-title" className="flex flex-col gap-3 scroll-mt-24">
      <h2 id="yours-title" className={s.eyebrow}>
        Yours
      </h2>
      {error && <p className="m-0 text-small text-danger-text">{error}</p>}

      {asks.map((r) => (
        <div key={r.id} className={`${s.glass} flex flex-wrap items-center gap-3 px-4 py-3`}>
          <p className="m-0 flex-1 min-w-[220px] text-small text-ink-2">
            <b className="text-ink-1">{r.submitter_name ?? "A member"}</b> shared <b className="text-ink-1">{r.title}</b> and credited you as <b>{r.role ?? "Maker"}</b>. Accept to show this project on your profile and get editing access.
          </p>
          <span className="flex gap-2">
            <button type="button" className={miniBtn} onClick={() => act(() => projects.credit(r.id, true))}>
              Yes, that&apos;s mine
            </button>
            <button type="button" className={miniBtn} onClick={() => act(() => projects.credit(r.id, false))}>
              Not me
            </button>
          </span>
        </div>
      ))}

      {own.length > 0 && (
        <ul className="m-0 p-0 list-none flex flex-col gap-2">
          {own.map((r) => (
            <li key={r.id} className={`${s.glass} flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3`}>
              <span className="flex-1 min-w-[200px] flex flex-col gap-[2px]">
                <span className="font-semibold text-ink-1">{r.title}</span>
                <span className="num text-tiny text-ink-3">
                  {categoryLabel(r.category)} · {hostOf(r.url)}
                </span>
                {r.reason && (r.status === "declined" || r.status === "removed") && <span className="text-tiny text-ink-3">Why: {r.reason}</span>}
              </span>
              <span className={`${s.tag} ${r.status === "approved" ? "" : "opacity-70"}`}>{STATUS[r.status]}</span>
              {sure === r.id ? (
                <span className="flex gap-2">
                  <button type="button" className={miniBtn} onClick={() => act(() => projects.withdraw(r.id))}>
                    Yes, take it down
                  </button>
                  <button type="button" className={miniBtn} onClick={() => setSure(null)}>
                    Keep
                  </button>
                </span>
              ) : (
                <button type="button" className={miniBtn} onClick={() => setSure(r.id)}>
                  {r.status === "pending" ? "Withdraw" : "Take down"}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
