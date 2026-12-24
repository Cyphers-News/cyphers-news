import type { CSSProperties } from "react";
import type { DayFx as Fx } from "@/lib/year/items";
import styles from "./year.module.css";

const BITS = [0, 1, 2, 3, 4, 5];

/**
 * A little celebration over a day: confetti falling on a
 * birthday, hearts floating up on a romantic date. Decoration only: hidden
 * from screen readers, and gone under reduced motion. `fall` is how far the
 * pieces travel, in px (a grid square is short, the day panel's head taller).
 */
export function DayFx({ kinds, fall = 120 }: { kinds: Fx[]; fall?: number }) {
  if (kinds.length === 0) return null;
  return (
    <span className={styles.fx} aria-hidden="true" style={{ "--fall": `${fall}px` } as CSSProperties}>
      {kinds.map((k) =>
        BITS.map((b) => (
          <i key={`${k}${b}`} data-k={k} style={{ "--i": b } as CSSProperties}>
            {k === "love" ? "♥" : null}
          </i>
        )),
      )}
    </span>
  );
}
