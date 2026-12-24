"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { CYPHER_BY_NAME } from "@/lib/cyphers/engine";
import type { Headline } from "@/lib/news/headlines";
import { MAX_NOTE, noteProblem, notes as api, type HeadlineNote } from "@/lib/news/notes";
import { sayEarned } from "@/lib/social/earned";
import { Composer, Confirm, MemberLink, Notice, Skeleton, When } from "@/components/community/ui";
import { ReportContent } from "@/components/community/ReportContent";
import { EarnsChip } from "@/components/community/EarnsChip";
import { bringIn } from "@/components/community/in-sight";
import type { Decoded } from "./WordPick";
import s from "./news.module.css";

/** Whether one more line earns: a member's first three on one story do, in any 24 hours. */
const earns = (rows: HeadlineNote[] | null, me: string) => (rows ?? []).filter((n) => n.user_id === me && n.body && Date.now() - Date.parse(n.created_at) < 86_400_000).length < 3;

/**
 * The notes members have left on one story, newest first, and the way to
 * leave one. A note is the words a member decoded (with the cypher and the
 * value, as a pill) and a line of their own; Decoded it on a pick fills the
 * pill in, and the line can go without one. Members take their own notes
 * down. A visitor reads and is pointed at log in. A line of one's own earns
 * Thanks (lib/movies/points.ts); decoded words alone do not.
 */
export function HeadlineNotes({ h, userId, draft, onDraftUsed, onCount }: { h: Headline; userId: string | null; draft: Decoded | null; onDraftUsed: () => void; onCount: (n: number) => void }) {
  const [rows, setRows] = useState<HeadlineNote[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [reporting, setReporting] = useState<string | null>(null);
  const all = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    api
      .list(h.id)
      .then((r) => {
        if (alive) setRows(r);
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [h.id]);

  // the number on the story's button is how long this list is, also after two notes go at once
  useEffect(() => {
    if (rows) onCount(rows.length);
    // the count callback is the parent's setter
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);

  const problem = text.trim() ? noteProblem(text) : draft ? null : "Pick a word from the headline, or write a line";

  async function send() {
    if (!userId || busy) return;
    setBusy(true);
    setError(null);
    try {
      const made = await api.create(userId, { headline_id: h.id, headline: h.title, link: h.link }, { phrase: draft?.phrase, cipher: draft?.cipher, value: draft?.value, body: text });
      sayEarned(made.created_at);
      const put = () => {
        setRows((rs) => [made, ...(rs ?? [])]);
        setText("");
        onDraftUsed();
      };
      // it goes on top of the others, and the box is at their foot
      bringIn(box.current, put, () => all.current?.querySelector("li") ?? null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(n: HeadlineNote) {
    try {
      await api.remove(n.id);
      setRows((rs) => (rs ?? []).filter((x) => x.id !== n.id));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div ref={all} className={s.notes}>
      {error && <Notice tone="bad">{error}</Notice>}
      {rows === null ? (
        <Skeleton rows={2} lines={1} bare />
      ) : rows.length === 0 ? (
        <p className="m-0 text-tiny text-ink-3">No notes on this story yet.{userId ? " Pick a word from the headline, or write what you found." : ""}</p>
      ) : (
        <ul className={s.noteList}>
          {rows.map((n) => (
            <li key={n.id} className={s.note}>
              <div className={s.noteTop}>
                <MemberLink id={n.user_id} name={n.author_name} avatar={n.author_avatar} size={18} />
                <When iso={n.created_at} />
                {n.phrase && <PhrasePill phrase={n.phrase} cipher={n.cipher} value={n.value} />}
                {n.user_id === userId && <Confirm label="Remove" confirm="Remove this note?" onConfirm={() => remove(n)} danger className="ml-auto" />}
                {userId && n.user_id !== userId && (
                  <button type="button" onClick={() => setReporting((r) => (r === n.id ? null : n.id))} className="ml-auto bg-transparent border-0 p-0 text-tiny text-ink-4 hover:text-danger-text cursor-pointer">
                    Report
                  </button>
                )}
              </div>
              {n.body && <p className={s.noteBody}>{n.body}</p>}
              {reporting === n.id && <ReportContent kind="note" target={n.id} onDone={() => setReporting(null)} />}
            </li>
          ))}
        </ul>
      )}
      {userId ? (
        <div ref={box} className="flex flex-col gap-2">
          {draft && (
            <p className={s.draft}>
              <span>Decoded:</span>
              <PhrasePill phrase={draft.phrase} cipher={draft.cipher} value={draft.value} />
              <button type="button" onClick={onDraftUsed} className={s.close} aria-label="Drop the decoded words from the note">
                ×
              </button>
            </p>
          )}
          <Composer
            value={text}
            onChange={setText}
            onSend={send}
            max={MAX_NOTE}
            placeholder={draft ? "What it means, in a line (optional)" : "What did you find in this headline?"}
            problem={problem}
            busy={busy}
            sendLabel="Note it"
            // decoded words alone earn nothing, so there it waits for a line of one's own
            earns={earns(rows, userId) && (!draft || !!text.trim()) && <EarnsChip what="note" />}
            rows={2}
          />
        </div>
      ) : (
        <p className="m-0 text-tiny text-ink-3">
          <Link href="/login?next=/decode">Log in</Link> to leave a note on this story.
        </p>
      )}
    </div>
  );
}

/** The words a note decoded, with the cypher and the value, in the cypher's colour. */
export function PhrasePill({ phrase, cipher, value }: { phrase: string; cipher: string | null; value: number | null }) {
  const colour = cipher ? CYPHER_BY_NAME.get(cipher)?.colour : undefined;
  return (
    <span className={s.notePhrase} style={colour ? ({ "--c": colour } as CSSProperties) : undefined} title={cipher ?? undefined}>
      {phrase}
      {value !== null && <b>{value}</b>}
      {cipher && <small>{cipher}</small>}
    </span>
  );
}
