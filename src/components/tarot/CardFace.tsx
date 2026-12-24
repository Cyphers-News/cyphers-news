"use client";

import Image from "next/image";
import { TAROT_ART } from "@/lib/tarot/art";
import type { Card } from "@/lib/tarot/deck";

// fire is crimson here, as in the deck's pictures (the site has no orange)
const SUIT_COLOUR: Record<string, string> = { Wands: "#ff5266", Cups: "#79adfc", Swords: "#cfd8dc", Pentacles: "#a2ff57" };

/**
 * A card's face. Once the deck's picture for it is in (art.ts), the picture
 * fills the card under a thin frame, with the numeral at the top and the
 * name along the foot, and a glow on hover. Until then it is drawn in SVG:
 * frame, numeral or suit glyph, the name along the foot. Turns when reversed.
 */
export function CardFace({ card, reversed, width = 120 }: { card: Card; reversed?: boolean; width?: number }) {
  const h = width * 1.66;
  const colour = card.suit ? SUIT_COLOUR[card.suit] : "#a2ff57";
  const art = TAROT_ART[card.id];
  if (art) {
    const px = (n: number) => `${(n * width) / 120}px`;
    return (
      <span
        role="img"
        aria-label={`${card.name}${reversed ? ", reversed" : ""}`}
        className="relative block overflow-hidden bg-well border border-line-ctrl hover:border-primary hover:shadow-[0_0_26px_rgba(162,255,87,0.35)]"
        style={{ width, height: h, transform: reversed ? "rotate(180deg)" : undefined, transition: "transform 400ms, box-shadow 200ms, border-color 200ms" }}
      >
        <Image src={art} alt="" fill sizes={`${Math.ceil(width)}px`} className="object-cover" />
        <span aria-hidden="true" className="absolute border pointer-events-none" style={{ inset: px(6), borderColor: colour, opacity: 0.45 }} />
        <span aria-hidden="true" className="absolute font-mono text-ink-2 [text-shadow:0_1px_3px_#000]" style={{ top: px(9), left: px(12), fontSize: px(9) }}>
          {card.arcana === "major" ? card.glyph : card.number}
        </span>
        <span
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 text-center text-ink-1 tracking-[0.06em] bg-[linear-gradient(to_top,rgba(0,0,0,.88),rgba(0,0,0,.55)_60%,transparent)]"
          style={{ paddingTop: px(22), paddingBottom: px(12), fontSize: px(8.5) }}
        >
          {card.name.toUpperCase()}
        </span>
      </span>
    );
  }
  const pips = card.arcana === "minor" && card.number <= 10 ? card.number : 0;
  return (
    <svg
      viewBox={`0 0 120 200`}
      width={width}
      height={h}
      role="img"
      aria-label={`${card.name}${reversed ? ", reversed" : ""}`}
      className="block"
      style={{ transform: reversed ? "rotate(180deg)" : undefined, transition: "transform 400ms" }}
    >
      <rect x="1" y="1" width="118" height="198" fill="var(--color-well)" stroke="var(--color-line-ctrl)" />
      <rect x="7" y="7" width="106" height="186" fill="none" stroke={colour} strokeOpacity="0.5" />
      {card.arcana === "major" ? (
        <>
          <text x="60" y="95" textAnchor="middle" fontSize="30" fontFamily="var(--font-mono, monospace)" fill={colour}>
            {card.glyph}
          </text>
          <line x1="30" y1="108" x2="90" y2="108" stroke={colour} strokeOpacity="0.6" />
        </>
      ) : pips > 0 ? (
        Array.from({ length: pips }).map((_, i) => {
          const cols = pips <= 3 ? 1 : 2;
          const rows = Math.ceil(pips / cols);
          const col = cols === 1 ? 0 : i % 2;
          const row = cols === 1 ? i : Math.floor(i / 2);
          const x = cols === 1 ? 60 : 42 + col * 36;
          const y = 100 - ((rows - 1) * 22) / 2 + row * 22;
          const last = cols === 2 && pips % 2 === 1 && i === pips - 1;
          return (
            <text key={i} x={last ? 60 : x} y={y} textAnchor="middle" dominantBaseline="central" fontSize="16" fill={colour}>
              {card.glyph}
            </text>
          );
        })
      ) : (
        <>
          <text x="60" y="88" textAnchor="middle" fontSize="34" fill={colour}>
            {card.glyph}
          </text>
          <text x="60" y="118" textAnchor="middle" fontSize="12" fontFamily="var(--font-mono, monospace)" fill="var(--color-ink-2)">
            {["", "", "", "", "", "", "", "", "", "", "", "P", "Kn", "Q", "K"][card.number]}
          </text>
        </>
      )}
      <text x="60" y="180" textAnchor="middle" fontSize="8.5" fontFamily="var(--font-sans, sans-serif)" fill="var(--color-ink-1)">
        {card.name.toUpperCase()}
      </text>
      <text x="14" y="20" fontSize="9" fontFamily="var(--font-mono, monospace)" fill="var(--color-ink-3)">
        {card.arcana === "major" ? card.glyph : card.number}
      </text>
    </svg>
  );
}
