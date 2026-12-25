"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { AlmanacLink } from "@/components/almanac/AlmanacLink";
import { inAlmanac } from "@/lib/almanac/href";
import { Emblem } from "@/components/almanac/Emblems";
import { GROUND, SOCIETIES, type Society } from "@/lib/almanac/societies";
import styles from "./almanac.module.css";

/**
 * The society cards (societies.ts: the orders, the theories and the
 * CCRU), each with its mark. Closed, a card shows
 * its mark, its name and what it is; pressed, it opens on its numbers,
 * and any number of cards can be
 * open at once, or all of them with Open all. A number opens its entry in
 * the Index; every one says what it rests on.
 *
 * Two groups: the orders, societies, the Hebrew tradition (before Project
 * Blue Beam, so the grid comes out even) and the theories,
 * then the CCRU on its own. The first group's heading names a tradition,
 * so the Hebrew card is not called a secret society. The
 * headings say what each group is, not whether it is good or bad. A link can
 * name a card to open (`initial`, from ?society=, SocietiesFromUrl.tsx):
 * the number pages and the Log send you to it.
 */
const BATCHES: { key: string; title: string; line: string; items: Society[] }[] = [
  { key: "orders", title: "Societies, orders and traditions", line: "Oldest first: the Beast of Revelation, a tradition, orders, fraternities, a conference and a theory, with the numbers tied to them.", items: SOCIETIES.filter((s) => s.key !== "ccru") },
  { key: "ccru", title: "The CCRU", line: "Theory-fiction: the Numogram's own numbers, apart from the societies.", items: SOCIETIES.filter((s) => s.key === "ccru") },
];

export function Societies({ initial, inDrawer = false }: { initial?: string; inDrawer?: boolean }) {
  const prefix = inDrawer ? "drawer-" : "";
  const [open, setOpen] = useState<Set<string>>(() => new Set(initial ? [initial] : []));
  // every card top as tall as the tallest: measured, and again whenever the width changes,
  // each time without the last measure, which the tops stretch to
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => {
      el.style.removeProperty("--soc-head");
      let tallest = 0;
      for (const head of el.querySelectorAll<HTMLElement>(`.${styles.socHead}`)) for (const part of head.children) tallest = Math.max(tallest, part.getBoundingClientRect().height);
      el.style.setProperty("--soc-head", `${Math.ceil(tallest)}px`);
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  // a card named in the address comes into view once the page is drawn
  useEffect(() => {
    if (initial) document.getElementById(`${prefix}society-${initial}`)?.scrollIntoView({ block: "start" });
  }, [initial, prefix]);
  const allOpen = open.size === SOCIETIES.length;
  const flip = (key: string) =>
    setOpen((was) => {
      const next = new Set(was);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  return (
    <section ref={box} id={prefix + "societies"} aria-labelledby={prefix + "societies-title"} className="flex flex-col gap-3 scroll-mt-20">
      {/* on one line at any width: the words give way, not the button */}
      <div className="flex items-center justify-between gap-4">
        <h2 id={prefix + "societies-title"} className="eyebrow m-0 min-w-0 flex items-center gap-[0.7em] text-balance">
          <span aria-hidden="true" className="text-primary">
            ◆
          </span>
          Societies, traditions and the CCRU
        </h2>
        <button type="button" className={`${styles.socAll} shrink-0`} aria-pressed={allOpen} onClick={() => setOpen(allOpen ? new Set() : new Set(SOCIETIES.map((s) => s.key)))}>
          {allOpen ? "Close all" : "Open all"}
        </button>
      </div>
      {BATCHES.map((batch) => (
        <div key={batch.key} className="flex flex-col gap-2.5">
          <h3 className={styles.socBatch}>
            {batch.title} <span>{batch.line}</span>
          </h3>
          <div className={styles.societies}>
            {batch.items.map((s) => (
              <Card prefix={prefix} key={s.key} s={s} on={open.has(s.key)} flip={() => flip(s.key)} />
            ))}
          </div>
        </div>
      ))}
      {open.size > 0 && (
        <p className="m-0 text-tiny text-ink-3">
          {Object.values(GROUND)
            .map((g) => `${g.label}: ${g.text}`)
            .join(" ")}
        </p>
      )}
    </section>
  );
}

/** One society's card: its mark, name and line, pressed open on its numbers. */
function Card({ prefix, s, on, flip }: { prefix: string; s: Society; on: boolean; flip: () => void }) {
  const count = s.rows.reduce((n, r) => n + r.ns.length, 0);
  return (
    <article id={`${prefix}society-${s.key}`} className={`${styles.society} scroll-mt-24`} data-open={on || undefined} style={{ "--soc": s.colour } as CSSProperties} aria-labelledby={`${prefix}soc-${s.key}`}>
      <button type="button" className={styles.socHead} aria-expanded={on} aria-controls={`${prefix}soc-rows-${s.key}`} onClick={flip}>
        <Emblem mark={s.mark} className={styles.socMark} />
        <span className={styles.socWords}>
          {/* the year it began, and what the year marks */}
          <span className={styles.socYear}>
            {s.since.text} · {s.since.note}
          </span>
          <span id={`${prefix}soc-${s.key}`} role="heading" aria-level={4} className={styles.socName}>
            {s.name}
          </span>
          <span className="block mb-2.5 text-tiny text-ink-3 leading-snug">{s.what}</span>
          <span className={styles.socCount}>
            {count} {count === 1 ? "number" : "numbers"}
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" className={styles.socChevron}>
              <path d="m3.5 6 4.5 4.5L12.5 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        </span>
      </button>
      <ul id={`${prefix}soc-rows-${s.key}`} className={styles.socRows} hidden={!on}>
        {s.rows.map((r) => (
          <li key={r.ns.join("-")} className={`${styles.socRow} ${r.ns.length > 1 ? styles.socRowMany : ""}`}>
            <span className={styles.socNums}>
              {r.ns.map((n) =>
                inAlmanac(n) ? (
                  <AlmanacLink key={n} value={n} className={styles.socNum} title={`${n} in the Index`}>
                    {n}
                  </AlmanacLink>
                ) : (
                  // no Index entry for it yet: the same chip, not a link
                  <span key={n} className={styles.socNum} data-plain="">
                    {n}
                  </span>
                ),
              )}
            </span>
            <span className="min-w-0 text-small text-ink-2 leading-snug">
              {r.why}{" "}
              <span className={styles.socGround} title={GROUND[r.ground].text}>
                {GROUND[r.ground].label}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </article>
  );
}
