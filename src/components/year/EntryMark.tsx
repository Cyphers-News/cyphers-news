import { drawnIn } from "@/lib/year/fx";
import type { CalItem } from "@/lib/year/types";
import { FxArt } from "./FxArt";
import { paintVars } from "./paint";
import styles from "./year.module.css";

/**
 * What stands in front of an entry in a list: yours on its own colour (so a
 * brand is seen there too), with its animation's drawing where
 * it has one; the sky's dates keep their glyph.
 */
export function EntryMark({ item, large }: { item: CalItem; large?: boolean }) {
  const fx = item.done || item.faint ? undefined : item.fx;
  return (
    <span className={styles.entryMark} data-own={item.layer === "mine" || undefined} data-large={large || undefined} style={paintVars(fx ? drawnIn(item) : item.colour)} aria-hidden="true">
      {fx ? <FxArt kind={fx} /> : item.glyph}
    </span>
  );
}
