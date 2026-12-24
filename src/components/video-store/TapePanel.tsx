"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Composer, Confirm, MemberLink, Notice, Skeleton, When } from "@/components/community/ui";
import { EarnsChip } from "@/components/community/EarnsChip";
import { WordsAndGif } from "@/components/community/GifPick";
import { withGif, type Gif } from "@/lib/community/gifs";
import { sayEarned } from "@/lib/social/earned";
import { ReportContent } from "@/components/community/ReportContent";
import { useEnabledCyphers } from "@/components/decode/shared";
import { Readout } from "@/components/news/Readout";
import { cyphersNamed, DEFAULT_SET } from "@/lib/cyphers/engine";
import { openInCalculator } from "@/lib/calculator";
import { commentProblem, MAX_COMMENT, POINTS, segmentProblem, shared, sharedMissing, type SegmentDraft, type TapeComment, type Who } from "@/lib/movies/shared";
import { KINDS, SCENES, SHELVES, type Kind, type Scene } from "@/lib/movies/types";
import { whenOf, type Part, type Records, type Tape } from "./tapes";
import { Television, useTrailer } from "./Trailer";
import s from "./store.module.css";
import x from "./tape.module.css";

/** What somebody has half written, by film: still there after a look at another tape. */
const drafts = { part: new Map<string, SegmentDraft>(), comment: new Map<string, string>() };

type Props = {
  tape: Tape;
  open: boolean;
  /** The open case has come to rest, so its trailer can be laid on it. Null without 3D: the television stands in the panel. */
  tuned: boolean | null;
  /** The entry that is open under "What to look for". */
  row: number;
  record: Records[string] | undefined;
  who: Map<string, Who>;
  userId: string | null;
  signedOut: boolean;
  comments: number;
  /** Points just earned, shown for a moment. */
  earned: { n: number; key: number } | null;
  /** Something to know about it, or (`bad`) why it is not on everyone's shelves, where the panel hides the line under the search box. */
  note: string | null;
  bad: boolean;
  onOpen: (open: boolean) => void;
  /** Null where there is no tape to turn (the wall of covers, without 3D). */
  onTurn: (() => void) | null;
  onBack: () => void;
  onRow: (i: number) => void;
  /** For a film not on everyone's shelves yet: put it there, or for a visitor on their own. */
  keep: { shared: boolean; points: number; go: () => void } | null;
  /** The shared shelf is there to write on. */
  live: boolean;
  /** This film is on it, so members can write about it. */
  onShelf: boolean;
  onAddPart: (d: SegmentDraft) => Promise<void>;
  onDropPart: (p: Part) => Promise<void>;
  /** For one kept in this browser: put it on the shelves for everyone. Null when it cannot be yet. */
  onSharePart: ((p: Part) => Promise<void>) | null;
  /** Asks for its article again. */
  onAgain: () => void;
  /** Whose doing it is when it is taken down: the member's who added it, an administrator's (their own film, or somebody else's), or nobody's. */
  mayDrop: "own" | "own-admin" | "admin" | null;
  onDropTape: () => Promise<void>;
  onNames: (ids: string[]) => void;
  onCount: (wiki: string, n: (was: number) => number) => void;
};

/**
 * Beside the tape in your hand: what it is and who brought it in. Once it is
 * open its trailer plays on the case itself (Trailer.tsx), and this is what
 * goes under it, or beside it in a wide shop: what to look for in the film,
 * and what people say about it. `box` is handed the panel's own element, so
 * the shop knows how much of the picture it covers.
 */
