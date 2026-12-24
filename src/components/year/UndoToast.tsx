"use client";

import { useEffect, useState } from "react";
import styles from "./year.module.css";

export type Toast = { id: number; text: string; undo?: () => void };

/**
 * "Moved to Fri 14 Mar · Undo", for eight seconds, held open while the
 * pointer or focus is on it (the page's live region reads it out). Inside
 * the phone's day sheet it sits in the sheet, so a keyboard can reach it
 * from there; Ctrl or Cmd+Z works too.
 */
export function UndoToast({ toast, onClose, inline = false }: { toast: Toast | null; onClose: () => void; inline?: boolean }) {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!toast || held) return;
    const t = window.setTimeout(onClose, 8000);
    return () => window.clearTimeout(t);
  }, [toast, held, onClose]);
  if (!toast) return null;
  return (
    <div
      className={`${inline ? styles.toastInline : styles.toast} print:hidden`}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setHeld(false)}
    >
      <span className="text-ink-1">{toast.text}</span>
      {toast.undo && (
        <button
          type="button"
          className="rounded-full border border-line-ctrl bg-raised text-ink-1 font-semibold text-tiny px-[0.9em] py-[0.35em] cursor-pointer hover:border-line-ctrl-strong"
          aria-keyshortcuts="Control+Z Meta+Z"
          title="Undo (Ctrl or Cmd+Z)"
          onClick={() => {
            toast.undo?.();
            setHeld(false);
            onClose();
          }}
        >
          Undo
        </button>
      )}
    </div>
  );
}
