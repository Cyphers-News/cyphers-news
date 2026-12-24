"use client";

import { useEffect, useState } from "react";
import { notes, notesMissing, type HeadlineNote } from "@/lib/news/notes";
import { storyLink } from "@/lib/news/outlets";
import { openInCalculator } from "@/lib/calculator";
import { Confirm, Empty, Notice, When } from "@/components/community/ui";

/**
 * My notes: every note the member left on the news, newest first, with the
 * headline it was on and a link to the story, so a note still reads once
 * the story has dropped off the wire. Each can be opened in the calculator
 * or taken down.
 */
export function MyNotes({ userId, q: searched }: { userId: string; q?: string }) {
  const [list, setList] = useState<HeadlineNote[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [typed, setQ] = useState("");
  // a search from outside (the News masthead) takes the place of the box here
  const q = searched ?? typed;

  useEffect(() => {
    let alive = true;
    notes
      .mine(userId)
      .then((l) => alive && setList(l))
      .catch((e: Error) => {
        if (!alive) return;
        setList([]);
        setError(notesMissing(e.message) ? "Notes are not available right now." : e.message);
      });
    return () => {
      alive = false;
    };
  }, [userId]);

  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = (list ?? []).filter((x) => {
    if (!words.length) return true;
    const hay = `${x.headline} ${x.phrase ?? ""} ${x.body} ${x.value ?? ""}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });

  const remove = async (id: string) => {
    try {
      await notes.remove(id);
      setList((l) => (l ?? []).filter((x) => x.id !== id));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <section className="flex flex-col gap-3" aria-label="My notes">
      <div className="flex flex-wrap items-center gap-3">
        <p className="m-0 text-small text-ink-3 mr-auto">{list === null ? "Reading your notes…" : `${list.length} ${list.length === 1 ? "note" : "notes"} on the news`}</p>
        {searched === undefined && (list?.length ?? 0) > 4 && (
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search your notes"
            aria-label="Search your notes"
            className="w-[16rem] max-w-full rounded-full bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.12)] px-4 py-1.5 text-small text-ink-1 placeholder:text-ink-4 outline-none focus:border-primary"
          />
        )}
      </div>
      {error && <Notice tone="bad">{error}</Notice>}
      {list && list.length === 0 && !error && <Empty>No notes yet. Press the words of a headline, decode them, and leave a note: it lands here.</Empty>}
      {list && list.length > 0 && shown.length === 0 && <Empty>No note matches.</Empty>}
      <ul className="m-0 p-0 list-none grid gap-2.5 desk:grid-cols-2">
        {shown.map((x) => (
          <li key={x.id} className="flex flex-col gap-2 rounded-[18px] border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.025)] p-4">
            {storyLink(x.link) ? (
              <a href={storyLink(x.link)!} target="_blank" rel="noopener noreferrer" className="text-small text-ink-2 no-underline hover:text-ink-1 leading-snug">
                {x.headline} <span className="text-ink-4">↗</span>
              </a>
            ) : (
              <span className="text-small text-ink-2 leading-snug">{x.headline}</span>
            )}
            {x.phrase && (
              <button type="button" onClick={() => openInCalculator(x.phrase!)} title="Open in the calculator" className="self-start inline-flex items-baseline gap-2 rounded-full border border-[rgba(162,255,87,0.35)] bg-[rgba(162,255,87,0.08)] px-3 py-1 cursor-pointer text-ink-1">
                <span className="text-small font-semibold">{x.phrase}</span>
                {x.value !== null && <span className="font-mono text-tiny text-primary">{x.value}</span>}
                {x.cipher && <span className="text-micro text-ink-4">{x.cipher}</span>}
              </button>
            )}
            {x.body && <p className="m-0 text-small text-ink-1 leading-snug">{x.body}</p>}
            <div className="flex items-center gap-3 text-micro text-ink-4">
              <When iso={x.created_at} />
              <Confirm label="Delete" confirm="Delete this note?" onConfirm={() => remove(x.id)} danger className="ml-auto" />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
