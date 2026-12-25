"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { flushSync } from "react-dom";
import { useCalc } from "@/components/calc/store";
import { useSavedPhrases } from "@/components/community/saved-store";
import { useEnabledCyphers } from "@/components/decode/shared";
import { Confirm, Skeleton } from "@/components/community/ui";
import { inputClass, miniBtn, primaryBtn, secondaryBtn } from "@/components/form-styles";
import { numberIn, whyNot } from "@/components/nav/saved-words";
import { SavedEmpty } from "@/components/nav/SavedEmpty";
import { UndoNote, type Undo } from "@/components/nav/UndoNote";
import { inAlmanac } from "@/lib/almanac/href";
import { openInCalculator } from "@/lib/calculator";
import { dex, useDex, type DexEntry } from "./dex-store";
import d from "./dex.module.css";

/** Where a saved phrase lands: the phrase, and the cypher that brings it there. */
type Hit = { phrase: string; cypher: string; colour: string };

/**
 * The numbers you have caught, in My numbers (it was called the Dex, and the
 * code still says so), the way a Pokédex is a book of creatures. You catch
 * a number and write what it means to you; the book fills in, from your saved
 * history, every phrase that lands on it in the cyphers you have on. The
 * numbers your history lands on most that you have not caught yet wait
 * under them. All of it is kept in this browser (dex-store.ts) and, for a
 * member, in their account (src/lib/account-lists/): nobody else sees it.
 * DexTabs draws the heading over it (with DexCount) and the copies to keep
 * under it (DexBackup.tsx).
 */
export function DexView() {
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  if (!mounted) return <Skeleton rows={4} />;
  return <Dex />;
}

/** How many numbers you have caught, for the Caught numbers heading (DexTabs); nothing until the browser's store is read, or with none. */
export function DexCount() {
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const entries = useDex();
  if (!mounted || entries.length === 0) return null;
  return <>{entries.length.toLocaleString("en-GB")} caught</>;
}

/** Each caught number's own light, from the house colours (no purple, orange or brown). */
const LIGHTS = ["#a2ff57", "#3ae1da", "#ffd166", "#ff7ac6", "#c9d4dc", "#6fb7ff"];
const lightOf = (n: number) => LIGHTS[n % LIGHTS.length];

/**
 * What was pressed here often goes with what it did (a caught number leaves
 * the rail, a page closes): the keyboard goes on from this, or it would start
 * again at the top of the page. Never into the field on a touch screen, where
 * that brings the keys up over it all.
 */
function goOn(to: HTMLElement | null | undefined) {
  if (document.activeElement !== document.body) return;
  if (to instanceof HTMLInputElement && window.matchMedia("(pointer: coarse)").matches) return;
  to?.focus({ preventScroll: true });
}
const buttonsOf = (list: HTMLElement | null) => [...(list?.querySelectorAll("button") ?? [])];

