"use client";

import { useEffect, useEffectEvent, useId, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type RefObject } from "react";
import { parseFilmLink, slugOf } from "@/lib/movies/link";
import { find, makeIndex, type Index } from "@/lib/movies/match";
import { sameFilm, withoutYear } from "@/lib/movies/same";
import type { Who } from "@/lib/movies/shared";
import { isArticle, meaningOf, wordsOf } from "@/lib/movies/words";
import { byLine, type Tape } from "./tapes";
import s from "./filmbox.module.css";

/**
 * The box at the head of the video store: type any film's name and press it
 * to have its tape. The shop's own tapes answer at once, from what the page
 * already holds; every other film comes from /api/movies/search a moment
 * later. A Wikipedia or IMDb link pasted in works as well.
 *
 * It only says what was chosen (`onPick`). Bringing the tape is the shop's.
 */

/** A tape in the shop, a film that is not (`film` is its article, "They_Live"), or the link somebody pasted. */
export type FilmPick = { tape: string } | { film: string; title: string } | { link: string };

/** A film as /api/movies/search gives it. */
type Film = { wiki: string; title: string; year: number | null; director: string | null; exact?: boolean };
type Answer = {
  films: Film[];
  /** The first one has every word as it was typed; the rest of the time these are guesses. */
  sure: boolean;
  /** Nobody else is being asked. */
  done: boolean;
  /** Wikipedia was too busy to be asked, or the search did not answer at all. */
  missed?: "wikipedia" | "all";
};
type Row = { key: string; title: string; year: number | null; facts: (string | null | undefined | false)[]; cover?: string | null; exact?: boolean; pick: FilmPick };

const SEARCH = "/api/movies/search";
const LONGEST = 100;
/** Long enough that a quick typist asks once a word or so, too short to be seen. */
const PAUSE = 90;
/** Wikipedia is asked only when somebody has stopped typing. */
const LONG_PAUSE = 420;
const COVERS_PAUSE = 200;
const MOST_ON_SHELF = 6;
const MOST_KEPT = 80;

/** What is typed, as it is asked for and remembered: without the marks nobody sees that come along with a copied name. */
const asWords = (text: string) =>
  text
    .replace(/\p{Cf}+/gu, "")
    .replace(/[\s\p{C}]+/gu, " ")
    .toLowerCase()
    .trim()
    .slice(0, LONGEST)
    // an emoji cut in half is no letter
    .replace(/\p{C}+/gu, "")
    .trim();

