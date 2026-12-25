import { useEffect, useRef } from "react";
import { calm } from "./fly";

/**
 * For a row of chips that slides sideways where the screen is narrow: whenever
 * another one is lit it comes to the middle of the row, so the one you chose
 * is never half off the edge (a collection just made is the last of its row).
 */
export function useLitInSight(lit: string | null | undefined) {
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = row.current?.getBoundingClientRect();
    const chip = row.current?.querySelector('[aria-pressed="true"]')?.getBoundingClientRect();
    if (chip && box) row.current?.scrollBy({ left: chip.left - box.left - (box.width - chip.width) / 2, behavior: calm() ? "auto" : "smooth" });
  }, [lit]);
  return row;
}
