"use client";

import { useSyncExternalStore } from "react";
import { ARROW, CURSOR_KEY, CURSOR_SIZES, cursorSvg, isCursorSize, type CursorSize as Size } from "@/lib/cursor";
import styles from "./settings.module.css";

const EVENT = "cyphers:cursor";

function read(): Size {
  try {
    const v = window.localStorage.getItem(CURSOR_KEY);
    return isCursorSize(v) ? v : "normal";
  } catch {
    return "normal";
  }
}

function mark(size: Size) {
  if (size === "normal") document.documentElement.removeAttribute("data-cursor");
  else document.documentElement.setAttribute("data-cursor", size);
}

function subscribe(onChange: () => void) {
  // another tab changed it: follow along here too
  const fromStorage = (e: StorageEvent) => {
    if (e.key !== CURSOR_KEY) return;
    mark(read());
    onChange();
  };
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", fromStorage);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", fromStorage);
  };
}

export function setCursorSize(size: Size) {
  mark(size);
  try {
    if (size === "normal") window.localStorage.removeItem(CURSOR_KEY);
    else window.localStorage.setItem(CURSOR_KEY, size);
  } catch {
    // private mode or storage full: it holds for this page
  }
  window.dispatchEvent(new Event(EVENT));
}

/** Settings > Appearance: the pointer at three sizes, each tile showing the arrow at its own size. Applies at once, on every page and the calculator. */
export function CursorSize() {
  const size = useSyncExternalStore(subscribe, read, () => "normal" as Size);
  return (
    <div role="radiogroup" aria-label="Cursor size" className={styles.cursorRow}>
      {CURSOR_SIZES.map((s) => (
        <button key={s.id} type="button" role="radio" aria-checked={size === s.id} onClick={() => setCursorSize(s.id)} className={styles.cursorTile}>
          <span
            aria-hidden="true"
            className={styles.cursorShow}
            // the arrow as it will be: the system's own size for Normal
            dangerouslySetInnerHTML={{ __html: cursorSvg(ARROW, s.px || 24) }}
          />
          <span className={styles.cursorName}>{s.label}</span>
          <span className={styles.cursorPx}>{s.px ? `${s.px}px` : "system"}</span>
        </button>
      ))}
    </div>
  );
}
