"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./year.module.css";

/** `run`: a row of presses on one thing (its colours, tried one after another) shares one Undo, back to before the first. `button`: what its button says when the way back isn't an Undo ("Keep them"). */
export type Toast = { id: number; text: string; undo?: () => void; run?: { key: string; undo: () => void }; button?: string };

/**
 * "Moved to Fri 14 Mar · Undo", for eight seconds, held open while the
 * pointer or focus is on it (the page's live region reads it out). Inside
 * the phone's day sheet it sits in the sheet, so a keyboard can reach it
 * from there; Ctrl or Cmd+Z works too.
 */
export function UndoToast({ toast, ...p }: { toast: Toast | null; onClose: () => void; inline?: boolean }) {
  // a line of its own each time one comes: taken away from under the mouse, the last one was held open for good, and the next with it
  return toast && <Line toast={toast} {...p} />;
}

function Line({ toast, onClose, inline = false }: { toast: Toast; onClose: () => void; inline?: boolean }) {
  const [held, setHeld] = useState(false);
  // where the keyboard was before it came here: it goes back there when the button goes
  const from = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (held) return;
    const t = window.setTimeout(onClose, 8000);
    return () => window.clearTimeout(t);
  }, [toast, held, onClose]);
  return (
    <div
      className={`${inline ? styles.toastInline : styles.toast} print:hidden`}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={(e) => {
        setHeld(true);
        if (e.relatedTarget instanceof HTMLElement && !e.currentTarget.contains(e.relatedTarget)) from.current = e.relatedTarget;
      }}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setHeld(false)}
    >
      <span className="text-ink-1">{toast.text}</span>
      {toast.undo && (
        <button
          type="button"
          className={`rounded-full border border-line-ctrl bg-raised text-ink-1 font-semibold text-tiny px-[0.9em] py-[0.35em] cursor-pointer hover:border-line-ctrl-strong ${styles.toastUndo}`}
          aria-keyshortcuts="Control+Z Meta+Z"
          title={`${toast.button ?? "Undo"} (Ctrl or Cmd+Z)`}
          onClick={() => {
            setHeld(false);
            onClose();
            toast.undo?.();
            if (from.current?.isConnected) from.current.focus({ preventScroll: true });
          }}
        >
          {toast.button ?? "Undo"}
        </button>
      )}
    </div>
  );
}
