"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { NAME_MAX, entrySpread, joinNotes, tarotLog, type TarotEntry } from "@/lib/tarot/log";
import { buildReading, keptSummary } from "@/lib/tarot/reading";
import { fieldLabel, inputClass, primaryBtn } from "@/components/form-styles";

/** What is typed in a field and not kept yet; `from` is what was kept when the typing began. */
type Draft = { text: string; from: string };
const isNew = (d: Draft) => d.text.trim() !== d.from.trim();

/**
 * A field that shows what is kept, until something is typed in it. What is
 * kept can change while it is open (the note written on the phone comes in a
 * moment after the page): it used to go on showing the old words, and Save
 * put those back over the new ones.
 */
function useDraft(kept: string) {
  const [draft, setDraft] = useState<Draft | null>(null);
  // words of your own stay, and so does the space you have only just typed; without any, what came in shows
  const own = draft && (isNew(draft) || draft.from === kept) ? draft : null;
  return {
    text: own ? own.text : kept,
    typed: own && isNew(own) ? own : null,
    type: (text: string) => setDraft({ text, from: own ? own.from : kept }),
    clear: () => setDraft(null),
  };
}

/**
 * The name and the note of a kept reading: opened from "Add a name or a
 * note" on a reading just saved (TarotView) and at the foot of one opened
 * again (TarotReplay). `children` are the quiet buttons beside Save. Leaving
 * without pressing Save keeps what was typed too; it used to go without a word.
 */
export function KeptFields({ e, children }: { e: TarotEntry; children?: ReactNode }) {
  const name = useDraft(e.name);
  const note = useDraft(e.note);
  const [saved, setSaved] = useState(false);
  const changed = !!(name.typed || note.typed);

  /** Only what was typed: the other one may have been changed on another device since. */
  function save() {
    if (name.typed) tarotLog.rename(e, name.typed.text);
    if (note.typed) tarotLog.setNote(e, joinNotes(e.note, note.typed.text, note.typed.from), keptSummary(buildReading(entrySpread(e), e.cards, e.question, e.intention, e.clarifiers)));
    name.clear();
    note.clear();
    setSaved(true);
  }

  const leave = useRef(() => {});
  useEffect(() => {
    leave.current = () => {
      if (changed) save();
    };
  });
  useEffect(() => {
    const go = () => leave.current();
    const onHide = () => {
      if (document.visibilityState === "hidden") go();
    };
    // captured, so it comes before the last push to the account, which waits for the same event (MemberRuntime)
    window.addEventListener("pagehide", go, true);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("pagehide", go, true);
      document.removeEventListener("visibilitychange", onHide);
      go();
    };
  }, []);

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(ev) => {
        ev.preventDefault();
        if (changed) save();
      }}
    >
      <label className="flex flex-col gap-1">
        <span className={fieldLabel}>Name</span>
        <input className={`${inputClass} text-[16px]`} value={name.text} onChange={(ev) => name.type(ev.target.value)} maxLength={NAME_MAX} placeholder="Call this reading something" />
      </label>
      <label className="flex flex-col gap-1">
        <span className={fieldLabel}>Your note</span>
        <textarea className={`${inputClass} text-[16px] min-h-[84px] resize-y`} value={note.text} onChange={(ev) => note.type(ev.target.value)} placeholder="What you were asking about, what you decided, what happened after…" maxLength={4000} />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" className={`${primaryBtn} min-h-[44px]`} disabled={!changed}>
          {saved && !changed ? "Saved ✓" : "Save the name and note"}
        </button>
        {children}
      </div>
    </form>
  );
}
