import type { CSSProperties } from "react";
import type { Cypher } from "@/lib/cyphers/engine";
import { NOTABLE } from "@/lib/news/notable";
import n from "./news.module.css";

/**
 * A text's values as one readout: each value in its cypher's colour, over a
 * short bar of that colour, with the cypher's initials (ORD, RED, RO…). A
 * value on a notable number is starred and lit, and says what it is in its
 * tooltip. `big` is the lead story's and the pick's size.
 */
export function Readout({ cyphers, values, big = false }: { cyphers: Cypher[]; values: number[]; big?: boolean }) {
  return (
    <span className={`${n.readout} ${big ? n.readoutBig : ""}`}>
      {cyphers.map((cy, i) => {
        const v = values[i] ?? 0;
        const ring = NOTABLE.has(v);
        return (
          <span key={cy.name} className={`${n.rv} ${ring ? n.rvRing : ""}`} style={{ "--c": cy.colour } as CSSProperties} title={ring ? `${cy.name}: ${NOTABLE.get(v)}` : cy.name}>
            <b>{v}</b>
            <small>{initials(cy.name)}</small>
          </span>
        );
      })}
    </span>
  );
}

/** "Reverse Full Reduction" → "RFR". */
export function initials(name: string): string {
  const parts = name.split(/[\s-]+/).filter(Boolean);
  if (parts.length === 1) return name.slice(0, 3).toUpperCase();
  return parts
    .map((p) => p[0])
    .join("")
    .slice(0, 4)
    .toUpperCase();
}