async function askFor<T>(query: string, signal: AbortSignal): Promise<T | null> {
  try {
    const res = await fetch(`${SEARCH}?${query}`, { signal });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

/* --------------------------------------------------------------- the rows */

type Shop = { tapes: Tape[]; index: Index; byArticle: Map<string, Tape>; chart: Tape[] };

const openShop = (tapes: Tape[]): Shop => ({
  tapes,
  index: makeIndex(tapes.map((t) => ({ names: [withoutYear(t.title)], makers: t.director, year: t.year }))),
  byArticle: new Map(tapes.filter((t) => t.wiki).map((t) => [slugOf(t.wiki), t])),
  // a film off the chart has a name and a year, and no article
  chart: tapes.filter((t) => !t.wiki),
});

/** The rows for what is typed: tapes in the shop that match, then every other film, none of them twice. `sure` is false when all of them are guesses. */
function rowsFor({ tapes, index, byArticle, chart }: Shop, words: string, answer: Answer | null, who: Map<string, Who>) {
  const shelf: Row[] = [];
  const others: Row[] = [];
  const put = (t: Tape, exact?: boolean) => {
    if (shelf.some((r) => r.key === t.id)) return;
    const by = byLine(t, who);
    shelf.push({ key: t.id, title: withoutYear(t.title), year: t.year, facts: [t.director, by && `added by ${by === "A member" ? "a member" : by}`], cover: t.poster, exact, pick: { tape: t.id } });
  };

  const here = find(index, words, MOST_ON_SHELF);
  for (const f of here) if (f.good) put(tapes[f.at], f.exact);
  // no guesses under a tape that is what was typed
  for (const f of answer?.sure || !shelf.length ? (answer?.films ?? []) : []) {
    // in the shop under another name than the one typed: "se7en"
    const tape = byArticle.get(f.wiki) ?? chart.find((t) => sameFilm(t, f));
    if (tape) put(tape, f.exact);
    else others.push({ key: `film:${f.wiki}`, title: f.title, year: f.year, facts: [f.director], exact: f.exact, pick: { film: f.wiki, title: f.title } });
  }
  // a tape whose name is only something like it, when nothing better turned up
  if (answer?.done && !answer.sure && !shelf.length) for (const f of here.slice(0, 3)) put(tapes[f.at]);
  shelf.sort((a, b) => Number(!!b.exact) - Number(!!a.exact));
  return { shelf, others, sure: here.some((f) => f.good) || !!answer?.sure };
}

/** A name as it is compared: "Rocky IV" is "rocky", "4", and "The Matrix" is "matrix". */
const plain = (name: string) =>
  wordsOf(name)
    .map(meaningOf)
    .filter((w, i) => i > 0 || !isArticle(w));

/** The row Enter takes: the film whose name was typed, or typed all but its end ("back to the f"), or the first. */
function bestOf(rows: Row[], words: string): Row | undefined {
  const typed = plain(words);
  const end = typed.length - 1;
  const nearly = (r: Row) => {
    const name = plain(r.title);
    return name.length === typed.length && name.every((w, i) => (i === end ? w.startsWith(typed[i]) : w === typed[i]));
  };
  return rows.find((r) => r.exact) ?? (words.length > 2 ? rows.find(nearly) : undefined) ?? rows[0];
}

/** What an earlier, shorter text had found, as far as it still fits: shown until these words have their own answer, so that the list does not blink at every letter. */
function soFar(answers: ReadonlyMap<string, Answer>, words: string): Answer | null {
  for (let end = words.length - 1; end > 0; end--) {
    const films = answers.get(words.slice(0, end).trim())?.films;
    if (!films) continue;
    const fits = new Set(find(makeIndex(films.map((f) => ({ names: [f.title], makers: f.director, year: f.year }))), words, films.length).flatMap((f) => (f.good ? [f.at] : [])));
    return { films: films.flatMap((f, i) => (fits.has(i) ? [{ ...f, exact: false }] : [])), sure: true, done: false };
  }
  return null;
}

/** The one row for a link, or null when it is a link to anything but a film. Undefined for ordinary words. */
function linkRow(text: string): Row | null | undefined {
  const ref = parseFilmLink(text);
  // "Alibi.com" is a site, and a film as well
  if (!ref) return /[/@]|^\s*www\./i.test(text) ? null : undefined;
  if (ref.kind === "title") return undefined;
  const what = ref.kind === "imdb" ? `IMDb ${ref.id}` : withoutYear(ref.title);
  return { key: "link", title: "Wrap this film", year: null, facts: [what, ref.kind === "wiki" && "from Wikipedia"], exact: true, pick: { link: text.trim() } };
}

const plural = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;

/** What the list holds, for somebody who hears it rather than sees it. */
function spoken(shelf: number, others: number): string {
  if (!shelf) return `${plural(others, "film", "films")}, not on the shelves yet`;
  return `${shelf} on the shelves${others ? `, ${plural(others, "other film", "other films")}` : ""}`;
}

/* ---------------------------------------------------------------- the box */

export function FilmBox({
  tapes,
  who,
  busy,
  onPick,
  onType,
  inputRef,
  describedBy,
  autoFocus,
  words: given = null,
  worth = null,
}: {
  /** Everything in the shop. */
  tapes: Tape[];
  who: Map<string, Who>;
  /** What the shop is doing with the last pick, while it does it. */
  busy: string | null;
  onPick: (p: FilmPick) => void;
  onType?: () => void;
  inputRef?: RefObject<HTMLInputElement | null>;
  describedBy?: string;
  autoFocus?: boolean;
  /** Words from elsewhere on the page, put in as if they had been typed here: a new object each time. */
  words?: { text: string } | null;
  /** What a film earns whoever brings it in; null for a visitor, who earns nothing. */
  worth?: number | null;
}) {
  const id = useId();
  const own = useRef<HTMLInputElement>(null);
  const input = inputRef ?? own;
  const box = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  /** A tape was had with these words: the next visit to the box starts afresh. */
  const used = useRef(false);

  const [text, setText] = useState(given?.text ?? "");
  const [open, setOpen] = useState(!!given);
  /** The row somebody walked to, with the arrows or the mouse. */
  const [chosen, setChosen] = useState<string | null>(null);
  /** Enter was pressed before the answer was here. */
  const [waiting, setWaiting] = useState(false);
  /** By the words they answer, so that an old one can never stand under new words. */
  const [answers, setAnswers] = useState<ReadonlyMap<string, Answer>>(new Map());
  /** By article; null for one that has none. */
  const [covers, setCovers] = useState<Record<string, string | null>>({});

  const [lastGiven, setLastGiven] = useState(given);
  if (given !== lastGiven) {
    setLastGiven(given);
    if (given) write(given.text);
  }

  const shop = useMemo(() => openShop(tapes), [tapes]);
  const words = asWords(text);
  const answer = answers.get(words) ?? null;
  const link = useMemo(() => linkRow(text), [text]);
  const { shelf, others, sure } = useMemo(
    () => (link !== undefined || !words ? { shelf: [], others: link ? [link] : [], sure: true } : rowsFor(shop, words, answer ?? soFar(answers, words), who)),
    [link, words, shop, answer, answers, who],
  );
  const rows = [...shelf, ...others];
  const best = bestOf(rows, words);

  /** Whether the best row is the best there will be, so that Enter may take it. */
  const settled = link !== undefined || shelf.some((r) => r.exact) || (!!answer && (sure || answer.done));
  const active = rows.find((r) => r.key === chosen) ?? (settled ? best : undefined);
  /** Lit while its answer is on the way too, or the light would go out at every letter. A guess is not lit before it is all there is. */
  const lit = active ?? (sure ? best : undefined);

  const asking = !words || link !== undefined ? null : !answer ? "list" : answer.done ? null : "wikipedia";
  const note =
    link === null
      ? "That link isn't a film on Wikipedia or IMDb."
      : rows.length || !words
        ? null
        : asking
          ? "Looking"
          : answer?.missed === "all"
            ? "The search isn't answering just now. Try again in a minute."
            : answer?.missed
              ? "Not one we know, and Wikipedia is too busy to ask. Try again in a minute."
              : "No film by that name. A Wiki or IMDb link works too.";
  const showing = open && (rows.length > 0 || !!note);

  // ---- asking ----------------------------------------------------------------------------------

  const arrived = useEffectEvent((from: string, got: Answer) => {
    const before = answers.get(from);
    // somebody is on their way down the list: what comes late goes at its end, and nothing moves under their finger
    const films = before && chosen ? [...before.films, ...got.films.filter((f) => !before.films.some((b) => b.wiki === f.wiki))] : got.films;
    const now = { ...got, films };
    setAnswers((all) => {
      const next = new Map(all).set(from, now);
      if (next.size > MOST_KEPT) next.delete(next.keys().next().value!);
      return next;
    });
    if (!waiting) return;
    const found = rowsFor(shop, from, now, who);
    if (!found.sure && !now.done) return;
    setWaiting(false);
    const row = bestOf([...found.shelf, ...found.others], from);
    if (row) take(row);
  });

  useEffect(() => {
    if (!open || !asking) return;
    const c = new AbortController();
    const quick = asking === "list";
    const t = setTimeout(
      async () => {
        const got = await askFor<{ films: Film[]; sure: boolean; more?: boolean; busy?: boolean }>(`q=${encodeURIComponent(words)}${quick ? "&quick=1" : ""}`, c.signal);
        // the words have changed since
        if (c.signal.aborted) return;
        if (got) arrived(words, { films: got.films, sure: got.sure, done: !got.more, missed: got.busy ? "wikipedia" : undefined });
        else arrived(words, { films: answer?.films ?? [], sure: !!answer?.sure, done: true, missed: quick ? "all" : "wikipedia" });
      },
      waiting ? 0 : quick ? PAUSE : LONG_PAUSE,
    );
    return () => {
      clearTimeout(t);
      c.abort();
    };
  }, [open, asking, words, waiting, answer]);

  const bare = showing && answer?.done ? others.flatMap((r) => ("film" in r.pick && !(r.pick.film in covers) ? [r.pick.film] : [])).slice(0, 8) : [];
  const wanted = bare.map(encodeURIComponent).join("%7C");
  useEffect(() => {
    if (!wanted) return;
    const c = new AbortController();
    const t = setTimeout(async () => {
      const got = await askFor<{ covers: Record<string, string>; busy?: boolean }>(`covers=${wanted}`, c.signal);
      if (!got || c.signal.aborted) return;
      const names = wanted.split("%7C").map(decodeURIComponent);
      // no cover, and nobody was too busy to say so: not asked for again
      setCovers((all) => ({ ...all, ...Object.fromEntries(names.flatMap((n) => (got.covers[n] || !got.busy ? [[n, got.covers[n] ?? null]] : []))) }));
    }, COVERS_PAUSE);
    return () => {
      clearTimeout(t);
      c.abort();
    };
  }, [wanted]);

  // ---- open and closed ---------------------------------------------------------------------------

  function close() {
    setOpen(false);
    setWaiting(false);
    setChosen(null);
  }

  const closeNow = useEffectEvent(close);
  useEffect(() => {
    if (!open) return;
    // ahead of the page: the shop keeps presses on its picture to itself
    const press = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) closeNow();
    };
    window.addEventListener("pointerdown", press, true);
    return () => window.removeEventListener("pointerdown", press, true);
  }, [open]);

  // a page you leave is kept as it was, and should not be found with its list hanging open
  useLayoutEffect(() => () => setOpen(false), []);

  useEffect(() => {
    if (autoFocus) input.current?.focus({ preventScroll: true });
  }, [autoFocus, input]);

  // the list ends where the window does, or the phone's keyboard
  useLayoutEffect(() => {
    if (!showing) return;
    const seen = window.visualViewport;
    let lifted = false;
    const measure = () => {
      if (!box.current) return;
      const keyboard = !!seen && seen.height < window.innerHeight - 120;
      // the site's own tabs along the foot of a phone (globals.css); the keyboard covers them
      const tabs = !keyboard && window.innerWidth < 768 ? 62 : 0;
      const room = (seen ? seen.offsetTop + seen.height : window.innerHeight) - box.current.getBoundingClientRect().bottom - tabs - 16;
      if (keyboard && room < 260 && !lifted) {
        lifted = true;
        box.current.scrollIntoView({ block: "start" });
      }
      panel.current?.style.setProperty("--room", `${Math.max(150, Math.round(room))}px`);
    };
    measure();
    seen?.addEventListener("resize", measure);
    seen?.addEventListener("scroll", measure);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, { passive: true });
    return () => {
      seen?.removeEventListener("resize", measure);
      seen?.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure);
    };
  }, [showing]);

  // ---- what somebody does ------------------------------------------------------------------------

  function write(value: string) {
    setText(value);
    setOpen(true);
    setWaiting(false);
    setChosen(null);
  }

  function take(row: Row) {
    if (busy) return;
    close();
    used.current = true;
    // out of the way of the tape: on a phone the keyboard goes too
    input.current?.blur();
    onPick(row.pick);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!text.trim()) return input.current?.focus();
    if (active) return take(active);
    setOpen(true);
    if (link === null) return;
    // asked before the answer is back, or once more after none came
    if (answer?.missed)
      setAnswers((all) => {
        const next = new Map(all);
        next.delete(words);
        return next;
      });
    if (!settled || answer?.missed) setWaiting(true);
  }

  const idOf = (row: Row) => `${id}-${rows.indexOf(row)}`;

  function walk(e: KeyboardEvent, to: number) {
    e.preventDefault();
    const row = rows[(to + rows.length) % rows.length];
    setChosen(row.key);
    document.getElementById(idOf(row))?.scrollIntoView({ block: "nearest" });
  }

  function keys(e: KeyboardEvent<HTMLInputElement>) {
    // half way through a word in Japanese, Chinese or Korean, the keys belong to the word
    if (e.nativeEvent.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
    const at = active ? rows.indexOf(active) : -1;
    if (!showing || !rows.length) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        setOpen(true);
      }
    } else if (e.key === "ArrowDown") walk(e, at + 1);
    else if (e.key === "ArrowUp") walk(e, at < 0 ? -1 : at - 1);
    // until somebody walks the list these two belong to the words
    else if (e.key === "Home" && chosen && !e.shiftKey) walk(e, 0);
    else if (e.key === "End" && chosen && !e.shiftKey) walk(e, -1);
  }

  function escape(e: KeyboardEvent) {
    if (e.key !== "Escape" || e.nativeEvent.isComposing || (!showing && !text)) return;
    // the page has uses of its own for this key
    e.preventDefault();
    e.stopPropagation();
    if (showing) close();
    else clear();
  }

  function clear() {
    close();
    setText("");
    onType?.();
    input.current?.focus();
  }

  const group = (name: string, list: Row[], earns: number | null = null) =>
    list.length > 0 && (
      <div role="group" aria-label={earns ? `${name}, ${earns} Thanks each` : name}>
        {link === undefined && (
          <div className={s.name} aria-hidden="true">
            {name}
            {earns && <b>⭐ {earns} each</b>}
          </div>
        )}
        {list.map((r) => (
          <div
            key={r.key}
            id={idOf(r)}
            role="option"
            aria-selected={r === lit}
            className={s.row}
            onClick={() => take(r)}
            // a mouse that moves, not a list that opens under one
            onPointerMove={(e) => e.pointerType === "mouse" && r.key !== chosen && setChosen(r.key)}
          >
            <Cover title={r.key === "link" ? "VHS" : r.title} src={r.cover ?? ("film" in r.pick ? covers[r.pick.film] : null)} />
            <span className={s.words}>
              <span className={s.title}>{r.title}</span>
              <Facts year={r.year} facts={r.facts} />
            </span>
            <svg className={s.enter} viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M16 4.5v5a2 2 0 0 1-2 2H4.5M8 8l-3.5 3.5L8 15" />
            </svg>
          </div>
        ))}
      </div>
    );

  const atWork = !!busy || waiting;
  return (
    <div
      ref={box}
      className={s.box}
      onKeyDown={escape}
      onBlur={(e) => {
        // a phone's keyboard going down says nothing about where to; the Tab key does
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) close();
      }}
    >
      <form className={s.form} role="search" onSubmit={submit}>
        <svg className={s.glass} viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM16.2 16.2L20 20" />
        </svg>
        <input
          ref={input}
          type="text"
          role="combobox"
          aria-label="A film's name, or its Wikipedia or IMDb link"
          aria-describedby={describedBy}
          aria-autocomplete="list"
          aria-expanded={showing && rows.length > 0}
          aria-controls={`${id}-list`}
          aria-activedescendant={showing && active ? idOf(active) : undefined}
          placeholder="Search a film, or paste a Wiki or IMDb link"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="go"
          maxLength={500}
          value={text}
          onChange={(e) => {
            used.current = false;
            write(e.target.value);
            onType?.();
          }}
          onKeyDown={keys}
          onClick={() => setOpen(true)}
          onFocus={(e) => {
            const field = e.currentTarget;
            // after the press that brought them here has put its cursor down
            if (used.current) setTimeout(() => field.select(), 0);
            used.current = false;
          }}
        />
        {text && (
          // for fingers and the mouse: the keyboard has Escape, and goes straight on to the button
          <button type="button" className={s.clear} onClick={clear} tabIndex={-1} aria-label="Clear the box">
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
            </svg>
          </button>
        )}
        <button type="submit" className={s.go} disabled={!!busy} data-busy={atWork || undefined} aria-label={atWork ? (busy ?? "Looking for it") : undefined}>
          <span>
            Get <span className={s.long}>the tape</span>
            <span className={s.short}>it</span>
          </span>
          {atWork && <Reels />}
        </button>
      </form>

      {showing && (
        // the box keeps the cursor, and the phone its keyboard, whatever is pressed in here
        <div ref={panel} className={s.panel} data-late={!rows.length && asking ? "" : undefined} onMouseDown={(e) => e.preventDefault()}>
          <div id={`${id}-list`} className={s.list} role="listbox" aria-label="Films" aria-busy={!!asking} hidden={!rows.length}>
            {group("On the shelves", shelf)}
            {group(link ? "From a link" : "Not on the shelves yet", others, worth)}
          </div>
          {(note || asking === "wikipedia") && (
            <p className={s.note} data-asking={asking ? "" : undefined}>
              {note ?? "Asking Wikipedia"}
            </p>
          )}
        </div>
      )}
      <p className={s.heard} role="status">
        {showing && !asking ? (note ?? (link ? "Wrap this film" : spoken(shelf.length, others.length))) : ""}
      </p>
    </div>
  );
}

