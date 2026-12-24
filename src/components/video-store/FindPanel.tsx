"use client";

import { Fragment, useMemo, useRef, useState, useEffect } from "react";
import { find, makeIndex } from "@/lib/movies/match";
import { DECADES, TYPES, typeOf } from "@/lib/movies/rows";
import type { Who } from "@/lib/movies/shared";
import type { FilmType } from "@/lib/movies/types";
import type { Quality } from "@/lib/store3d/engine";
import { alsoKnownAs, archName, factsOf, listOf, yoursOf, type Listed, type Racks, type Tape } from "./tapes";
import s from "./store.module.css";

/** The arches: what is newest at the head of the list, then the decades in order, and your own. */
const ARCHES = ["just-in", "new", ...DECADES.map((d) => d.id), "yours"];

/** A film's own small cover, or its title on plain board when it has none or the picture will not come. */
function Cover({ src, title }: { src?: string | null; title: string }) {
  const [gone, setGone] = useState(false);
  if (!src || gone)
    return (
      <span className={s.noArt} aria-hidden="true">
        {title}
      </span>
    );
  // next/image has nothing to add to a picture this size
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setGone(true)} />;
}

/** An arch's name in the letters of its neon. They have no small ones, so a decade's "s" is set smaller: as tall as the figures it looks like one more of them. */
export function Neon({ name }: { name: string }) {
  // text, figure, text, figure, text: each figure had an "s" after it
  return <span>{name.split(/(\d)s/).map((part, i) => (i % 2 ? <Fragment key={i}>{part}<small>s</small></Fragment> : part))}</span>;
}

/** Films under no name of their own: what was looked for, what has just come in, yours. */
const plain = (films: Tape[]): Listed[] => (films.length ? [{ id: "", name: "", rows: [{ name: "", types: [], films }] }] : []);

/**
 * All tapes: every arch and every tape as plain buttons, decade by decade
 * and type by type as they stand. The quick way round the store, and the
 * whole store for anyone who would rather not (or cannot) move about in a
 * drawing.
 */
