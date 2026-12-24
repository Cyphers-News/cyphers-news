"use client";

import Link from "next/link";
import { useState, type CSSProperties } from "react";
import fx from "@/components/astro/astro.module.css";
import { glowMove } from "@/components/astro/Spotlight";
import { LEGACY_GROUPS, type Page } from "@/lib/nav";
import { Tabs } from "@/components/community/ui";

/*
 * Legacy › Reports, the menu half: where each kind of reading is made, on a
 * shelf with tabs. Under it (the page's other half) every reading you saved.
 * Moved here from the old Legacy hub, which is the soul record now.
 */

const BLURB: Record<string, string> = {
  astrology: "Your natal chart, tropical or sidereal, and the people you keep.",
  "love-and-friendship": "Love, friendship, career, money, home, creativity, purpose.",
  compatibility: "Two charts, two names, one reading.",
  transits: "What is moving over your chart today.",
  calendar: "Your year as a calendar: key days, notes and plans.",
  tarot: "Pull the cards; the readings you keep are in Tarot reports.",
  "personal-gematria": "Your name and your birth date through the cyphers.",
  "brand-gematria": "A brand, a project or a title, read as numbers.",
  reiki: "Energy work and its timing.",
  insights: "Today, in your numbers.",
};
/** Each report's colour and mark on the shelf, matching the astrology nav and the reports' own colours. */
const LOOK: Record<string, { c: string; g: string }> = {
  astrology: { c: "#a2ff57", g: "☉" },
  "love-and-friendship": { c: "#ff8fc8", g: "♡" },
  compatibility: { c: "#ff6f8a", g: "⚭" },
  transits: { c: "#3ae1da", g: "↻" },
  calendar: { c: "#ffd447", g: "▦" },
  tarot: { c: "#ffd65c", g: "✶" },
  "personal-gematria": { c: "#a2ff57", g: "#" },
  "brand-gematria": { c: "#3ae1da", g: "◆" },
  reiki: { c: "#6dffb8", g: "❀" },
  insights: { c: "#9cc8ff", g: "◎" },
};
const SHELF_TINT: Record<string, string> = { Astrology: "#a2ff57", "Tarot and gematria": "#ffd65c", Soul: "#9cc8ff" };

const slugOf = (p: Page) => p.href.slice(1);

export function ReportsShelf() {
  const [shelf, setShelf] = useState(LEGACY_GROUPS[0].title);
  const shown = LEGACY_GROUPS.find((g) => g.title === shelf) ?? LEGACY_GROUPS[0];
  return (
    <section className="flex flex-col gap-3" aria-label="Make a reading" onPointerMove={glowMove}>
      <h2 className="m-0 font-display text-[clamp(1.8rem,3vw,2.4rem)] leading-none tracking-[0.02em] text-ink-1">Make a reading</h2>
      {/* one line you can swipe on a phone, instead of wrapping onto two */}
      <div className="max-desk:overflow-x-auto max-desk:[scrollbar-width:none] max-desk:[&>[role=tablist]]:flex-nowrap max-desk:[&>[role=tablist]]:max-w-none">
        <Tabs label="Kinds of reading" value={shown.title} onChange={setShelf} items={LEGACY_GROUPS.map((g) => ({ key: g.title, label: g.title, count: g.pages.length, tint: SHELF_TINT[g.title] }))} />
      </div>
      <ul key={shown.title} className="m-0 p-0 list-none grid gap-2 desk:gap-3 grid-cols-2 desk:grid-cols-3" data-in="">
        {shown.pages.map((p, i) => (
          <Item key={p.href} p={p} i={i} />
        ))}
      </ul>
    </section>
  );
}

function Item({ p, i }: { p: Page; i: number }) {
  const slug = slugOf(p);
  const look = LOOK[slug] ?? { c: "#a2ff57", g: "✦" };
  return (
    <li className="flex">
      <Link
        href={p.href as never}
        data-glow
        className={`${fx.card} ${fx.deal} flex w-full items-start gap-2.5 desk:gap-3 px-3 py-2.5 desk:px-4 desk:py-3.5 no-underline`}
        style={{ "--a": look.c, "--b": look.c, "--i": i } as CSSProperties}
      >
        <span aria-hidden="true" className={fx.mark} style={{ fontSize: "5.5rem" }}>
          {look.g}
        </span>
        <span aria-hidden="true" className="grid place-items-center shrink-0 w-8 h-8 desk:w-10 desk:h-10 rounded-full border text-[15px] desk:text-[18px]" style={{ color: look.c, borderColor: `${look.c}88`, background: `${look.c}14`, textShadow: `0 0 12px ${look.c}` }}>
          {look.g}
        </span>
        <span className="min-w-0">
          <span className="block font-display text-[1.15rem] desk:text-[1.45rem] leading-none tracking-[0.04em]" style={{ color: look.c, textShadow: `0 0 18px ${look.c}55` }}>
            {p.label}
          </span>
          {/* two to a row on a phone: the name alone, the line under it on a desk */}
          <span className="block text-tiny text-ink-2 mt-1 max-desk:hidden">{BLURB[slug] ?? ""}</span>
        </span>
      </Link>
    </li>
  );
}