export function TapePanel({ box, ...p }: Props & { box: (el: HTMLElement | null) => void }) {
  const { tape: t } = p;
  const base = useEnabledCyphers();
  const cyphers = base.cyphers.length ? base.cyphers.slice(0, 8) : cyphersNamed(DEFAULT_SET);
  const shelf = t.shelf ? SHELVES.find((b) => b.id === t.shelf)?.sign : t.from === "chart" ? "New releases" : null;
  const trailer = useTrailer(t, p.open);

  // the case's buttons stand in different places when it is open and when it is shut, and are not there until it has
  // swung open: the keyboard goes from one to the other, and waits on the panel in between. After a press with the
  // mouse it stays there, or Space would shut the case where it is meant to stop the film
  const lid = useRef<HTMLButtonElement>(null);
  const flip = useRef<HTMLButtonElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const pressed = useRef<{ on: typeof lid; byKey: boolean } | null>(null);
  useEffect(() => {
    if (!pressed.current) return;
    const { on, byKey } = pressed.current;
    if (!on.current) return bar.current?.focus({ preventScroll: true });
    pressed.current = null;
    if (document.activeElement === document.body || document.activeElement === bar.current) ((!byKey && bar.current) || on.current).focus({ preventScroll: true });
  }, [p.open, p.tuned]);
  /** A press that opens or shuts the case. */
  const press = (e: MouseEvent, on: typeof lid) => (pressed.current = { on, byKey: !e.detail });

  const name = <h2 className={s.name}>{t.title}</h2>;
  const corner = (
    <>
      {p.earned && (
        <span key={p.earned.key} className={s.earned} role="status">
          ⭐ +{p.earned.n} Thanks
        </span>
      )}
      {t.wiki && <CopyLink key={t.wiki} wiki={t.wiki} />}
      <button type="button" className={s.iconBtn} onClick={p.onBack} aria-label="Put it back on the shelf" title="Put it back">
        <Icon d="M6 6l12 12M18 6L6 18" />
      </button>
    </>
  );
  const facts = (
    <>
      <p className={s.facts}>{[t.year, t.director, t.minutes ? `${t.minutes}\u00a0min` : null].filter(Boolean).join(" · ")}</p>
      <p className={s.byline}>
        {t.from === "members" ? (
          <>
            Added by {t.by ? <MemberLink id={t.by} name={p.who.get(t.by)?.name ?? "A member"} avatar={p.who.get(t.by)?.avatar} size={20} /> : "a member"} <When iso={t.addedAt} />
          </>
        ) : t.from === "mine" ? (
          <>
            Added by you, in this browser only <When iso={t.addedAt} />
          </>
        ) : t.from === "chart" ? (
          "On the film chart this week"
        ) : t.from === "link" ? (
          "Not on the shelves yet"
        ) : (
          "Stocked by Cyphers"
        )}
      </p>
    </>
  );
  const values = (
    <button type="button" className={s.values} onClick={() => openInCalculator(t.title)} title="Open the title in the calculator">
      <Readout cyphers={cyphers} values={cyphers.map((c) => c.value(t.title, base.mode))} />
    </button>
  );
  const note = p.note && <Notice tone={p.bad ? "bad" : "info"}>{p.note}</Notice>;
  const turn = p.onTurn && (
    <button
      ref={flip}
      type="button"
      className={s.btn}
      onClick={(e) => {
        if (p.open) press(e, flip);
        p.onTurn?.();
      }}
    >
      Turn it over
    </button>
  );
  const set = (
    <Television
      key={t.id}
      tape={t}
      trailer={trailer}
      onCase={p.tuned !== null}
      keys={
        <span className={x.keys}>
          {turn}
          <button
            ref={lid}
            type="button"
            className={s.btn}
            onClick={(e) => {
              press(e, lid);
              p.onOpen(false);
            }}
          >
            Close the case
          </button>
        </span>
      }
    />
  );
  return (
    <>
      {p.open && p.tuned && set}
      <aside className={`${s.panel} ${x.tape}`} ref={box} data-open={p.open || undefined} aria-label={`${t.title}, the tape in your hand`}>
        {p.open ? (
          <>
            <div className={x.bar} ref={bar} tabIndex={-1}>
              {name}
              <div className={x.film}>{facts}</div>
              {corner}
            </div>
            {note && <div className={x.note}>{note}</div>}
            <Inside key={t.id} {...p} set={p.tuned === null ? set : null} values={values} />
          </>
        ) : (
          <div className={s.panelTop}>
            <div className={s.panelHead}>
              {shelf && <span className={s.chip}>{shelf}</span>}
              {corner}
            </div>
            {name}
            {facts}
            {values}
            {note}
            <div className={s.actions}>
              <button
                ref={lid}
                type="button"
                className={s.main}
                onClick={(e) => {
                  press(e, lid);
                  p.onOpen(true);
                }}
              >
                Open the tape
              </button>
              {turn}
            </div>
          </div>
        )}
      </aside>
    </>
  );
}

