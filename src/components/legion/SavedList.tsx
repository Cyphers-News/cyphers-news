"use client";

import { ARCHIVE_FULL, usePhraseArchive } from "./usePhraseArchive";
import { MemberHead } from "@/components/nav/MemberHead";
import design from "@/components/nav/member.module.css";
import Link from "next/link";
import { useCallback, useEffect } from "react";
import { Notice } from "@/components/community/ui";
import { PhraseChart } from "@/components/community/PhraseChart";
import { usePaged } from "@/components/community/use-paged";
import { phrases as api } from "@/lib/community/api";
import type { PhraseRow } from "@/lib/community/types";
import { Publish } from "./shared";
import { miniBtn } from "@/components/form-styles";
import { useMemo, useRef, useState, type CSSProperties } from "react";
import { useSearchParams } from "next/navigation";
import { cyphersNamed, CYPHER_BY_NAME, type Cypher, type NumberMode } from "@/lib/cyphers/engine";
import { openInCalculator } from "@/lib/calculator";
import { calc, useCalc } from "@/components/calc/store";
import { SaveIcon } from "@/components/community/SavePhrase";
import { NumberEmblems } from "@/components/almanac/NumberEmblems";
import { savedPhrases, useSavedPhrases } from "@/components/community/saved-store";
import { savedSync } from "@/lib/account-lists/lists";
import { ListSyncNote } from "@/components/ListSyncNote";
import s from "@/components/community/chart.module.css";

const PAGE = 50;
type View = "bookmarks" | "history" | "published";

export function SavedList({ userId }: { userId: string }) {
  const fillDraft = useRef<((phrase: string) => void) | null>(null);
  const c = useCalc();
  const others = useSavedPhrases();
  const asked = useSearchParams().get("view");
  const view: View = asked === "bookmarks" || asked === "published" ? asked : "history";
  const pick = (v: View) => {
    window.history.replaceState(null, "", v === "history" ? "/saved" : "/saved?view=" + v);
  };
  const { archive, busy, error, run } = usePhraseArchive(userId, view === "history");
  const enabled = useMemo(() => cyphersNamed(c.enabled), [c.enabled]);
  const cy = CYPHER_BY_NAME.get(c.breakCypher ?? "") ?? enabled[0] ?? CYPHER_BY_NAME.get("Ordinal") ?? null;
  const own = useMemo(() => (c.newestFirst ? c.history : [...c.history].reverse()).filter((h) => h.trim()), [c.history, c.newestFirst]);
  const count = (n: number) => n.toLocaleString("en-GB");

  return (
    <section className={`${s.log} ${design.workspace}`} aria-label="Saved phrases">
      <MemberHead page="saved">
        <Link className={design.jump} href="/log">← Back to Log</Link>
      </MemberHead>
      <div role="group" aria-label="Which saved phrases" className={s.savedSwitch}>
        <button type="button" aria-pressed={view === "history"} onClick={() => pick("history")}>
          History <span className={s.savedCount}>{count(archive?.count ?? own.length)}</span>
        </button>
        <button type="button" aria-pressed={view === "published"} onClick={() => pick("published")}>
          Published
        </button>
        <button type="button" aria-pressed={view === "bookmarks"} onClick={() => pick("bookmarks")}>
          Bookmarks <span className={s.savedCount}>{count(others.length)}</span>
        </button>
      </div>

      <Publish userId={userId} fillDraft={fillDraft} preferCalculator />
      {view === "published" ? <Published userId={userId} /> : view === "bookmarks" ? (
        <>
          <div className={s.meta}>
            <span className={s.savedHint}><b>Private bookmarks</b>Only you can see the phrases you save from the Log and the phrase database.</span>
            <ListSyncNote sync={savedSync} thing="what you save" />
          </div>
          {others.length === 0 ? (
            <p className="m-0 text-small text-ink-3 inline-flex flex-wrap items-center gap-1">
              No bookmarks yet. Press <SaveIcon /> Save on anyone&rsquo;s phrase and it lands here.
            </p>
          ) : (
            <Rows key="bookmarks" cy={cy} mode={c.mode} items={others.map((e) => ({ phrase: e.phrase, by: e.by }))} onTakeOut={(p) => savedPhrases.remove(p)} takeOutWhat="your saved phrases" />
          )}
        </>
      ) : (
        <>
          <div className={s.meta}>
            <span className={s.savedHint}>
              <b>{archive ? "All-time history" : "Your private calculator history"}</b>
              {archive ? "Synced phrases stay here across devices when you clear the calculator. Take out removes a phrase from this archive only." : "Your synced table stays between sessions. Turn on all-time history to keep a private copy of current and future synced phrases even after clearing the table."}
            </span>
            <button type="button" disabled={busy} className={archive ? miniBtn : design.jump} onClick={() => {
              if (!archive) void run("enable");
              else if (window.confirm("Turn off all-time history and permanently erase the private archive? Your current calculator table will stay.")) void run("erase");
            }}>{archive ? "Turn off & erase archive" : "Keep all-time history"}</button>
          </div>
          {error ? <p role="alert">Couldn’t update history. <button className={miniBtn} onClick={() => void run("load")}>Retry</button></p>
          : busy && !archive ? <p role="status">Loading history…</p>
          : archive ? <>
            {archive.count >= ARCHIVE_FULL && <p role="status">Your archive is full at {count(ARCHIVE_FULL)} phrases, so new ones are not being added. Take some out to make room.</p>}
            {archive.count === 0 ? <p>New synced phrases will appear here.</p> :
              <Rows key="archive" onSubmitTerm={(p) => fillDraft.current?.(p)} cy={cy} mode={c.mode} items={archive.entries.map(({phrase}) => ({phrase,by:""}))}
                onTakeOut={(p) => { const entry = archive.entries.find(e => e.phrase === p); if (entry && !busy) void run("forget",entry.id); }} takeOutWhat="your all-time archive" />}
            {archive.count > archive.entries.length && <button type="button" className={design.jump} disabled={busy} onClick={() => void run("more",undefined,archive)}>
              Load older phrases · Searching {count(archive.entries.length)} of {count(archive.count)}
            </button>}
          </> : own.length === 0 ? (
            <p className="m-0 text-small text-ink-3">No synced phrases yet. Add a phrase to the calculator table to keep it here.</p>
          ) : (
            <Rows key="history" onSubmitTerm={(p) => fillDraft.current?.(p)} cy={cy} mode={c.mode} items={own.map((h) => ({ phrase: h, by: "" }))} onTakeOut={(p) => calc.removePhrase(p)} takeOutWhat="your calculator history" />
          )}
        </>
      )}
    </section>
  );
}

