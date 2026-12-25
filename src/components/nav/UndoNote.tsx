"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { overPage } from "../over-page";
import s from "../community/chart.module.css";

/** What has just been taken away with one press, and how it comes back. `id` tells one from the next. */
export type Undo = { id: number; text: string; undo: () => void };

const STAYS_MS = 8000;

/**
 * "Took out … · Undo", where Save says "Saved … · See saved" and in the same
 * pill (community/SavePhrase.tsx): a row goes with one press, so the way back
 * is one press too. It stays eight seconds, longer while the pointer or the
 * keyboard is on it; Ctrl or Cmd+Z does the same, but never from a field,
 * where that takes back what was typed.
 */
export function UndoNote({ note, onClose }: { note: Undo; onClose: () => void }) {
  const [held, setHeld] = useState(false);
  const close = useEffectEvent(onClose);
  useEffect(() => {
    if (held) return;
    const t = setTimeout(() => close(), STAYS_MS);
    return () => clearTimeout(t);
  }, [held, note.id]);

  const back = () => {
    note.undo();
    onClose();
  };
  const fromKeys = useEffectEvent(back);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "z" || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;
      if ((e.target as Element | null)?.closest?.("input, textarea, [contenteditable]")) return;
      e.preventDefault();
      fromKeys();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return overPage(
    <div
      role="status"
      className={s.saveToast}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setHeld(false)}
    >
      <span className="truncate">{note.text}</span>
      <button type="button" className={s.savedUndo} aria-keyshortcuts="Control+Z Meta+Z" title="Undo (Ctrl or Cmd+Z)" onClick={back}>
        Undo
      </button>
    </div>,
  );
}