function CopyLink({ wiki }: { wiki: string }) {
  const [copied, setCopied] = useState(false);
  const says = copied ? "Link copied" : "Copy a link to this tape";
  return (
    <button
      type="button"
      className={s.iconBtn}
      onClick={() => {
        const u = new URL(window.location.href);
        u.search = `?tape=${encodeURIComponent(wiki)}`;
        navigator.clipboard?.writeText(u.toString()).then(
          () => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1600);
          },
          () => {},
        );
      }}
      aria-label={says}
      title={says}
    >
      {copied ? <Icon d="M5 12.5l4.5 4.5L19 7.5" /> : <Icon d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1" />}
    </button>
  );
}

// ---- the open case -----------------------------------------------------------------

/** One page: what to look for, what people say. `set` is the television, where there is no case to lay it on. */
function Inside({ set, values, ...p }: Props & { set: ReactNode; values: ReactNode }) {
  const { tape: t } = p;
  const page = useRef<HTMLDivElement>(null);
  const say = useRef<HTMLHeadingElement>(null);
  /** Down to what people say, or back up: this page only, not the one the shop stands on. */
  const go = (down: boolean) => {
    const el = page.current;
    const to = down ? say.current : el;
    if (!el || !to) return;
    to.focus({ preventScroll: true });
    const part = to.closest("section") ?? el;
    // clear of the television, where that stays put
    const top = down ? el.scrollTop + part.getBoundingClientRect().top - el.getBoundingClientRect().top - (parseFloat(getComputedStyle(part).scrollMarginTop) || 0) : 0;
    el.scrollTo({ top, behavior: glide() });
  };

  const [reporting, setReporting] = useState(false);
  /** Why it could not be taken down. */
  const [stays, setStays] = useState<string | null>(null);
  const lines = t.parts.length + (Array.isArray(p.record) ? p.record.length : 0);
  const othersTape = !!p.userId && !!t.tapeId && t.from === "members" && t.by !== p.userId;
  return (
    <div className={x.page} ref={page} tabIndex={-1}>
      {set}
      <section className={x.look} aria-labelledby="tape-look">
        <div className={x.head}>
          <h3 id="tape-look">What to look for{lines > 0 && <b>{lines}</b>}</h3>
          <button type="button" onClick={() => go(true)}>
            What people say{p.comments > 0 && <b>{p.comments}</b>}
            <Icon d="M6 9.5l6 6 6-6" />
          </button>
        </div>
        <Parts {...p} />
      </section>

      <section className={x.talk} aria-labelledby="tape-say">
        <div className={x.head}>
          <h3 id="tape-say" ref={say} tabIndex={-1}>
            What people say{p.comments > 0 && <b>{p.comments}</b>}
          </h3>
          <button type="button" onClick={() => go(false)}>
            Back to the top
            <Icon d="M6 14.5l6-6 6 6" />
          </button>
        </div>
        <Comments tape={t} live={p.live} onShelf={p.onShelf} userId={p.userId} signedOut={p.signedOut} who={p.who} onNames={p.onNames} onCount={p.onCount} />
      </section>

      <div className={x.values}>{values}</div>

      {(p.mayDrop || othersTape) && (
        <div className={`${s.foot} ${x.foot}`}>
          {stays && <Notice tone="bad">{stays}</Notice>}
          {p.mayDrop && (
            <Confirm
              label={p.mayDrop === "admin" ? "Take this tape down, as an administrator" : "Take this tape down"}
              confirm={t.from === "mine" ? "Press again to take it down" : p.mayDrop === "own" ? "Press again. Its Thanks and what you wrote about it go too" : p.mayDrop === "own-admin" ? "Press again. Its Thanks and everything written about it go too" : "Press again. Everything written about it goes, and only an administrator can put it back"}
              onConfirm={async () => {
                try {
                  await p.onDropTape();
                } catch (e) {
                  setStays((e as Error).message);
                }
              }}
              className={s.quiet}
            />
          )}
          {othersTape && !reporting && (
            <button type="button" className={s.quiet} onClick={() => setReporting(true)}>
              Report this tape
            </button>
          )}
          {reporting && t.tapeId && <ReportContent kind="movie_tape" target={t.tapeId} onDone={() => setReporting(false)} />}
        </div>
      )}
    </div>
  );
}

