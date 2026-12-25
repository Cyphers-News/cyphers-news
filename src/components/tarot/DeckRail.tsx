"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import type { Card } from "@/lib/tarot/deck";
import { CardBack, Holo } from "./Holo";
import { calm } from "./fly";
import s from "./holo.module.css";

export type Face = { card: Card; reversed: boolean };

/**
 * The shuffled deck laid out face down in a fan you scroll along: cards near
 * the middle stand tall, the ends dip and lean away. Hover lifts a card out
 * of the fan with the 3D shine; a click or tap (or Enter) picks it. A mouse
 * wheel scrolls the fan sideways until it reaches an end, then the page
 * scrolls again. The arrow keys move along the deck, Home and End jump.
 */
export function DeckRail({ cards, width, onPick }: { cards: Face[]; width: number; onPick: (index: number, el: HTMLElement) => void }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [focus, setFocus] = useState(0);
  const centred = useRef(false);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (!centred.current) {
      el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
      centred.current = true;
    }
    let raf = 0;
    const paint = () => {
      raf = 0;
      const mid = el.scrollLeft + el.clientWidth / 2;
      const half = el.clientWidth / 2 || 1;
      for (const b of el.querySelectorAll<HTMLElement>("[data-slot]")) {
        const d = Math.max(-1.3, Math.min(1.3, (b.offsetLeft + b.offsetWidth / 2 - mid) / half));
        b.style.transform = `translateY(${(d * d * 24).toFixed(1)}px) rotate(${(d * 11).toFixed(2)}deg)`;
        // the foil on each back slides as the fan moves past it
        b.style.setProperty("--hx", `${(d * 45).toFixed(1)}%`);
        b.style.setProperty("--ha", `${(d * 140).toFixed(1)}deg`);
      }
    };
    const ask = () => {
      if (!raf) raf = requestAnimationFrame(paint);
    };
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const end = el.scrollWidth - el.clientWidth - 1;
      if ((e.deltaY < 0 && el.scrollLeft <= 0) || (e.deltaY > 0 && el.scrollLeft >= end)) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    paint();
    el.addEventListener("scroll", ask, { passive: true });
    el.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("resize", ask);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("scroll", ask);
      el.removeEventListener("wheel", wheel);
      window.removeEventListener("resize", ask);
    };
  }, [cards.length, width]);

  const current = Math.min(focus, cards.length - 1);

  function moveTo(i: number) {
    const el = scroller.current;
    const next = Math.max(0, Math.min(cards.length - 1, i));
    setFocus(next);
    const b = el?.querySelectorAll<HTMLElement>("[data-slot]")[next];
    b?.focus({ preventScroll: true });
    b?.scrollIntoView({ inline: "center", block: "nearest", behavior: calm() ? "auto" : "smooth" });
  }

  function keys(e: KeyboardEvent<HTMLDivElement>) {
    // Alt and an arrow is the browser's Back, not ours
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (step) {
      e.preventDefault();
      moveTo(current + step);
    } else if (e.key === "Home") {
      e.preventDefault();
      moveTo(0);
    } else if (e.key === "End") {
      e.preventDefault();
      moveTo(cards.length - 1);
    }
  }

  const page = (dir: number) => scroller.current?.scrollBy({ left: dir * scroller.current.clientWidth * 0.7, behavior: calm() ? "auto" : "smooth" });

  return (
    <div className={s.railWrap}>
      <div
        ref={scroller}
        className={s.rail}
        style={{ "--w": `${width}px` } as CSSProperties}
        role="toolbar"
        aria-orientation="horizontal"
        aria-label={`The deck, ${cards.length} cards face down. Arrow keys move along it, Enter picks a card.`}
        onKeyDown={keys}
      >
        {cards.map((c, i) => (
          <button
            key={c.card.id}
            data-slot
            type="button"
            className={s.slot}
            tabIndex={i === current ? 0 : -1}
            aria-label={`Card ${i + 1} of ${cards.length}, face down`}
            onFocus={() => setFocus(i)}
            onClick={(e) => onPick(i, e.currentTarget)}
          >
            <span className={s.lift}>
              <Holo max={20}>
                <CardBack width={width} />
              </Holo>
            </span>
          </button>
        ))}
      </div>
      <button type="button" className={s.railBtn} style={{ left: 4 }} onClick={() => page(-1)} aria-label="Scroll the deck left">
        ‹
      </button>
      <button type="button" className={s.railBtn} style={{ right: 4 }} onClick={() => page(1)} aria-label="Scroll the deck right">
        ›
      </button>
    </div>
  );
}
