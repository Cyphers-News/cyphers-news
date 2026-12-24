"use client";

import { useEffect, useRef, useState } from "react";
import { emptyTally, REACTIONS, type Reaction, type ReactionCounts } from "@/lib/community/types";
import s from "./chart.module.css";

/** The open set beside the + it belongs to, moved along where the window would cut it off, and over the + instead of under it at the foot of the window: on a phone the + may be anywhere. */
function keepIn(el: HTMLSpanElement | null) {
  if (!el?.parentElement) return;
  const by = el.parentElement.getBoundingClientRect();
  // the window's size as the page has it: while this still hangs out at the side, a phone says that its window is larger
  const { clientWidth, clientHeight } = document.documentElement;
  // its scroll margin is what a phone's five tabs take of the window
  const foot = clientHeight - parseFloat(getComputedStyle(el).scrollMarginBottom) - 8;
  if (by.top + el.offsetTop + el.offsetHeight > foot && by.top > el.offsetHeight + 60) el.dataset.over = "";
  // offsetLeft and offsetWidth: it is still growing when it is put in, and its box on screen is not yet its size
  const left = by.left + el.offsetLeft;
  const room = clientWidth - el.offsetWidth - 8;
  const to = Math.max(8, Math.min(left, room));
  el.style.translate = `${Math.round(to - left)}px`;
}

type Props = {
  counts: ReactionCounts[string] | undefined;
  onToggle: (r: Reaction, on: boolean) => Promise<void>;
  compact?: boolean;
  disabled?: boolean;
};

/**
 * A phrase's reactions as pills (a message takes any emoji: ReactionBoxes):
 * only the kinds the phrase has are shown, each with its
 * count, lit when the viewer gave it, and a dashed + at the end opens the
 * whole set with names. Pressing a pill or a pick toggles that reaction;
 * the caller's onToggle moves the count at once and puts it back if the
 * database says no. Takes the ReactionBar's props, so it drops in anywhere.
 */
export function ReactionPills({ counts, onToggle, disabled }: Props) {
  const c = counts ?? emptyTally();
  const [busy, setBusy] = useState<Reaction | null>(null);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const fire = async (r: Reaction) => {
    if (busy) return;
    setBusy(r);
    try {
      await onToggle(r, !c.mine[r]);
    } finally {
      setBusy(null);
      setOpen(false);
    }
  };

  const shown = REACTIONS.filter((r) => c[r.key] > 0 || c.mine[r.key]);

  return (
    <span ref={root} className={s.pills} role="group" aria-label="Reactions">
      {shown.map((r) => {
        const mine = !!c.mine[r.key];
        return (
          <button key={r.key} type="button" disabled={disabled || busy !== null} aria-pressed={mine} title={`${r.label} · ${c[r.key]}`} onClick={() => fire(r.key)} className={`${s.pill} ${mine ? s.pillOn : ""}`}>
            <span aria-hidden="true">{r.glyph}</span>
            <span className={s.pillN}>{c[r.key]}</span>
          </button>
        );
      })}
      <span className={s.pickWrap}>
        <button type="button" disabled={disabled} aria-expanded={open} aria-haspopup="menu" aria-label="React" title="React" onClick={() => setOpen((o) => !o)} className={`${s.pill} ${s.pillAdd} ${open ? s.pillOn : ""}`}>
          <span aria-hidden="true">☺</span>
          <span aria-hidden="true" className={s.plus}>
            +
          </span>
        </button>
        {open && (
          <span ref={keepIn} className={s.picker} role="menu" aria-label="Reactions">
            {REACTIONS.map((r) => (
              <button key={r.key} type="button" role="menuitemcheckbox" aria-checked={!!c.mine[r.key]} disabled={busy !== null} onClick={() => fire(r.key)} className={`${s.pick} ${c.mine[r.key] ? s.pickOn : ""}`}>
                <span aria-hidden="true" className={s.pickGlyph}>
                  {r.glyph}
                </span>
                <span className={s.pickLabel}>{r.label}</span>
              </button>
            ))}
          </span>
        )}
      </span>
    </span>
  );
}
