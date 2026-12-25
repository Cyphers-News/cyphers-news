"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { CATEGORIES, CYPHERS, type Cypher } from "@/lib/cyphers/engine";
import { CYPHER_TABLES } from "@/lib/cyphers/tables";
import { CATEGORY_INTRO, CYPHER_INFO } from "@/lib/cyphers/info";
import { SectionHead } from "@/components/dex/SectionHead";
import { RailArrows } from "@/components/legion/RailArrows";
import { useRail } from "@/components/legion/rail";
import rail from "@/components/community/chart.module.css";
import s from "./ciphers.module.css";

/**
 * The Cyphers tab beside the Index: the calculator's About › Cyphers
 * Info, every cypher of the site in the calculator's order and categories,
 * as lit tiles in each cypher's own colour. Pressed, a
 * tile opens across its row on the calculator's write-up (info.ts, copied
 * from public/calc/quick-guide.js by scripts/cipher-info.mjs), its letter
 * chart and a box to try a word. Nothing here is saved.
 */
const TABLE = new Map(CYPHER_TABLES.map((d) => [d.name, d]));
const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
/** a–z shown as capitals unless the cypher counts capitals apart; every other script as it is */
const shown = (code: number, cs: boolean) => (!cs && code >= 97 && code <= 122 ? String.fromCharCode(code - 32) : String.fromCharCode(code));

export function Ciphers() {
  const [find, setFind] = useState("");
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const q = find.trim().toLowerCase();
  const groups = useMemo(
    () =>
      CATEGORIES.map((cat) => ({ cat, items: CYPHERS.filter((c) => c.cat === cat && (!q || c.name.toLowerCase().includes(q) || cat.toLowerCase().includes(q))) })).filter(
        (g) => g.items.length > 0,
      ),
    [q],
  );
  const flip = (name: string) =>
    setOpen((was) => {
      const next = new Set(was);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });

  return (
    <section aria-label="Every cypher" className="flex flex-col gap-7">
      <div className={s.tools}>
        <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder={`Find one of ${CYPHERS.length} cyphers`} aria-label="Find a cypher" className={s.find} />
        {!q && <Categories />}
      </div>

      {groups.length === 0 && <p className="m-0 text-small text-ink-3">No cypher by that name.</p>}

      {groups.map((g) => (
        <div key={g.cat} id={`cat-${slug(g.cat)}`} className={s.cat}>
          <SectionHead id={`cat-${slug(g.cat)}-title`} title={g.cat} caption={`${g.items.length} ${g.items.length === 1 ? "cypher" : "cyphers"}`} />
          {CATEGORY_INTRO[g.cat] && <p className={s.catLine}>{CATEGORY_INTRO[g.cat].paras.join(" ")}</p>}
          <div className={s.grid}>
            {g.items.map((c, i) => (
              <Card key={c.name} cy={c} no={i + 1} on={open.has(c.name)} flip={() => flip(c.name)} />
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}

/** The categories to jump to, in one row that swipes and slides as the Index's topics do. */
function Categories() {
  const { attach, edges, slide, style } = useRail<HTMLDivElement>();
  return (
    <nav aria-label="Cypher categories" className="flex">
      <div className={rail.railWrap}>
        <div ref={attach} style={style} className={`${rail.rail} ${rail.tabsRail} ${s.jump}`}>
          {CATEGORIES.map((cat) => (
            // a link the mouse could pick up would not let it pull the row
            <a key={cat} href={`#cat-${slug(cat)}`} draggable={false}>
              {cat}
            </a>
          ))}
        </div>
        <RailArrows edges={edges} slide={slide} label="categories" />
      </div>
    </nav>
  );
}

/** One cypher: its colour, name and first letters; pressed, its write-up, letter chart and a box to try a word. */
function Card({ cy, no, on, flip }: { cy: Cypher; no: number; on: boolean; flip: () => void }) {
  const def = TABLE.get(cy.name);
  const pairs = useMemo(() => (def ? def.chars.map((code, i) => ({ ch: shown(code, def.cs), v: def.values[i] })) : []), [def]);
  const info = CYPHER_INFO[cy.name];
  const id = `cipher-${slug(cy.name)}`;
  return (
    <article id={id} className={s.card} data-open={on || undefined} style={{ "--a": cy.colour } as CSSProperties} aria-labelledby={`${id}-name`}>
      <button type="button" className={s.head} aria-expanded={on} aria-controls={`${id}-more`} onClick={flip}>
        <span className={s.no}>{String(no).padStart(2, "0")}</span>
        <span className={s.orb} aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span id={`${id}-name`} role="heading" aria-level={3} className={s.name}>
            {cy.name}
          </span>
          <span className={s.peek} aria-hidden="true">
            {pairs.slice(0, 6).map((p, j) => (
              <span key={j}>
                {j > 0 && " · "}
                {p.ch} <b>{p.v}</b>
              </span>
            ))}
            {pairs.length > 6 && " …"}
          </span>
        </span>
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" className={s.chev}>
          <path d="m3.5 6 4.5 4.5L12.5 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {on && (
        <div id={`${id}-more`} className={s.drop}>
          <div className="flex flex-col gap-5">
            <div className={s.write}>
              {info ? (
                info.paras.map((p, j) => (
                  <p key={j}>
                    {j === 0 && info.icon ? `${info.icon} ` : ""}
                    {p}
                  </p>
                ))
              ) : (
                <p className={s.writeNone}>No write-up for this one yet in the calculator&rsquo;s Cyphers Info.</p>
              )}
            </div>
            <TryIt cy={cy} />
          </div>
          <div>
            <p className={s.label}>
              Letter chart <span className="normal-case tracking-normal">· {pairs.length} characters</span>
            </p>
            <ul className={s.chart}>
              {pairs.map((p, j) => (
                <li key={j} title={`${p.ch} = ${p.v}`}>
                  <span className={s.ch}>{p.ch}</span>
                  <span className={s.v}>{p.v}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </article>
  );
}

/** A box to type into and the value in this cypher, worked out as you type (the calculator's way, nothing saved). */
function TryIt({ cy }: { cy: Cypher }) {
  const [word, setWord] = useState("");
  const value = word.trim() ? cy.value(word) : null;
  return (
    <div>
      <p className={s.label}>Try a word</p>
      <div className={s.try}>
        <input value={word} onChange={(e) => setWord(e.target.value)} placeholder="Type a word or phrase" aria-label={`Try a word in ${cy.name}`} className={s.tryBox} maxLength={200} />
        <output aria-live="polite" className={s.tryValue}>
          {value ?? "—"}
        </output>
      </div>
    </div>
  );
}
