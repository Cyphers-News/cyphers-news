"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type CSSProperties } from "react";
import { BASIS, DRAWERS, spiral, type DrawerKey, type Filed } from "@/lib/almanac/groups";
import { Societies } from "./Societies";
import styles from "./almanac.module.css";

export type DrawerEntry = Filed & { words: string; tagline: string };

/** The spiral runs 1 to this: the Almanac's plain numbers. */
const SPIRAL_TO = 333;
/** Half the spiral's width in cells: ring 9 holds 290 to 361. */
const R = 9;

/**
 * The Index's drawers. Pick a
 * drawer and its numbers light on an Ulam spiral of 1 to 333, with what the
 * drawer rests on said plainly (maths, a tradition, a modern belief, or the
 * Almanac's own filing), then the numbers themselves as tiles. The spiral
 * is for the eye; the tiles are the way in by keyboard. Opens on the most
 * decoded numbers: the featured shelf.
 *
 * Folded shut until pressed (so the society cards are in
 * sight when the Index opens); open from the start when the address names
 * a drawer (`startOpen`), as a number page's drawer links do. On the page
 * it is "Search by important numbers", in the society groups' display font,
 * with a plain Open button (plainly a drop-down); "drawer" stays only in the code and the address.
 */
export function Drawers({ entries, initial = "most", startOpen = false, startSocieties = false }: { startSocieties?:boolean; entries: DrawerEntry[]; initial?: DrawerKey; startOpen?: boolean }) {
  const router = useRouter();
  const [societies,setSocieties]=useState(startSocieties);
  const [open, setOpen] = useState(startOpen);
  const [key, setKey] = useState<DrawerKey>(initial);
  const drawer = DRAWERS.find((d) => d.key === key) ?? DRAWERS[0];
  const byN = useMemo(() => new Map(entries.map((e) => [e.n, e])), [entries]);
  const picked = useMemo(() => drawer.pick(entries).map((e) => byN.get(e.n) ?? (e as DrawerEntry)), [drawer, entries, byN]);
  const lit = useMemo(() => new Set(picked.map((e) => e.n)), [picked]);
  const onSpiral = picked.filter((e) => e.n <= SPIRAL_TO && e.kind === "number").length;
  const basis = BASIS[drawer.basis];

  const choose = (k: DrawerKey) => {
    setKey(k);
    // the drawer in the address, so a link or a reload opens it again
    window.history.replaceState(null, "", `/almanac?drawer=${k}#drawers`);
  };

  return (
    <section id="drawers" aria-labelledby="drawers-title" className={`surface-card p-5 flex flex-col gap-4 scroll-mt-20 ${open ? "" : styles.drawersShut}`} style={{ "--d": drawer.colour } as CSSProperties}>
      <h2 id="drawers-title" className="m-0">
        <button type="button" aria-expanded={open} aria-controls="drawers-body" onClick={() => setOpen((o) => !o)} className={styles.numbersToggle}>
          <span className="flex-1 min-w-0 flex flex-col gap-1.5">
            <span className={styles.numbersTitle}>Search by important numbers</span>
            <span className={styles.numbersLine}>
              Explore secret societies, primes, angel numbers and more.
            </span>
          </span>
          <span className={styles.numbersOpen}>
            {open ? "Close" : "Open"}
            <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true" className={`${styles.socChevron} ${open ? "rotate-180" : ""}`}>
              <path d="m3.5 6 4.5 4.5L12.5 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        </button>
      </h2>

      <div className={styles.browseModes} role="group" aria-label="Search by important numbers">
        <button type="button" aria-pressed={open&&!societies} onClick={()=>{setSocieties(false);setOpen(true);choose(key)}}>Number lists</button>
        <button type="button" aria-pressed={open&&societies} onClick={()=>{setSocieties(true);setOpen(true);window.history.replaceState(null,"","/almanac?drawer=societies#drawers")}}>Secret societies</button>
      </div>
      {/* no display class while shut: a flex class would beat the hidden attribute */}
      <div id="drawers-body" hidden={!open} className={open ? "flex flex-col gap-4" : undefined}>

      {societies ? <Societies inDrawer /> : <>
      {/* on a phone the drawers are one swipeable row, so the spiral is in sight */}
      <div role="group" aria-label="Lists of important numbers" className="flex flex-wrap gap-1.5 max-desk:flex-nowrap max-desk:overflow-x-auto max-desk:[scrollbar-width:none] max-desk:-mx-5 max-desk:px-5 max-desk:[&>*]:shrink-0">
        {DRAWERS.map((d) => {
          const on = d.key === key;
          return (
            <button
              key={d.key}
              type="button"
              aria-pressed={on}
              onClick={() => choose(d.key)}
              style={{ "--c": d.colour } as CSSProperties}
              className={`rounded-full border px-3 py-[5px] text-tiny font-medium cursor-pointer flex items-center gap-1.5 ${on ? "border-[var(--c)] text-ink-1 bg-[color-mix(in_srgb,var(--c)_16%,transparent)] shadow-[0_0_14px_color-mix(in_srgb,var(--c)_35%,transparent)]" : "border-line-ctrl bg-transparent text-ink-2 hover:text-ink-1 hover:border-[var(--c)]"}`}
            >
              <span aria-hidden="true" className="text-[var(--c)]">
                {d.glyph}
              </span>
              {d.label}
            </button>
          );
        })}
      </div>

      <div className="grid gap-5 desk:grid-cols-[minmax(0,26rem)_1fr] items-start">
        <Spiral lit={lit} colour={drawer.colour} entries={byN} onOpen={(n) => router.push(`/almanac/${n}` as never)} />

        <div className="flex flex-col gap-3 min-w-0">
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="m-0 font-display font-normal text-[1.9rem] leading-none tracking-[0.03em] text-ink-1">
                <span aria-hidden="true" className="text-[var(--d)] mr-2">
                  {drawer.glyph}
                </span>
                {drawer.label}
              </h3>
              <span title={basis.text} className={`${styles.basis} ${styles[`basis_${drawer.basis}`]}`}>
                {basis.label}
              </span>
            </div>
            <p className="m-0 text-small text-ink-2">{drawer.blurb}</p>
            <p className="m-0 text-tiny text-ink-3">
              {picked.length} {picked.length === 1 ? "entry" : "entries"}
              {onSpiral < picked.length && onSpiral > 0 ? ` · ${onSpiral} on the spiral, the rest past 333` : ""}
              {onSpiral === 0 && picked.length > 0 ? " · all past 333, so none on the spiral" : ""}
              {" · "}
              <span title={basis.text}>{basis.text}</span>
            </p>
          </div>

          <ul className={`m-0 p-0 list-none ${styles.tiles}`}>
            {picked.map((e) => (
              <li key={e.n}>
                <Link href={`/almanac/${e.n}` as never} className={styles.tile} title={e.words}>
                  <b>{e.n}</b>
                  <small>{e.phrases} phrases</small>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
      </>}
      </div>
    </section>
  );
}

/**
 * 1 to 333 wound outward from the centre (an Ulam spiral), each number a
 * cell; the drawer's numbers lit in its colour, the path between them a
 * faint thread. Pointer only: every lit number is also a tile beside it.
 */
function Spiral({ lit, colour, entries, onOpen }: { lit: Set<number>; colour: string; entries: Map<number, DrawerEntry>; onOpen: (n: number) => void }) {
  const cells = useMemo(() => Array.from({ length: SPIRAL_TO }, (_, i) => ({ n: i + 1, ...spiral(i + 1) })), []);
  const thread = useMemo(() => cells.map((c, i) => `${i ? "L" : "M"}${c.x} ${-c.y}`).join(" "), [cells]);
  const box = R + 0.5;
  return (
    <svg
      viewBox={`${-box} ${-box} ${box * 2} ${box * 2}`}
      role="img"
      aria-label={`An Ulam spiral of 1 to ${SPIRAL_TO}, with ${[...lit].filter((n) => n <= SPIRAL_TO).length} numbers lit`}
      className="w-full max-w-[26rem] aspect-square mx-auto desk:mx-0 select-none"
      style={{ "--c": colour } as CSSProperties}
    >
      <path d={thread} fill="none" stroke="rgba(162,255,87,0.12)" strokeWidth={0.06} strokeLinejoin="round" />
      {cells.map((c) => {
        const on = lit.has(c.n);
        const e = entries.get(c.n);
        return (
          <g key={c.n} transform={`translate(${c.x} ${-c.y})`} className={on ? styles.cellOn : styles.cellOff} onClick={() => onOpen(c.n)}>
            <title>{e ? `${c.n} · ${e.words.toLowerCase()}` : String(c.n)}</title>
            <rect x={-0.44} y={-0.44} width={0.88} height={0.88} rx={0.16} />
            <text y={0.13} textAnchor="middle" fontSize={c.n > 99 ? 0.32 : 0.38}>
              {c.n}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