function Rows({ items, cy, mode, onTakeOut, takeOutWhat, onSubmitTerm }: { onSubmitTerm?: (phrase: string) => void; items: { phrase: string; by: string }[]; cy: Cypher | null; mode: NumberMode; onTakeOut: (phrase: string) => void; takeOutWhat: string }) {
  const [shown, setShown] = useState(PAGE);
  const [query,setQuery]=useState("");
  const q=query.trim().toLowerCase();
  const results=q?items.filter(({phrase,by})=>phrase.toLowerCase().includes(q)||by.toLowerCase().includes(q)||String(cy?.value(phrase,mode))===q):items;
  // the tile sets its own default colour, so the cypher's goes on it as well as on the row
  const tint = cy ? ({ "--c": cy.colour } as CSSProperties) : undefined;
  return (
    <>
      <input type="search" className={design.find} placeholder="Search by phrase, member or number" aria-label="Search saved phrases" value={query} onChange={e=>{setQuery(e.target.value);setShown(PAGE)}} />
      {!results.length && <p role="status">No matching phrases.</p>}
      <ol className={s.chart}>
        {results.slice(0, shown).map(({ phrase, by }, i) => {
          const v = cy ? cy.value(phrase, mode) : null;
          const digits = String(v ?? "").length;
          return (
            <li key={phrase} className={s.row} style={tint}>
              <span className={s.rank}>{i + 1}</span>
              <span className={`${s.tile} ${digits >= 5 ? s.tileXs : digits === 4 ? s.tileSm : ""}`} style={tint} title={cy?.name}>
                {v ?? "–"}
              </span>
              <span className={s.body}>
                <button type="button" onClick={() => openInCalculator(phrase)} title="Put this phrase in the calculator" className={s.phrase}>
                  {phrase}
                </button>
                <span className={s.sub}>
                  {cy && <span style={{ color: cy.colour }}>{cy.name}</span>}
                  {cy && by && <span className={s.dot}>·</span>}
                  {by && <span>{by === "Phrase database" ? "from the phrase database" : `from ${by}`}</span>}
                </span>
              </span>
              <NumberEmblems value={v} phrase={phrase} className={s.rowMarks} />
              <span className={s.side}>
                {onSubmitTerm && (
                  <button type="button" className={miniBtn} aria-label={`Use “${phrase}” in Publish a phrase`} onClick={() => onSubmitTerm(phrase)}>
                    Use phrase
                  </button>
                )}
                <button type="button" onClick={() => onTakeOut(phrase)} className={s.unsave} aria-label={`Take “${phrase}” out of ${takeOutWhat}`}>
                  Take out
                </button>
              </span>
            </li>
          );
        })}
      </ol>
      {results.length > shown && (
        <button type="button" onClick={() => setShown((n) => n + PAGE)} className={`${s.tab} ${s.tabSm} self-center`}>
          Show more
        </button>
      )}
    </>
  );
}

type MineOrder = "recent" | "top" | "az" | "value";
const MINE_ORDERS: [MineOrder, string][] = [
  ["recent", "Newest"],
  ["top", "Most reactions"],
  ["az", "A–Z"],
  ["value", "Value"],
];

const idOf = (row: PhraseRow) => row.submission_id;

/** Published: every phrase the member has published, in the order picked; each can be withdrawn from its row. */
function Published({ userId }: { userId: string }) {
  const [order, setOrder] = useState<MineOrder>("recent");
  const fetcher = useCallback((cursor: unknown) => api.byContributor(userId, order, cursor, cursor ? 100 : 40), [userId, order]);
  const list = usePaged<PhraseRow>(fetcher, idOf);
  const reload = list.reload;
  useEffect(() => {
    window.addEventListener("cyphers:published", reload);
    return () => window.removeEventListener("cyphers:published", reload);
  }, [reload]);
  const total = list.total !== null ? ` · ${list.total.toLocaleString("en-GB")}` : "";

  return (
    <section className="flex flex-col gap-3">
      <div className={s.meta}>
        <span>Public posts in the Log{total}</span>
        <span role="tablist" aria-label="Order" className="inline-flex flex-wrap gap-1">
          {MINE_ORDERS.map(([o, label]) => (
            <button key={o} type="button" role="tab" aria-selected={order === o} onClick={() => setOrder(o)} className={`${s.tab} ${s.tabSm} ${order === o ? s.tabOn : ""}`}>
              {label}
            </button>
          ))}
        </span>
      </div>
      {list.error && !list.stuck && <Notice tone="bad">{list.error}</Notice>}
      <PhraseChart rows={list.rows} userId={userId} patch={list.patch} hasMore={list.hasMore} busy={list.busy} more={list.more} stuck={list.stuck} failed={list.error !== null} empty="You have not published a phrase yet. Publish one above: it lands first in Just in." />
    </section>
  );
}