/** "1975 · Steven Spielberg". */
function Facts({ year, facts }: { year: number | null; facts: Row["facts"] }) {
  const words = facts.filter(Boolean).join(" · ");
  return (
    <span className={s.facts}>
      {year && <b>{year}</b>}
      {year && words && " · "}
      {words}
    </span>
  );
}

/** A film's small cover. The dark box with its name on it is always there, so a picture that comes late moves nothing, and one that never comes is not missed. */
function Cover({ src, title }: { src?: string | null; title: string }) {
  const [shown, setShown] = useState<{ src: string; ok: boolean } | null>(null);
  const state = shown?.src === src ? shown : null;
  // small enough for its longest word, and for all of it
  const longest = Math.max(...title.split(/[\s-]+/).map((w) => w.length));
  const size = Math.max(0.28, Math.min(0.6, 4.1 / longest, Math.sqrt(7 / title.length)));
  return (
    <span className={s.cover} style={{ fontSize: `${size.toFixed(2)}rem` }} aria-hidden="true">
      <span>{title}</span>
      {src && state?.ok !== false && (
        // next/image has nothing to add to a picture this size
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" decoding="async" referrerPolicy="no-referrer" data-here={state?.ok || undefined} onLoad={() => setShown({ src, ok: true })} onError={() => setShown({ src, ok: false })} />
      )}
    </span>
  );
}

/** A tape with its reels turning: the shop is on it. */
function Reels() {
  return (
    <svg className={s.reels} viewBox="0 0 46 26" width="40" height="23" fill="none" stroke="currentColor" strokeLinecap="round" aria-hidden="true">
      <rect x="1" y="1" width="44" height="24" rx="3" strokeWidth="1.8" />
      <path d="M17.5 8.5h11v9h-11z" fill="currentColor" stroke="none" opacity="0.28" />
      {[11, 35].map((x) => (
        <g key={x} strokeWidth="1.7">
          <circle cx={x} cy="13" r="6.2" />
          <path d={`M${x} 7.4v2.6M${x - 4.8} 15.8l2.2-1.3M${x + 4.8} 15.8l-2.2-1.3`} />
        </g>
      ))}
    </svg>
  );
}