/** How the page moves to a line: gently, unless the visitor asked for less movement. */
const glide = (): ScrollBehavior => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

// ---- what to look for ------------------------------------------------------------

function Parts({ tape: t, row, record, who, userId, signedOut, live, onShelf, keep, onRow, onAddPart, onDropPart, onSharePart, onAgain }: Props) {
  const [adding, setAdding] = useState(() => drafts.part.has(t.id));
  const addBtn = useRef<HTMLButtonElement>(null);
  const [reporting, setReporting] = useState<string | null>(null);
  /** Why a segment could not be removed. */
  const [stays, setStays] = useState<{ id: string; why: string } | null>(null);
  const all = useRef<HTMLDivElement>(null);
  // the entry just opened is brought into view
  useEffect(() => {
    if (row >= 0) all.current?.querySelector(`[data-line="${row}"]`)?.scrollIntoView({ block: "nearest", behavior: glide() });
  }, [row]);
  // the one just added opens, so you can see it went in
  const fresh = useRef<SegmentDraft | null>(null);
  useEffect(() => {
    const f = fresh.current;
    const i = f ? t.parts.findIndex((q) => q.title === f.title && q.what === f.what) : -1;
    if (i < 0) return;
    fresh.current = null;
    onRow(i);
  }, [t.parts, onRow]);
  const done = () => {
    drafts.part.delete(t.id);
    setAdding(false);
    // the form goes, and the keyboard's place with it
    requestAnimationFrame(() => addBtn.current?.focus({ preventScroll: true }));
  };
  const read = Array.isArray(record) ? record : [];
  const quiet = Array.isArray(record) && !read.length;
  return (
    <div ref={all}>
      {t.blurb && <p className={s.blurb}>{t.blurb}</p>}
      {t.parts.length > 0 && (
        <ol className={s.parts}>
          {t.parts.map((q, i) => {
            const on = i === row;
            return (
              <li key={q.id ?? `${i}-${q.title}`} className={s.part} data-line={i} data-on={on || undefined}>
                <button type="button" className={s.partHead} aria-expanded={on} onClick={() => onRow(on ? -1 : i)}>
                  <span className={s.no}>{String(i + 1).padStart(2, "0")}</span>
                  <span className={s.partText}>
                    <span className={s.when}>
                      {whenOf(q)} <i>{q.kind}</i>
                    </span>
                    <span className={s.partTitle}>{q.title}</span>
                  </span>
                </button>
                {on && (
                  <div className={s.partBody}>
                    <p>{q.what}</p>
                    <p className={s.sells}>
                      <span>What it sells</span>
                      {q.message}
                    </p>
                    <div className={s.partFoot}>
                      {q.sourceUrl && (
                        <a href={q.sourceUrl} target="_blank" rel="noopener noreferrer nofollow">
                          Source: {q.sourceLabel ?? host(q.sourceUrl)}
                        </a>
                      )}
                      {q.by && (
                        <span className={s.byMember}>
                          by <MemberLink id={q.by} name={who.get(q.by)?.name ?? "A member"} avatar={who.get(q.by)?.avatar} size={16} />
                        </span>
                      )}
                      {q.yours && <span className={s.byMember}>{onSharePart || !userId ? "Only in this browser" : "Only in this browser until its film is on the shelves"}</span>}
                      {q.yours && onSharePart && (
                        <button
                          type="button"
                          className={s.quiet}
                          onClick={async () => {
                            try {
                              await onSharePart(q);
                            } catch (e) {
                              setStays({ id: "", why: (e as Error).message });
                            }
                          }}
                        >
                          Share it <b>⭐ +{POINTS.segment}</b>
                        </button>
                      )}
                      {(q.yours || (q.by && q.by === userId)) && (
                        <Confirm
                          label="Remove"
                          confirm="Press again to remove"
                          onConfirm={async () => {
                            try {
                              await onDropPart(q);
                              // it goes, and the keyboard's place with it
                              requestAnimationFrame(() => document.activeElement === document.body && addBtn.current?.focus({ preventScroll: true }));
                            } catch (e) {
                              setStays({ id: q.id ?? "", why: (e as Error).message });
                            }
                          }}
                          className={s.quiet}
                        />
                      )}
                      {userId && q.id && q.by !== userId && (
                        <button type="button" className={s.quiet} onClick={() => setReporting((r) => (r === q.id ? null : q.id!))}>
                          Report
                        </button>
                      )}
                    </div>
                    {stays && stays.id === (q.id ?? "") && <Notice tone="bad">{stays.why}</Notice>}
                    {reporting === q.id && q.id && <ReportContent kind="movie_segment" target={q.id} onDone={() => setReporting(null)} />}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {record === "loading" || record === undefined ? (
        <div className={s.reading}>
          <p>Reading its Wikipedia article{t.parts.length > 0 && " for the rest"}</p>
          <Skeleton rows={2} lines={2} bare />
        </div>
      ) : !Array.isArray(record) ? (
        <p className={s.none}>
          {record.error}{" "}
          <button type="button" className={s.quiet} onClick={onAgain}>
            Try again
          </button>
        </p>
      ) : null}
      {read.length > 0 && (
        <>
          <h4 className={s.quoted}>From its Wikipedia article</h4>
          <ul className={s.record}>
            {read.map((r, k) => {
              const i = t.parts.length + k;
              return (
                <li key={k} data-line={i} data-on={i === row || undefined}>
                  <button type="button" onClick={() => onRow(i === row ? -1 : i)} aria-pressed={i === row}>
                    <span className={s.when}>
                      {r.section} <i>{r.kind}</i>
                    </span>
                    <q>{r.text}</q>
                  </button>
                </li>
              );
            })}
          </ul>
          {t.wiki && (
            <p className={s.credit}>
              Picked out by a program from{" "}
              <a href={`https://en.wikipedia.org/wiki/${encodeURIComponent(t.wiki)}`} target="_blank" rel="noopener noreferrer">
                the article
              </a>{" "}
              (
              <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">
                CC BY-SA 4.0
              </a>
              ). Check the line in the article before you quote it.
            </p>
          )}
        </>
      )}
      {quiet && !t.parts.length && !adding && <p className={s.none}>Nobody has marked a segment yet, and its Wikipedia article does not mention armies, agencies, governments, brands or cuts. Seen it? Add what you spotted.</p>}

      {adding ? (
        <AddPart
          film={t.id}
          onCancel={done}
          onAdd={async (d) => {
            fresh.current = d;
            await onAddPart(d).catch((e) => {
              fresh.current = null;
              throw e;
            });
            done();
          }}
        />
      ) : (
        <div className={s.addRow}>
          {keep && (
            <button type="button" className={s.btn} onClick={keep.go}>
              {!keep.shared ? "Put it on your shelf" : keep.points ? "Put it on everyone’s shelves" : "Keep it on the shelves"} {keep.shared && keep.points > 0 && <b>⭐ +{keep.points}</b>}
            </button>
          )}
          {t.wiki && (onShelf || !userId) && (
            <button ref={addBtn} type="button" className={s.btn} onClick={() => setAdding(true)}>
              Add a segment {userId && <b>⭐ +{POINTS.segment}</b>}
            </button>
          )}
          {!live ? (
            <p className={s.hintLine}>For now, what you add stays in this browser.</p>
          ) : userId && !onShelf ? (
            <p className={s.hintLine}>Once it is on the shelves, you and everybody else can mark its segments and talk about it.</p>
          ) : signedOut ? (
            <p className={s.hintLine}>
              <Link href={loginTo(t.wiki) as never}>Log in</Link> to put it on everyone&apos;s shelves. Without an account it stays in this browser.
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}

/** The log-in page, and back to this tape after. */
const loginTo = (wiki: string) => `/login?next=${encodeURIComponent(wiki ? `/video-store?tape=${encodeURIComponent(wiki)}` : "/video-store")}`;

function host(u: string): string {
  try {
    return new URL(u).hostname.replace(/^(www|en)\./, "");
  } catch {
    return "link";
  }
}

/** Nothing picked yet: a segment marked by a menu nobody touched would say something nobody meant. */
const EMPTY: SegmentDraft = { title: "", scene: "" as Scene, at: null, kind: "" as Kind, what: "", message: "", source_url: null };

function AddPart({ film, onAdd, onCancel }: { film: string; onAdd: (d: SegmentDraft) => Promise<void>; onCancel: () => void }) {
  const [d, set] = useState<SegmentDraft>(() => drafts.part.get(film) ?? EMPTY);
  const setD = (next: SegmentDraft) => {
    drafts.part.set(film, next);
    set(next);
  };
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const clean: SegmentDraft = { ...d, title: d.title.trim(), what: d.what.trim(), message: d.message.trim(), at: d.at?.trim() || null, source_url: d.source_url?.trim() || null };
  const problem = segmentProblem(clean);
  return (
    <form
      className={s.form}
      onSubmit={async (e) => {
        e.preventDefault();
        setTried(true);
        if (problem || busy) return;
        setBusy(true);
        setError(null);
        try {
          await onAdd(clean);
        } catch (x) {
          setError((x as Error).message);
          setBusy(false);
        }
      }}
    >
      <label>
        <span>Title, in a few words</span>
        <input value={d.title} maxLength={90} required onChange={(e) => setD({ ...d, title: e.target.value })} autoFocus />
      </label>
      <div className={s.two}>
        <label>
          <span>Where in the film</span>
          <select value={d.scene} required onChange={(e) => setD({ ...d, scene: e.target.value as Scene })}>
            <option value="" disabled>
              Pick one
            </option>
            {SCENES.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          <span>Time, like 1:12:30 (optional)</span>
          <input value={d.at ?? ""} maxLength={8} autoComplete="off" onChange={(e) => setD({ ...d, at: e.target.value || null })} />
        </label>
      </div>
      <label>
        <span>What kind</span>
        <select value={d.kind} required onChange={(e) => setD({ ...d, kind: e.target.value as Kind })}>
          <option value="" disabled>
            Pick one
          </option>
          {KINDS.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      <label>
        <span>What to look for</span>
        <textarea value={d.what} maxLength={400} rows={3} required onChange={(e) => setD({ ...d, what: e.target.value })} placeholder="What is on screen, and why it is there" />
      </label>
      <label>
        <span>What it sells, as a slogan</span>
        <input value={d.message} maxLength={120} required onChange={(e) => setD({ ...d, message: e.target.value })} />
      </label>
      <label>
        <span>Source, a link that backs it up (optional)</span>
        <input value={d.source_url ?? ""} maxLength={500} inputMode="url" onChange={(e) => setD({ ...d, source_url: e.target.value || null })} placeholder="https://" />
      </label>
      {(error || (tried && problem)) && <Notice tone="bad">{error ?? problem}</Notice>}
      <div className={s.formFoot}>
        <button type="submit" className={s.main} disabled={busy}>
          {busy ? "Adding" : "Add it"}
        </button>
        <button type="button" className={s.btn} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

// ---- what people say -------------------------------------------------------------------

/** Comments under one film that earn, for each member, in a day. */
const PAID = 3;

function Comments({ tape: t, live: ready, onShelf, userId, signedOut, who, onNames, onCount }: { tape: Tape; live: boolean; onShelf: boolean; userId: string | null; signedOut: boolean; who: Map<string, Who>; onNames: (ids: string[]) => void; onCount: Props["onCount"] }) {
  const [rows, setRows] = useState<TapeComment[] | null>(null);
  const [off, setOff] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wiki = t.wiki;
  const [text, set] = useState(() => drafts.comment.get(wiki) ?? "");
  const setText = (next: string) => {
    if (next) drafts.comment.set(wiki, next);
    else drafts.comment.delete(wiki);
    set(next);
  };
  const [gif, setGif] = useState<Gif | null>(null);
  const body = withGif(text, gif);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [reporting, setReporting] = useState<string | null>(null);
  const [yesterday] = useState(() => Date.now() - 24 * 60 * 60 * 1000);
  /** Taken down again just now: that one was paid for all the same. */
  const [gone, setGone] = useState(0);
  const mine = gone + (rows ?? []).filter((c) => c.user_id === userId && Date.parse(c.created_at) > yesterday).length;
  useEffect(() => {
    if (!onShelf || !ready) return;
    let live = true;
    shared
      .comments(wiki)
      .then((r) => {
        if (!live) return;
        // with whatever was posted while they were on their way
        setRows((had) => [...r, ...(had ?? []).filter((x) => !r.some((y) => y.id === x.id))]);
        onCount(wiki, () => r.length);
        onNames(r.map((x) => x.user_id));
      })
      .catch((e: Error) => {
        if (!live) return;
        if (sharedMissing(e.message)) setOff(true);
        else setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [wiki, ready, onShelf, onCount, onNames]);

  async function send() {
    if (!userId || busy) return;
    setBusy(true);
    setSent(false);
    setError(null);
    try {
      const made = await shared.addComment(userId, wiki, body);
      sayEarned(made.created_at);
      setRows((r) => [...(r ?? []), made]);
      onCount(wiki, (n) => n + 1);
      onNames([userId]);
      setText("");
      setGif(null);
      setSent(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (off || !ready) return <p className={s.none}>Comments are not switched on yet.</p>;
  if (!onShelf) return <p className={s.none}>Put this one on the shelves first, then members can talk about it here.</p>;
  return (
    <>
      {userId ? (
        <div className={x.say}>
          <Composer
            value={text}
            onChange={setText}
            onSend={send}
            max={MAX_COMMENT}
            placeholder="What did you see in it?"
            problem={body ? commentProblem(body) : "Write something first"}
            busy={busy}
            sendLabel="Post"
            gif={gif}
            onGif={setGif}
            earns={mine < PAID && <EarnsChip what="comment" />}
            rows={2}
          />
        </div>
      ) : signedOut ? (
        <p className={`${s.hintLine} ${x.say}`}>
          <Link href={loginTo(wiki) as never}>Log in</Link> to comment.
        </p>
      ) : null}
      <p className="sr-only" role="status">
        {sent ? "Your comment is up." : ""}
      </p>
      {error && <Notice tone="bad">{error}</Notice>}
      {rows === null && !error ? (
        <Skeleton rows={2} lines={1} bare />
      ) : rows && rows.length === 0 ? (
        <p className={s.none}>No comments yet. Say what you saw.</p>
      ) : (
        <ul className={s.comments}>
          {/* the newest under the box it was written in */}
          {[...(rows ?? [])].reverse().map((c) => (
            <li key={c.id}>
              <div className={s.commentTop}>
                <MemberLink id={c.user_id} name={who.get(c.user_id)?.name ?? "A member"} avatar={who.get(c.user_id)?.avatar} size={20} />
                <When iso={c.created_at} />
                {c.user_id === userId ? (
                  <Confirm
                    label="Remove"
                    confirm="Press again to remove"
                    onConfirm={async () => {
                      try {
                        await shared.removeComment(c.id);
                        setRows((r) => (r ?? []).filter((x) => x.id !== c.id));
                        if (Date.parse(c.created_at) > yesterday) setGone((n) => n + 1);
                        onCount(wiki, (n) => Math.max(0, n - 1));
                      } catch (e) {
                        setError((e as Error).message);
                      }
                    }}
                    className={s.quiet}
                  />
                ) : userId ? (
                  <button type="button" className={s.quiet} onClick={() => setReporting((r) => (r === c.id ? null : c.id))}>
                    Report
                  </button>
                ) : null}
              </div>
              <WordsAndGif body={c.body} className={s.words} />
              {reporting === c.id && <ReportContent kind="movie_comment" target={c.id} onDone={() => setReporting(null)} />}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
