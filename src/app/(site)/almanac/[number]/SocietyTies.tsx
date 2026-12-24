import Link from "next/link";
import type { CSSProperties } from "react";
import { Emblem } from "@/components/almanac/Emblems";
import { GROUND, societyHref, tiesOf } from "@/lib/almanac/societies";
import styles from "../almanac.module.css";

/**
 * The societies a number belongs to: each one
 * in its own colour with its mark, what the number rests on, and a way to
 * its card on the Index page. Nothing when the number is on no card.
 */
export function SocietyTies({ n }: { n: number }) {
  const ties = tiesOf(n);
  if (!ties.length) return null;
  return (
    <section aria-labelledby="ties-title" className="flex flex-col gap-2">
      <h2 id="ties-title" className="microcap text-ink-3 m-0">
        On the society cards
      </h2>
      <ul className={styles.ties}>
        {ties.map(({ society: s, row: r }) => (
          <li key={`${s.key}-${r.ns.join("-")}`}>
            <Link href={societyHref(s.key) as never} className={styles.tie} style={{ "--soc": s.colour } as CSSProperties}>
              <Emblem mark={s.mark} size={36} className={styles.socMark} />
              <span className="min-w-0 flex-1 flex flex-col gap-1">
                <span className={styles.tieName}>{s.name}</span>
                <span className="text-small text-ink-2 leading-snug">{r.why}</span>
              </span>
              <span className={styles.tieGround} title={GROUND[r.ground].text}>
                {GROUND[r.ground].label}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