function Dex() {
  const entries = useDex();
  const { history: typedHistory } = useCalc();
  const saved = useSavedPhrases();
  // your calculator history and what you saved from others, each phrase once
  const history = useMemo(() => {
    const seen = new Set<string>();
    return [...typedHistory, ...saved.map((e) => e.phrase)].filter((p) => {
      const k = p.trim().toLowerCase();
      return k && !seen.has(k) && !!seen.add(k);
    });
  }, [typedHistory, saved]);
  const { cyphers, mode } = useEnabledCyphers();
  const [typed, setTyped] = useState("");
  const [open, setOpen] = useState<number | null>(null);
  const [gone, setGone] = useState<Undo | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const covers = useRef<HTMLUListElement>(null);
  const rail = useRef<HTMLUListElement>(null);

  // every value your saved history reaches, with the phrases that reach it
  const hits = useMemo(() => {
    const m = new Map<number, Hit[]>();
    for (const phrase of history) {
      for (const c of cyphers) {
        const v = c.value(phrase, mode);
        if (!Number.isFinite(v) || v <= 0) continue;
        const list = m.get(v) ?? [];
        list.push({ phrase, cypher: c.name, colour: c.colour });
        m.set(v, list);
      }
    }
    return m;
  }, [history, cyphers, mode]);

  const caught = useMemo(() => new Set(entries.map((e) => e.n)), [entries]);
  const waiting = useMemo(
    () =>
      [...hits.entries()]
        .filter(([n, list]) => !caught.has(n) && new Set(list.map((h) => h.phrase)).size >= 2)
        .sort((a, b) => new Set(b[1].map((h) => h.phrase)).size - new Set(a[1].map((h) => h.phrase)).size || a[0] - b[0])
        .slice(0, 12),
    [hits, caught],
  );

  // The box searches your numbers; a whole
  // number you have not caught yet can be caught from it too.
  const n = numberIn(typed);
  const canCatch = n !== null && !caught.has(n);
  const catchIt = (x: number, at?: number) => {
    flushSync(() => {
      dex.add(x);
      setOpen(x);
      setTyped("");
    });
    const left = at === undefined ? [] : buttonsOf(rail.current);
    goOn(left[Math.min(at ?? 0, left.length - 1)] ?? field.current);
  };

  const q = typed.trim().toLowerCase();
  const shown = q ? entries.filter((e) => String(e.n).includes(q) || e.title.toLowerCase().includes(q) || e.notes.toLowerCase().includes(q)) : entries;
  const current = open !== null ? (entries.find((e) => e.n === open) ?? null) : null;

  const close = (was: number) => {
    const at = shown.findIndex((e) => e.n === was);
    flushSync(() => setOpen(null));
    goOn(buttonsOf(covers.current)[at] ?? field.current);
  };
  const letGo = (entry: DexEntry) => {
    const at = shown.findIndex((e) => e.n === entry.n);
    flushSync(() => dex.remove(entry.n));
    const left = buttonsOf(covers.current);
    goOn(left[Math.min(at, left.length - 1)] ?? field.current);
    // with all that was written about it
    const undo = () => {
      flushSync(() => {
        dex.replace([...dex.all().filter((e) => e.n !== entry.n), entry]);
        setOpen(entry.n);
      });
      buttonsOf(covers.current)[at]?.focus({ preventScroll: true });
    };
    setGone({ id: Date.now(), text: `Let ${entry.n} go`, undo });
  };

  const none = entries.length === 0;
  const why = whyNot(typed, none);
  const box = (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (n === null) return;
        if (caught.has(n)) setOpen(n);
        else catchIt(n);
      }}
    >
      <input
        ref={field}
        type={none ? "text" : "search"}
        inputMode={none ? "numeric" : undefined}
        value={typed}
        onChange={(e) => setTyped(e.target.value.slice(0, 80))}
        placeholder={none ? "A number" : "Search, or type a new number"}
        aria-label={none ? "A number to catch" : "Search your numbers, or type a new number to catch it"}
        className={`${inputClass.replace("w-full ", "")} flex-1 ${none ? "min-w-[8em] max-w-[11em]" : "min-w-[12em] max-w-[24em]"}`}
      />
      {(none || canCatch) && (
        <button type="submit" className={primaryBtn} disabled={!canCatch}>
          {none ? "Catch it" : `+ Catch ${n}`}
        </button>
      )}
      {why && (
        // on a line of its own, and never what makes the form wider
        <p role="status" className="m-0 w-0 min-w-full text-small text-ink-2">
          {why}
        </p>
      )}
    </form>
  );

  return (
    <div className="flex flex-col gap-5">
      {none ? (
        <SavedEmpty icon="dex" title="Catch your first number" action={box}>
          Type one that keeps finding you: it gets a page of its own, for what it means to you and every phrase in your history that lands on it.
        </SavedEmpty>
      ) : (
        <>
          {box}
          {q && !canCatch && !why && shown.length === 0 && (
            <p role="status" className="m-0 text-small text-ink-3">
              None of your numbers match that.
            </p>
          )}
          <div className={d.layout}>
            <ul ref={covers} className={d.grid} aria-label="Your numbers">
              {shown.map((e) => (
                <li key={e.n}>
                  <DexCard entry={e} count={new Set((hits.get(e.n) ?? []).map((h) => h.phrase)).size} on={e.n === open} onOpen={() => setOpen(e.n === open ? null : e.n)} />
                </li>
              ))}
            </ul>
            {current && <DexPage entry={current} hits={hits.get(current.n) ?? []} onClose={() => close(current.n)} onLetGo={() => letGo(current)} />}
          </div>
        </>
      )}

      {waiting.length > 0 && (
        <section className="flex flex-col gap-2" aria-labelledby="dex-waiting">
          <h3 id="dex-waiting" className="microcap m-0">
            Waiting in your history
          </h3>
          <ul ref={rail} className={d.rail}>
            {waiting.map(([v, list], i) => (
              <li key={v}>
                <button type="button" onClick={() => catchIt(v, i)} title={`Catch ${v}: ${[...new Set(list.map((h) => h.phrase))].slice(0, 4).join(" · ")}`} aria-label={`Catch ${v}, ${new Set(list.map((h) => h.phrase)).size} phrases in your history`} className={`${d.lit} ${d.shine} ${d.seenTile}`}>
                  <b>{v}</b>
                  <span>{new Set(list.map((h) => h.phrase)).size} phrases</span>
                  <span aria-hidden="true" className={d.plus}>
                    +
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {gone && <UndoNote note={gone} onClose={() => setGone(null)} />}
    </div>
  );
}

function DexCard({ entry, count, on, onOpen }: { entry: DexEntry; count: number; on: boolean; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} aria-pressed={on} className={`${d.cover} ${on ? d.coverOn : ""}`} style={{ "--a": lightOf(entry.n) } as CSSProperties}>
      <span className={`${d.art} ${d.shine}`}>
        <span className={d.coverNo}>#{String(entry.n).padStart(3, "0")}</span>
        <b className={`${d.artGlyph} ${String(entry.n).length > 6 ? d.fitS : String(entry.n).length > 4 ? d.fitM : ""}`}>{entry.n}</b>
      </span>
      <span className="text-small font-semibold text-ink-1 truncate">{entry.title || <i className="font-normal text-ink-4">untitled</i>}</span>
      <span className="microcap text-ink-4">{count > 0 ? `${count} in your history` : "\u00a0"}</span>
    </button>
  );
}

/** "Caught 25 Dec 2026"; only "Caught" for one kept without its day. */
function caughtOn(added: string) {
  const day = new Date(added);
  return Number.isNaN(+day) ? "Caught" : `Caught ${day.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`;
}

function DexPage({ entry, hits, onClose, onLetGo }: { entry: DexEntry; hits: Hit[]; onClose: () => void; onLetGo: () => void }) {
  const byPhrase = useMemo(() => {
    const m = new Map<string, Hit[]>();
    for (const h of hits) m.set(h.phrase, [...(m.get(h.phrase) ?? []), h]);
    return [...m.entries()];
  }, [hits]);

  // on a phone the page opens under all the covers, out of sight: brought up when it is not. Once for each number:
  // this runs again whenever My numbers is come back to, which starts at the top, with the tabs in sight
  const page = useRef<HTMLElement>(null);
  const broughtUp = useRef<number | null>(null);
  useEffect(() => {
    if (broughtUp.current === entry.n) return;
    broughtUp.current = entry.n;
    page.current?.scrollIntoView({ block: "nearest" });
  }, [entry.n]);

  return (
    <article ref={page} className={d.page} aria-label={`Your page for ${entry.n}`}>
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="microcap m-0">{caughtOn(entry.added)}</p>
          <p className={d.pageN}>{entry.n}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close this page" className={miniBtn}>
          ×
        </button>
      </header>
      <label className="flex flex-col gap-1">
        <span className="microcap">What it is to you</span>
        <input value={entry.title} onChange={(e) => dex.edit(entry.n, { title: e.target.value })} maxLength={80} placeholder="A name for it" className={inputClass} />
      </label>
      <label className="flex flex-col gap-1">
        <span className="microcap">What matters about it</span>
        <textarea value={entry.notes} onChange={(e) => dex.edit(entry.n, { notes: e.target.value })} maxLength={4000} rows={5} placeholder="Where it turns up, what it means, what it opened up" className={`${inputClass} resize-y min-h-[7em]`} />
      </label>

      <section className="flex flex-col gap-2">
        <h3 className="microcap m-0">From your saved history · {byPhrase.length}</h3>
        {byPhrase.length === 0 ? (
          <p className="m-0 text-tiny text-ink-3">Nothing in your saved history lands on {entry.n} in the cyphers you have on.</p>
        ) : (
          <ul className={d.hits}>
            {byPhrase.slice(0, 60).map(([phrase, list]) => (
              <li key={phrase}>
                <button type="button" onClick={() => openInCalculator(phrase)} title="Put this phrase in the calculator" className={d.hitPhrase}>
                  {phrase}
                </button>
                <span className="flex flex-wrap gap-x-2 justify-end">
                  {list.map((h) => (
                    <span key={h.cypher} className="text-micro font-mono" style={{ color: h.colour }}>
                      {h.cypher}
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <footer className="flex flex-wrap items-center gap-2 pt-1">
        {inAlmanac(entry.n) && (
          <Link href={`/almanac/${entry.n}` as never} className={secondaryBtn}>
            {entry.n} in the Index ›
          </Link>
        )}
        <span className="ml-auto">
          <Confirm label="Let it go" confirm={`Remove ${entry.n}?`} danger onConfirm={onLetGo} />
        </span>
      </footer>
    </article>
  );
}
