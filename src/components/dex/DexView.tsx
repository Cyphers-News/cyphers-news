"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore, type CSSProperties } from "react";
import { useCalc } from "@/components/calc/store";
import { useSavedPhrases } from "@/components/community/saved-store";
import { useEnabledCyphers } from "@/components/decode/shared";
import { Confirm, PageHead, Skeleton } from "@/components/community/ui";
import { inputClass, miniBtn, primaryBtn, secondaryBtn } from "@/components/form-styles";
import { inAlmanac } from "@/lib/almanac/href";
import { openInCalculator } from "@/lib/calculator";
import { dex, useDex, type DexEntry } from "./dex-store";
import d from "./dex.module.css";
import { ListSyncNote } from "@/components/ListSyncNote";
import { dexSync } from "@/lib/account-lists/lists";

/** Where a saved phrase lands: the phrase, and the cypher that brings it there. */
type Hit = { phrase: string; cypher: string; colour: string };

/**
 * Dex: your number book, the way a Pokédex is a book of creatures. You catch
 * a number and write what it means to you; the Dex fills in, from your saved
 * history, every phrase that lands on it in the cyphers you have on. The
 * numbers your history lands on most that you have not caught yet wait at
 * the top. All of it is kept in this browser (dex-store.ts) and, for a
 * member, in their account (src/lib/account-lists/): nobody else sees it.
 */
export function DexView({ bare }: { bare?: boolean } = {}) {
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  if (!mounted) return <Skeleton rows={4} />;
  return <Dex bare={bare} />;
}

/** How many numbers you have caught, for the Caught numbers heading (DexTabs); nothing until the browser's store is read. */
export function DexCount() {
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const entries = useDex();
  if (!mounted) return null;
  return <>{entries.length} caught · only you see them</>;
}

/** Each caught number's own light, from the house colours (no purple, orange or brown). */
const LIGHTS = ["#a2ff57", "#3ae1da", "#ffd166", "#ff7ac6", "#c9d4dc", "#6fb7ff"];
const lightOf = (n: number) => LIGHTS[n % LIGHTS.length];

/** `bare`: under DexTabs, which draws the heading (with DexCount) and the backup line (DexBackup.tsx). */
function Dex({ bare }: { bare?: boolean }) {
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
  const n = Number(typed.trim());
  const valid = /^\d{1,7}$/.test(typed.trim()) && n <= 9_999_999;
  const canCatch = valid && !caught.has(n);
  const catchIt = (x: number) => {
    dex.add(x);
    setOpen(x);
    setTyped("");
  };

  const q = typed.trim().toLowerCase();
  const shown = q ? entries.filter((e) => String(e.n).includes(q) || e.title.toLowerCase().includes(q) || e.notes.toLowerCase().includes(q)) : entries;
  const current = open !== null ? (entries.find((e) => e.n === open) ?? null) : null;

  const download = () => {
    const blob = new Blob([dex.exportJson()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "my-dex.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="flex flex-col gap-5 max-w-[1100px]">
      {bare ? null : (
        <PageHead kicker="Your numbers" title="Dex">
          <span className="text-tiny text-ink-3">
            <b className="font-mono text-ink-1">{entries.length}</b> caught · only you can see your Index
          </span>
          <ListSyncNote sync={dexSync} thing="your caught numbers" className="text-tiny text-ink-4" />
        </PageHead>
      )}

      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (canCatch) catchIt(n);
          else if (valid) setOpen(n);
        }}
      >
        <input
          type="search"
          value={typed}
          onChange={(e) => setTyped(e.target.value.slice(0, 80))}
          placeholder="Search"
          aria-label="Search your numbers, or type a new number to catch it"
          className={`${inputClass.replace("w-full ", "")} flex-1 min-w-[12em] max-w-[24em]`}
        />
        {canCatch && (
          <button type="submit" className={primaryBtn}>
            + Catch {n}
          </button>
        )}
      </form>
      {q && !canCatch && shown.length === 0 && <p className="m-0 text-small text-ink-3">None of your numbers match that.</p>}


      {entries.length === 0 ? (
        <p className="m-0 text-small text-ink-3">Nothing caught yet. Type a number that keeps finding you in the box to catch it.</p>
      ) : (
        <div className={d.layout}>
          <ul className={d.grid} aria-label="Your numbers">
            {shown.map((e) => (
              <li key={e.n}>
                <DexCard entry={e} count={new Set((hits.get(e.n) ?? []).map((h) => h.phrase)).size} on={e.n === open} onOpen={() => setOpen(e.n === open ? null : e.n)} />
              </li>
            ))}
          </ul>
          {current && <DexPage entry={current} hits={hits.get(current.n) ?? []} onClose={() => setOpen(null)} />}
        </div>
      )}

      {waiting.length > 0 && (
        <section className="flex flex-col gap-2" aria-labelledby="dex-waiting">
          <h3 id="dex-waiting" className="microcap m-0">
            Waiting in your history
          </h3>
          <ul className={d.rail}>
            {waiting.map(([v, list]) => (
              <li key={v}>
                <button type="button" onClick={() => catchIt(v)} title={`Catch ${v}: ${[...new Set(list.map((h) => h.phrase))].slice(0, 4).join(" · ")}`} aria-label={`Catch ${v}, ${new Set(list.map((h) => h.phrase)).size} phrases in your history`} className={`${d.lit} ${d.shine} ${d.seenTile}`}>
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

      {!bare && entries.length > 0 && (
        <p className="m-0 flex flex-wrap items-center gap-3 text-tiny text-ink-3">
          <button type="button" onClick={download} className={miniBtn}>
            Download my caught numbers
          </button>
          A file of your own, to keep anywhere you like.
        </p>
      )}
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

function DexPage({ entry, hits, onClose }: { entry: DexEntry; hits: Hit[]; onClose: () => void }) {
  const byPhrase = useMemo(() => {
    const m = new Map<string, Hit[]>();
    for (const h of hits) m.set(h.phrase, [...(m.get(h.phrase) ?? []), h]);
    return [...m.entries()];
  }, [hits]);

  return (
    <article className={d.page} aria-label={`Your page for ${entry.n}`}>
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="microcap m-0">Index · #{String(entry.n).padStart(3, "0")}</p>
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
          <Confirm label="Let it go" confirm={`Remove ${entry.n}?`} danger onConfirm={() => dex.remove(entry.n)} />
        </span>
      </footer>
    </article>
  );
}