export function FindPanel({ all, racks, userId, who, quality, onQuality, onArch, onTape, onWords, onClose, flat, beside }: { all: Map<string, Tape>; racks: Racks; userId: string | null; who: Map<string, Who>; quality: Quality | null; onQuality: (q: Quality) => void; onArch: (id: string) => void; onTape: (id: string) => void; /** What was typed is on no shelf: on to the search that knows every film. */ onWords: (words: string) => void; onClose?: () => void; flat?: boolean; /** A tape's panel is open beside the wall of covers. */ beside?: boolean }) {
  const [q, setQ] = useState("");
  const [arch, setArch] = useState<string | null>(null);
  const [type, setType] = useState<FilmType | null>(null);
  const box = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!flat) box.current?.focus({ preventScroll: true });
  }, [flat]);
  /** A new list is read from its head; on a small screen it is the whole panel that scrolls. */
  const top = () => {
    panel.current?.scrollTo({ top: 0 });
    scroller.current?.scrollTo({ top: 0 });
  };

  const words = q.trim();
  const tapes = useMemo(() => [...all.values()], [all]);
  const index = useMemo(() => makeIndex(tapes.map((t) => ({ names: [t.title], makers: t.director, year: t.year, series: alsoKnownAs(t) }))), [tapes]);
  const decades = useMemo(() => listOf(all, racks), [all, racks]);
  /** What is behind each arch's button. */
  const arches = useMemo(
    () =>
      ARCHES.map((id) => {
        const list = id === "yours" ? plain(yoursOf(all, userId)) : id === "just-in" ? plain((racks[id] ?? []).flatMap((r) => r.films)) : id === "new" ? [{ id, name: "", rows: racks.new ?? [] }] : decades.filter((d) => d.id === id).map((d) => ({ ...d, name: "" }));
        return { id, list, many: list.reduce((n, d) => n + d.rows.reduce((m, r) => m + r.films.length, 0), 0) };
      }).filter((a) => a.many),
    [all, racks, userId, decades],
  );
  const list = useMemo(() => {
    const from = words ? plain(find(index, words, 60).map((f) => tapes[f.at])) : arch ? (arches.find((a) => a.id === arch)?.list ?? []) : decades;
    if (!type) return from;
    // one type is left, so there is no need to name it over and over
    return from.map((d) => ({ ...d, rows: plain(d.rows.flatMap((r) => r.films.filter((t) => typeOf(t) === type))).flatMap((p) => p.rows) })).filter((d) => d.rows.length);
  }, [tapes, index, arches, decades, arch, type, words]);
  const many = list.reduce((n, d) => n + d.rows.reduce((m, r) => m + r.films.length, 0), 0);
  const types = useMemo(() => new Set(tapes.map(typeOf)), [tapes]);

  return (
    <div ref={panel} className={flat ? s.flat : s.find} data-beside={beside || undefined} role={flat ? undefined : "dialog"} aria-label="All tapes">
      <div className={s.findTop}>
        <input
          ref={box}
          type="search"
          value={q}
          onChange={(e) => {
            // it is looked for among all of them, whatever type was being shown
            if (!words) setType(null);
            setQ(e.target.value);
          }}
          placeholder="Film, director or theme"
          aria-label="Find a film, a year, a director or a theme on the shelves"
        />
        {onClose && (
          <button type="button" className={s.iconBtn} onClick={onClose} aria-label="Close the list">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        )}
      </div>
      {flat && <p className={s.flatWhy}>This browser can&apos;t draw the 3D shop, so here is everything on its shelves.</p>}
      <div className={s.scroll} ref={scroller}>
        <div className={s.arches} role="group" aria-label="Decades">
          {arches.map((a) => (
            <button
              key={a.id}
              type="button"
              className={s.arch}
              aria-pressed={arch === a.id && !words}
              onClick={() => {
                // pressed again, it lets go: every tape is listed again
                const off = arch === a.id && !words;
                setQ("");
                setArch(off ? null : a.id);
                top();
                if (!off) onArch(a.id);
              }}
            >
              <Neon name={archName(a.id)} />
              <b>{a.many}</b>
            </button>
          ))}
        </div>
        <div className={s.byType}>
          <select
            value={type ?? ""}
            onChange={(e) => {
              setType((e.target.value || null) as FilmType | null);
              top();
            }}
            aria-label="Type of film"
          >
            <option value="">Every type</option>
            {TYPES.filter((t) => types.has(t.id)).map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <span role="status">{many === 1 ? "1 tape" : `${many} tapes`}</span>
        </div>
        <div className={s.found}>
          {list.map((d) => (
            <section key={d.id} aria-label={d.name || undefined}>
              {d.name && (
                <h2 className={s.decade}>
                  <Neon name={d.name} />
                </h2>
              )}
              {d.rows.map((r) => (
                <div key={r.name}>
                  {r.name && <h3 className={s.type}>{r.name}</h3>}
                  <ul>
                    {r.films.map((t) => (
                      <li key={t.id}>
                        <button type="button" onClick={() => onTape(t.id)}>
                          <Cover key={t.poster} src={t.poster} title={t.title} />
                          <span className={s.foundText}>
                            <span>{t.title}</span>
                            <small>{factsOf(t, who)}</small>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </section>
          ))}
          {!many && !words && <p className={s.none}>None of those here yet.</p>}
          {words && (
            <div className={s.notHere}>
              {!many && <p>{type ? "None of that type on the shelves." : "Not on the shelves yet."}</p>}
              <button type="button" className={s.btn} onClick={() => onWords(words)}>
                {many ? "Look for another film" : "Look it up"}
              </button>
            </div>
          )}
        </div>
      </div>
      {quality && (
        <div className={s.quality} role="group" aria-label="Picture quality">
          <span>Picture</span>
          {(["best", "balanced", "fast"] as const).map((x) => (
            <button key={x} type="button" aria-pressed={quality === x} onClick={() => onQuality(x)}>
              {x === "best" ? "Best" : x === "balanced" ? "Balanced" : "Fastest"}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
