"use client";

import Link from "next/link";
import { useCallback, useEffect, useEffectEvent, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { calc, getCalc, useCalc } from "@/components/calc/store";
import { NumberEmblems } from "@/components/almanac/NumberEmblems";
import s from "@/components/community/chart.module.css";
import { PhraseChart } from "@/components/community/PhraseChart";
import { keyOf, savedPhrases, useSavedPhrases } from "@/components/community/saved-store";
import { Confirm, Notice, Skeleton } from "@/components/community/ui";
import { usePaged } from "@/components/community/use-paged";
import { miniBtn, primaryBtn, secondaryBtn } from "@/components/form-styles";
import { ListSyncNote } from "@/components/ListSyncNote";
import design from "@/components/nav/member.module.css";
import { tellArchive, useArchiveCount } from "@/components/nav/saved-counts";
import { savedTabOf, type SavedTabId } from "@/components/nav/saved-tabs";
import { count, DID_NOT, lookedSoFar } from "@/components/nav/saved-words";
import { SavedEmpty } from "@/components/nav/SavedEmpty";
import { SavedGuest } from "@/components/nav/SavedGuest";
import { UndoNote, type Undo } from "@/components/nav/UndoNote";
import { useOwnParams } from "@/components/own-params";
import { useSession } from "@/components/session-store";
import { savedSync } from "@/lib/account-lists/lists";
import { useListSync } from "@/lib/account-lists/sync";
import { calcUnderneath, openInCalculator } from "@/lib/calculator";
import { phrases as api } from "@/lib/community/api";
import type { PhraseRow } from "@/lib/community/types";
import { cyphersNamed, CYPHER_BY_NAME, type Cypher, type NumberMode } from "@/lib/cyphers/engine";
import { Publish } from "./shared";
import { ARCHIVE_FULL, usePhraseArchive } from "./usePhraseArchive";

const PAGE = 50;
/** Fewer than this many phrases are found by looking. */
const SEARCH_FROM = 6;

/**
 * Saved's three tabs of phrases (nav/saved-tabs.ts): your calculator history,
 * what you have published and what you bookmarked from others, with the box to
 * publish one over all three. Drawn as soon as this browser knows who is
 * signed in, so the tabs change without a wait; the page's own check, on the
 * server, sends anyone else to the log-in page (app/(site)/saved/page.tsx),
 * and the account's rows only ever answer their owner.
 */
export function SavedList() {
  const { status, userId } = useSession();
  const view = savedTabOf("/saved", useOwnParams().get("view"));
  if (userId) return <Phrases key={userId} userId={userId} view={view} />;
  if (status === "loading") return <Skeleton rows={5} />;
  return <SavedGuest tab={view} member={false} />;
}

function Phrases({ userId, view }: { userId: string; view: SavedTabId }) {
  // held here and not in History, which goes with its tab: coming back to it shows at once what it had
  const archive = usePhraseArchive(userId, view === "history");
  const fillDraft = useRef<((phrase: string) => void) | null>(null);
  const place = useRef<HTMLDivElement>(null);
  const publish = useRef<HTMLDivElement>(null);
  const form = useId();
  const c = useCalc();
  const enabled = useMemo(() => cyphersNamed(c.enabled), [c.enabled]);
  const cy = CYPHER_BY_NAME.get(c.breakCypher ?? "") ?? enabled[0] ?? CYPHER_BY_NAME.get("Ordinal") ?? null;

  // A phone folds the box to its heading, or the list you pressed for would start under the edge of the screen
  // (chart.module.css, savedWrite; anywhere wider it is always open). It is open on the tab it was opened on, so
  // another tab shows its list, and from the start when the calculator sent its phrase here (CalcTopBar.tsx).
  const drafted = useOwnParams().get("draft") !== null;
  const [writing, setWriting] = useState<SavedTabId | null>(drafted ? view : null);
  const open = writing === view;
  /** Opens the box first: a field that is not drawn cannot be filled in sight, nor take the keyboard. */
  const write = (then: () => void) => {
    flushSync(() => setWriting(view));
    then();
  };

  const [taken, setTaken] = useState<Undo | null>(null);
  /** Says what has gone, and puts it back where it was with the keyboard on it again. */
  const tookOut = (phrase: string, back: () => void) => {
    const undo = () => {
      flushSync(back);
      [...(place.current?.querySelectorAll<HTMLElement>("[data-out]") ?? [])].find((b) => b.dataset.out === phrase)?.focus();
    };
    setTaken({ id: Date.now(), text: `Took out “${phrase.length > 28 ? `${phrase.slice(0, 27)}…` : phrase}”`, undo });
  };

  return (
    <div ref={place} className={`${s.log} flex flex-col gap-5`}>
      <div ref={publish} className={s.savedPublish} data-over={view} data-open={open || undefined}>
        <h2 className={s.savedWrite}>
          <button type="button" aria-expanded={open} aria-controls={form} onClick={() => setWriting(open ? null : view)}>
            Publish a phrase
          </button>
        </h2>
        <div id={form} className={s.savedForm}>
          <Publish userId={userId} fillDraft={fillDraft} preferCalculator />
        </div>
      </div>
      {view === "published" ? (
        <Published userId={userId} write={() => write(() => publish.current?.querySelector("input")?.focus())} />
      ) : view === "bookmarks" ? (
        <Bookmarks cy={cy} mode={c.mode} tookOut={tookOut} />
      ) : (
        <History userId={userId} cy={cy} mode={c.mode} kept={archive} use={(phrase) => write(() => fillDraft.current?.(phrase))} tookOut={tookOut} />
      )}
      {taken && <UndoNote note={taken} onClose={() => setTaken(null)} />}
    </div>
  );
}

type TookOut = (phrase: string, back: () => void) => void;

/** Who can see a list and how it is kept, with what can be done to all of it beside it. No title: the lit tab has the list's name. */
function About({ line, children }: { line: string; children?: ReactNode }) {
  return (
    <div className={s.savedAbout}>
      <p className={s.savedHint}>{line}</p>
      {children}
    </div>
  );
}

function Bookmarks({ cy, mode, tookOut }: { cy: Cypher | null; mode: NumberMode; tookOut: TookOut }) {
  const others = useSavedPhrases();
  const sync = useListSync(savedSync).status;
  if (others.length === 0)
    return (
      <SavedEmpty
        icon="bookmark"
        title="Nothing saved yet"
        action={
          <Link href="/log" className={`${primaryBtn} text-on-primary! hover:text-on-primary!`}>
            Open the Log
          </Link>
        }
      >
        Press Save on anyone&rsquo;s phrase in the Log and it lands here. Only you see it.
      </SavedEmpty>
    );
  return (
    <>
      <About line="From the Log and the phrase database. Only you see them, on every device.">
        {/* said only when that is not so: the account is full, or did not answer */}
        {(sync === "error" || sync === "missing") && <ListSyncNote sync={savedSync} thing="what you save" className="text-tiny text-ink-2" />}
      </About>
      <Rows
        cy={cy}
        mode={mode}
        items={others.map((e) => ({ phrase: e.phrase, by: e.by }))}
        onTakeOut={(p) => {
          const entry = savedPhrases.all().find((e) => e.key === keyOf(p));
          savedPhrases.remove(p);
          // with its own day, so it is where it was
          if (entry) tookOut(p, () => savedPhrases.replace([...savedPhrases.all(), entry]));
        }}
        takeOutWhat="your bookmarks"
      />
    </>
  );
}

/** The last thing that was asked of the all-time history: the words when it did not go through, and what Try again does. */
type Tried = { what: keyof typeof DID_NOT; id?: number };

/**
 * The calculator's history: its table as it is now, or, for a member who
 * turned that on, every phrase ever entered (usePhraseArchive.ts). Which of
 * the two is only known once the account has answered, so nothing is drawn as
 * the one and then as the other.
 */
function History({ userId, cy, mode, kept, use, tookOut }: { userId: string; cy: Cypher | null; mode: NumberMode; kept: ReturnType<typeof usePhraseArchive>; use: (phrase: string) => void; tookOut: TookOut }) {
  const c = useCalc();
  const own = useMemo(() => (c.newestFirst ? c.history : [...c.history].reverse()).filter((h) => h.trim()), [c.history, c.newestFirst]);
  const { archive, busy, error, run } = kept;
  const known = useArchiveCount(userId);
  // what was last pressed, for the words when it did not go through; it also loads by itself, which nobody pressed
  const [tried, setTried] = useState<Tried>({ what: "load" });
  if (tried.what !== "load" && !busy && !error) setTried({ what: "load" });
  const act = (next: Tried) => {
    setTried(next);
    void run(next.what, next.id, next.what === "more" ? (archive ?? undefined) : undefined);
  };

  // the bar over the page has the same number (nav/saved-counts.ts); said once an answer is in, for "none yet" is not an answer
  const asked = useRef(false);
  useEffect(() => {
    if (busy) asked.current = true;
    else if (asked.current && !error) tellArchive(userId, archive?.count ?? null);
  }, [userId, archive, busy, error]);

  if (!archive && known !== null && !error) return <Skeleton rows={4} />;

  const sorry = error && <Sorry again={() => act(tried)}>{DID_NOT[tried.what]}</Sorry>;
  const erase = () => {
    if (window.confirm("Turn off all-time history and permanently erase the private archive? Your current calculator table will stay.")) act({ what: "erase" });
  };

  if (archive)
    return (
      <>
        {sorry}
        <About line="All-time history is on: phrases stay when you clear the calculator. Only you see them.">
          <button type="button" disabled={busy} className={miniBtn} onClick={erase}>
            Turn off and erase
          </button>
        </About>
        {archive.count >= ARCHIVE_FULL && <Notice>Your history is full at {count(ARCHIVE_FULL)} phrases, so new ones are not being added. Take some out to make room.</Notice>}
        {archive.count === 0 ? (
          <SavedEmpty icon="history" title="Nothing saved yet" action={<OpenCalculator />}>
            Type a phrase in the calculator and press Enter: it is kept here for good.
          </SavedEmpty>
        ) : (
          <Rows
            key="archive"
            onUse={use}
            cy={cy}
            mode={mode}
            items={archive.entries.map(({ phrase }) => ({ phrase, by: "" }))}
            onTakeOut={(p) => {
              const entry = archive.entries.find((e) => e.phrase === p);
              if (entry && !busy) act({ what: "forget", id: entry.id });
            }}
            takeOutWhat="your all-time archive"
            forGood
            older={archive.count > archive.entries.length ? { of: archive.count, busy, failed: error, load: () => act({ what: "more" }) } : undefined}
          />
        )}
      </>
    );

  if (own.length === 0)
    return (
      <>
        {sorry}
        <SavedEmpty icon="history" title="Nothing saved yet" action={<OpenCalculator />}>
          Type a phrase in the calculator and press Enter: it is kept here. Only you see it.
        </SavedEmpty>
      </>
    );
  return (
    <>
      {sorry}
      <About line="Only you see these. Keep all-time history, and they stay when you clear the calculator.">
        {!error && (
          <button type="button" disabled={busy} className={secondaryBtn} onClick={() => act({ what: "enable" })}>
            {busy ? "One moment…" : "Keep all-time history"}
          </button>
        )}
      </About>
      <Rows
        key="history"
        onUse={use}
        cy={cy}
        mode={mode}
        items={own.map((h) => ({ phrase: h, by: "" }))}
        onTakeOut={(p) => {
          const at = getCalc().history.indexOf(p);
          calc.removePhrase(p);
          // open over the calculator, its table goes along: it saves all it has with the next phrase entered there
          const putBack = calcUnderneath()?.forget?.(p);
          tookOut(p, () => {
            const now = getCalc().history;
            if (!now.includes(p)) calc.replaceHistory([...now.slice(0, at), p, ...now.slice(at)]);
            putBack?.();
          });
        }}
        takeOutWhat="your calculator history"
      />
    </>
  );
}

/** What did not go through, and the press that tries the same again. */
function Sorry({ again, children }: { again: () => void; children: ReactNode }) {
  return (
    <Notice tone="bad">
      <span className={s.savedSorry}>
        {children}
        <button type="button" className={miniBtn} onClick={again}>
          Try again
        </button>
      </span>
    </Notice>
  );
}

/** The calculator is a page of its own, or lies under this one (lib/calculator.ts knows which). */
function OpenCalculator() {
  return (
    <button type="button" className={primaryBtn} onClick={() => openInCalculator()}>
      Open the calculator
    </button>
  );
}

type RowsProps = {
  items: { phrase: string; by: string }[];
  cy: Cypher | null;
  mode: NumberMode;
  onUse?: (phrase: string) => void;
  onTakeOut: (phrase: string) => void;
  takeOutWhat: string;
  /** What is taken out cannot be put back: it asks for a second press. */
  forGood?: boolean;
  /** There are more in the account than are here yet. */
  older?: { of: number; busy: boolean; failed: boolean; load: () => void };
};

function Rows({ items, cy, mode, onTakeOut, takeOutWhat, onUse, forGood, older }: RowsProps) {
  const [shown, setShown] = useState(PAGE);
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const results = q ? items.filter(({ phrase, by }) => phrase.toLowerCase().includes(q) || by.toLowerCase().includes(q) || String(cy?.value(phrase, mode)) === q) : items;
  // the tile sets its own default colour, so the cypher's goes on it as well as on the row
  const tint = cy ? ({ "--c": cy.colour } as CSSProperties) : undefined;

  // Only what is here can be searched. One press goes through the older ones too, page after page, until there is
  // something to show or they are all here; new words in the field ask for a new press.
  const [looking, setLooking] = useState("");
  const further = looking !== "" && looking === q && results.length === 0 && !!older && !older.failed;
  const from = useRef(-1);
  const next = useEffectEvent(() => {
    // a page that brought nothing is the end, whatever the account counts
    if (from.current === items.length) return setLooking("");
    from.current = items.length;
    older?.load();
  });
  useEffect(() => {
    if (further && !older?.busy) next();
  }, [further, older?.busy, items.length]);

  // a row goes with the button that was pressed on it: the keyboard goes to the next one, or it would start again at the top of the page
  const list = useRef<HTMLOListElement>(null);
  const gone = useRef<{ phrase: string; at: number } | null>(null);
  useEffect(() => {
    const was = gone.current;
    if (!was || items.some((e) => e.phrase === was.phrase)) return;
    gone.current = null;
    if (document.activeElement !== document.body) return;
    const left = list.current?.querySelectorAll<HTMLElement>(`.${s.side} > button:last-child`) ?? [];
    left[Math.min(was.at, left.length - 1)]?.focus({ preventScroll: true });
  }, [items]);
  const takeOut = (phrase: string, at: number) => {
    gone.current = { phrase, at };
    onTakeOut(phrase);
  };

  return (
    <div className={`${s.savedRows} flex flex-col gap-3`}>
      {(items.length >= SEARCH_FROM || q) && (
        <input
          type="search"
          className={design.find}
          placeholder={items.some((e) => e.by) ? "Search by phrase, member or number" : "Search by phrase or number"}
          aria-label="Search saved phrases"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setShown(PAGE);
          }}
        />
      )}
      {q && older ? (
        <div className={s.savedPart}>
          <p role="status">{lookedSoFar({ found: results.length, here: items.length, of: older.of, looking: further })}</p>
          {!further && (
            <button
              type="button"
              className={design.jump}
              disabled={older.busy}
              onClick={() => {
                if (results.length) return older.load();
                from.current = -1;
                setLooking(q);
              }}
            >
              Look further back
            </button>
          )}
        </div>
      ) : (
        !results.length && (
          <p role="status" className="m-0 text-small text-ink-3">
            No phrase of yours matches that.
          </p>
        )
      )}
      {results.length > 0 && (
        <ol ref={list} className={s.chart} aria-label="Your phrases">
          {results.slice(0, shown).map(({ phrase, by }, i) => {
            const v = cy ? cy.value(phrase, mode) : null;
            const digits = String(v ?? "").length;
            const out = `Take “${phrase}” out of ${takeOutWhat}`;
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
                  {onUse && (
                    <button type="button" className={miniBtn} aria-label={`Use “${phrase}” in Publish a phrase`} onClick={() => onUse(phrase)}>
                      Use phrase
                    </button>
                  )}
                  {forGood ? (
                    <Confirm label="Take out" confirm="For good?" title={out} className={s.unsave} onConfirm={() => takeOut(phrase, i)} />
                  ) : (
                    <button type="button" data-out={phrase} onClick={() => takeOut(phrase, i)} className={s.unsave} aria-label={out}>
                      Take out
                    </button>
                  )}
                </span>
              </li>
            );
          })}
        </ol>
      )}
      {results.length > shown ? (
        <button type="button" onClick={() => setShown((n) => n + PAGE)} className={`${s.tab} ${s.tabSm} self-center`}>
          Show more
        </button>
      ) : (
        older &&
        !q && (
          <button type="button" className={`${design.jump} self-center`} disabled={older.busy} onClick={older.load}>
            Load older phrases · {count(items.length)} of {count(older.of)}
          </button>
        )
      )}
    </div>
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
function Published({ userId, write }: { userId: string; write: () => void }) {
  const [order, setOrder] = useState<MineOrder>("recent");
  const fetcher = useCallback((cursor: unknown) => api.byContributor(userId, order, cursor, cursor ? 100 : 40), [userId, order]);
  const list = usePaged<PhraseRow>(fetcher, idOf);
  const reload = list.reload;
  useEffect(() => {
    window.addEventListener("cyphers:published", reload);
    return () => window.removeEventListener("cyphers:published", reload);
  }, [reload]);
  // when all of them are here they are counted: the account's number is from before one was withdrawn
  const total = list.hasMore ? list.total : list.rows.length;
  const about =
    list.busy || !total
      ? "Everyone can see these in the Log."
      : total === 1
        ? "1 phrase published. Everyone can see it in the Log."
        : `${count(total)} phrases published. Everyone can see them in the Log.`;

  if (!list.busy && !list.error && list.rows.length === 0)
    return (
      <SavedEmpty
        icon="published"
        title="Nothing published yet"
        action={
          <button type="button" className={primaryBtn} onClick={write}>
            Write a phrase
          </button>
        }
      >
        Publish a phrase in the box above and it goes to the Log, where everyone can see it.
      </SavedEmpty>
    );
  return (
    <section className={`${s.savedOwn} flex flex-col gap-3`}>
      <About line={about}>
        <span role="tablist" aria-label="Order" className={s.tabs}>
          {MINE_ORDERS.map(([o, label]) => (
            <button key={o} type="button" role="tab" aria-selected={order === o} onClick={() => setOrder(o)} className={`${s.tab} ${s.tabSm} ${order === o ? s.tabOn : ""}`}>
              {label}
            </button>
          ))}
        </span>
      </About>
      {list.error && !list.stuck && <Sorry again={reload}>{list.error}</Sorry>}
      <PhraseChart rows={list.rows} userId={userId} patch={list.patch} hasMore={list.hasMore} busy={list.busy} more={list.more} stuck={list.stuck} failed={list.error !== null} />
    </section>
  );
}
