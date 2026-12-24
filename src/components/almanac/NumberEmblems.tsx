import Link from "next/link";
import type { CSSProperties } from "react";
import { numberIn } from "@/components/log/read-sighting";
import { societyHref, tiesOf, type Row, type Society } from "@/lib/almanac/societies";
import { Emblem } from "./Emblems";
import { SmallEmblem } from "./SmallEmblems";
import s from "./number-emblems.module.css";

/** The most marks side by side; the rest are counted: "+1". */
const MOST = 3;
/** From this size up the Index cards' own drawings read well; under it, the ones cut for small sizes. */
const CARD_SIZE = 40;

type Numbers = readonly (number | null | undefined)[];
type Held = { n: number; society: Society; row: Row };

/** The societies some numbers belong to, one each: the first number's own first, then what the others add, in their order. */
export function societiesOf(numbers: Numbers): Held[] {
  const held = new Map<string, Held>();
  for (const n of new Set(numbers)) {
    if (n === null || n === undefined) continue;
    for (const { society, row } of tiesOf(n)) if (!held.has(society.key)) held.set(society.key, { n, society, row });
  }
  return [...held.values()];
}

/** "322 · Skull and Bones: On the society's emblem, under the skull and crossbones." */
const inWords = (h: Held) => `${h.n} · ${h.society.name}: ${h.row.why}`;

type Props = {
  value: number | null | undefined;
  /** The numbers of its further cyphers, or of a word in each cypher that is on. */
  also?: Numbers;
  /** Its words. When they are a number themselves ("322", "3:22"), that is the number somebody put in, and the only one that counts: what a cypher makes of its digits (3 + 2 + 2) says nothing about it. */
  phrase?: string;
  /** In px. Left out, it is the --emblem of whatever it sits in, or 22. */
  size?: number;
  /** Marks that are not links: inside something that is a link or a button itself, or where a press must not leave the page. */
  plain?: boolean;
  className?: string;
};

/**
 * The marks of the societies, traditions and the CCRU whose numbers an
 * entry holds (a find on any of their numbers shows the
 * emblem in the Log): each in its own colour, one per society. For a number
 * that was typed (`phrase`, when it is one) that number's own; for words
 * `value`'s, then those of its further cyphers (`also`). Each is a link to its card in
 * the Index and says why the number is on it. Nothing at all when no number
 * matches, so it can go beside any number.
 */
export function NumberEmblems({ value, also = [], phrase = "", size, plain = false, className = "" }: Props) {
  const typed = numberIn(phrase);
  const held = societiesOf(typed === null ? [value, ...also] : [typed]);
  if (!held.length) return null;
  const rest = held.slice(MOST);
  return (
    <span className={`${s.marks} ${className}`} style={size ? ({ "--emblem": `${size}px` } as CSSProperties) : undefined}>
      {held.slice(0, MOST).map((h) => {
        const drawing = size && size >= CARD_SIZE ? <Emblem mark={h.society.mark} size={size} /> : <SmallEmblem mark={h.society.mark} size={size} />;
        const look = { className: s.mark, style: { "--soc": h.society.colour } as CSSProperties, title: inWords(h), "aria-label": inWords(h) };
        return plain ? (
          <span key={h.society.key} role="img" {...look}>
            {drawing}
          </span>
        ) : (
          <Link key={h.society.key} href={societyHref(h.society.key) as never} prefetch={false} {...look}>
            {drawing}
          </Link>
        );
      })}
      {rest.length > 0 && (
        <span className={s.more} role="img" title={rest.map(inWords).join("\n")} aria-label={`And ${rest.length} more. ${rest.map(inWords).join(" ")}`}>
          +{rest.length}
        </span>
      )}
    </span>
  );
}
