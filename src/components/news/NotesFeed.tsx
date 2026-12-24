"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { notes, notesMissing, type HeadlineNote } from "@/lib/news/notes";
import { storyLink } from "@/lib/news/outlets";
import { openInCalculator } from "@/lib/calculator";
import { Confirm, Empty, MemberLink, Notice, Skeleton, When } from "@/components/community/ui";
import { ReportContent } from "@/components/community/ReportContent";
import { PhrasePill } from "./HeadlineNotes";
import { MyNotes } from "./MyNotes";
import c from "@/components/community/chart.module.css";
import s from "./news.module.css";

/** Notes read a page at a time. */
const PAGE = 40;

/**
 * Notes on News: what members decoded in the headlines, all together.
 * Everyone is every note on every story, newest first, with who left it,
 * the headline (a link to the story) and the words decoded, which open in
 * the calculator; it reads for visitors too, as notes do under each story.
 * Mine is the member's own (MyNotes), kept after their stories have gone.
 * A member takes their own down and reports anyone else's. The search is
 * the masthead's, which runs over the notes while they are open (q).
 */
export function NotesFeed({ userId, q = "" }: { userId: string | null; q?: string }) {
  const [tab, setTab] = useState<"everyone" | "mine">("everyone");
  const mine = tab === "mine" && !!userId;
  return (
    <section aria-label="Notes on the news" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className={c.tabs} role="group" aria-label="Whose notes">
          <button type="button" onClick={() => setTab("everyone")} aria-pressed={!mine} className={`${c.tab} ${!mine ? c.tabOn : ""}`}>
            Everyone
          </button>
          {userId && (
            <button type="button" onClick={() => setTab("mine")} aria-pressed={mine} className={`${c.tab} ${mine ? c.tabOn : ""}`}>
              Mine
            </button>
          )}
        </span>
        <p className="m-0 text-tiny text-ink-3">
          {mine ? "Your notes, kept after the story has gone." : "What members decoded in the headlines, newest first. Open to everyone."}
          {!userId && (
            <>
              {" "}
              <Link href="/login?next=/decode">Log in</Link> to leave your own.
            </>
          )}
        </p>
      </div>
      {mine ? <MyNotes userId={userId} q={q} /> : <Everyone userId={userId} q={q} />}
    </section>
  );
}

/** Every note on every story, newest first, a page at a time; the masthead's search (q) runs over the ones read. */
function Everyone({ userId, q }: { userId: string | null; q: string }) {
  const [list, setList] = useState<HeadlineNote[] | null>(null);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reporting, setReporting] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    notes
      .latest(PAGE)
      .then((l) => {
        if (!alive) return;
        setList(l);
        setMore(l.length === PAGE);
      })
      .catch((e: Error) => {
        if (!alive) return;
        setList([]);
        setError(notesMissing(e.message) ? "Notes are not available right now." : e.message);
      });
    return () => {
      alive = false;
    };
  }, []);

  async function readMore() {
    const last = list?.[list.length - 1];
    if (!last || busy) return;
    setBusy(true);
    try {
      const next = await notes.latest(PAGE, last.created_at);
      setList((l) => [...(l ?? []), ...next.filter((x) => !(l ?? []).some((y) => y.id === x.id))]);
      setMore(next.length === PAGE);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    try {
      await notes.remove(id);
      setList((l) => (l ?? []).filter((x) => x.id !== id));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = (list ?? []).filter((x) => {
    if (!words.length) return true;
    const hay = `${x.headline} ${x.phrase ?? ""} ${x.body} ${x.value ?? ""} ${x.cipher ?? ""} ${x.author_name}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });

  if (list === null) return <Skeleton rows={4} lines={2} />;

  return (
    <div className="flex flex-col gap-3">
      {error && <Notice tone="bad">{error}</Notice>}
      {list.length === 0 && !error && <Empty>No notes yet. Press the words of a headline, decode them and leave a note: it shows up here for everyone.</Empty>}
      {list.length > 0 && shown.length === 0 && <Empty>No note matches.</Empty>}
      <ul className={s.noteFeed}>
        {shown.map((x) => (
          <li key={x.id} className={s.feedNote}>
            <div className={s.noteTop}>
              <MemberLink id={x.user_id} name={x.author_name} avatar={x.author_avatar} size={20} />
              <When iso={x.created_at} />
              {x.user_id === userId && <Confirm label="Remove" confirm="Remove this note?" onConfirm={() => remove(x.id)} danger className="ml-auto" />}
              {userId && x.user_id !== userId && (
                <button type="button" onClick={() => setReporting((r) => (r === x.id ? null : x.id))} className="ml-auto bg-transparent border-0 p-0 text-tiny text-ink-4 hover:text-danger-text cursor-pointer">
                  Report
                </button>
              )}
            </div>
            {storyLink(x.link) ? (
              <a href={storyLink(x.link)!} target="_blank" rel="noopener noreferrer" className={s.feedHeadline}>
                {x.headline} <span aria-hidden="true">↗</span>
              </a>
            ) : (
              <span className={s.feedHeadline}>{x.headline}</span>
            )}
            {x.phrase && (
              <button type="button" onClick={() => openInCalculator(x.phrase!)} title="Open in the calculator" className={s.feedPhrase}>
                <PhrasePill phrase={x.phrase} cipher={x.cipher} value={x.value} />
              </button>
            )}
            {x.body && <p className={s.noteBody}>{x.body}</p>}
            {reporting === x.id && <ReportContent kind="note" target={x.id} onDone={() => setReporting(null)} />}
          </li>
        ))}
      </ul>
      {more && !words.length && (
        <button type="button" onClick={readMore} disabled={busy} className={`${s.rune} self-center`}>
          {busy ? "Reading…" : "Older notes"}
        </button>
      )}
    </div>
  );
}
