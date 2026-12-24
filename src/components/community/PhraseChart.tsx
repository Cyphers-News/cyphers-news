"use client";

import { Fragment, memo, useCallback, useEffect, useEffectEvent, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { phrases as api } from "@/lib/community/api";
import type { PhraseRow, Reaction } from "@/lib/community/types";
import { openInCalculator } from "@/lib/calculator";
import { overPage } from "../over-page";
import { CYPHER_BY_NAME } from "@/lib/cyphers/engine";
import { applyReaction, rowCounts } from "./PhraseList";
import { ReactionPills } from "./Reactions";
import { LoadMore } from "./LoadMore";
import { Confirm, Empty, MemberLink, Skeleton, When } from "./ui";
import { AlmanacLink } from "@/components/almanac/AlmanacLink";
import { SavePhrase } from "./SavePhrase";
import { ReportContent } from "./ReportContent";
import { findOf, SendToSync, ShareFind, type SharedFind } from "./ShareFind";
import { NumberEmblems } from "@/components/almanac/NumberEmblems";
import s from "./chart.module.css";

type Props = {
  rows: PhraseRow[];
  userId: string;
  patch: (fn: (rows: PhraseRow[]) => PhraseRow[]) => void;
  hasMore: boolean;
  busy: boolean;
  more: () => void;
  /** Why the next page did not come (use-paged.ts). */
  stuck?: string | null;
  /** The list did not come, as is said above it: then `empty` would not be true. */
  failed?: boolean;
  /** What stands under the last phrase of all, once somebody has scrolled there. */
  end?: ReactNode;
  /** The eyebrow over the first row, which is shown large: "Just in", "Trending now". Without it every row is a chart row. */
  spotlight?: string;
  empty?: string;
  /** Something to put after the i-th chart row (counting from 0), or nothing: Legion's database phrases. */
  between?: (i: number) => ReactNode;
};

/**
 * Published phrases as a chart, for Legion: the first one in the spotlight
 * with its eyebrow, the rest numbered, each with its value on a tile in the
 * cypher's colour, the phrase in a size that reads over the rain, who
 * published it, when, and the reactions as pills. Pressing a phrase puts it
 * in the calculator; your own can be withdrawn; any of them can be sent to
 * Sync. One on a society's or the CCRU's number wears its emblem, large in
 * the spotlight. The spotlight steps through
 * the rest in place (a swipe, the trackpad sideways, ← → or its ‹ ›), and
 * the row it is showing is lit in the chart. The chart goes on for as long
 * as there are phrases, back to the first: the next ones come by
 * themselves before the end is in sight.
 */
export function PhraseChart({ rows, userId, patch, hasMore, busy, more, stuck, failed, end, spotlight, empty = "Nothing here yet.", between }: Props) {
  /** What did not go through. It is said over the page, for the start of the list can be thousands of phrases away, and goes by itself. */
  const [wrong, setWrong] = useState<{ says: string } | null>(null);
  useEffect(() => {
    if (!wrong) return;
    const t = setTimeout(() => setWrong(null), 6000);
    return () => clearTimeout(t);
  }, [wrong]);
  // kept here, not in the row: the list refreshes while somebody is typing
  const [sending, setSending] = useState<SharedFind | null>(null);

  // these stay the same from one drawing to the next, so that a row is drawn again only when it has changed: the list can be thousands long
  const toggle = useCallback(
    async (row: PhraseRow, r: Reaction, on: boolean) => {
      patch((rs) => rs.map((x) => (x.submission_id === row.submission_id ? applyReaction(x, r, on) : x)));
      try {
        await api.react(row.submission_id, userId, r, on);
      } catch (e) {
        patch((rs) => rs.map((x) => (x.submission_id === row.submission_id ? applyReaction(x, r, !on) : x)));
        setWrong({ says: (e as Error).message });
      }
    },
    [patch, userId],
  );

  const withdraw = useCallback(
    async (row: PhraseRow) => {
      try {
        await api.withdraw(row.submission_id);
        patch((rs) => rs.filter((x) => x.submission_id !== row.submission_id));
      } catch (e) {
        setWrong({ says: (e as Error).message });
      }
    },
    [patch],
  );

  const send = useCallback((row: PhraseRow) => setSending(findOf(row, userId)), [userId]);

  const spot = useSpot(rows, spotlight, userId);
  const { start, far } = useFarDown();

  if (!busy && rows.length === 0) return failed ? null : <Empty>{empty}</Empty>;

  const [, ...rest] = rows;
  const chart = spotlight ? rest : rows;
  const offset = spotlight ? 2 : 1;
  const shown = rows[spot.at];
  const step = (d: number) => {
    const to = spot.at + d;
    if (to >= rows.length) {
      if (hasMore && !busy) more();
      return;
    }
    spot.go(to, d);
  };

  return (
    <div ref={start} className="flex flex-col gap-3">
      {wrong &&
        overPage(
          <div role="alert" className={`${s.saveToast} ${s.wrong}`}>
            {wrong.says}
          </div>,
        )}
      {spotlight && shown && (
        <Spotlight
          row={shown}
          n={spot.at + 1}
          dir={spot.dir}
          eyebrow={spotlight}
          userId={userId}
          canPrev={spot.at > 0}
          canNext={spot.at < rows.length - 1 || hasMore}
          onStep={step}
          onToggle={toggle}
          onWithdraw={withdraw}
          onSend={send}
        />
      )}
      {chart.length > 0 && (
        <ol className={s.chart}>
          {chart.map((row, i) => (
            <Fragment key={row.submission_id}>
              <Row row={row} n={i + offset} on={!!spotlight && spot.at > 0 && i + 1 === spot.at} userId={userId} onToggle={toggle} onWithdraw={withdraw} onSend={send} />
              {between?.(i)}
            </Fragment>
          ))}
        </ol>
      )}
      {busy && rows.length === 0 && <Skeleton rows={5} />}
      <LoadMore onClick={more} busy={busy} hasMore={hasMore} stuck={stuck} endless />
      {end && !hasMore && !busy && <p className="m-0 py-3 text-center text-small text-ink-3">{end}</p>}
      {far && (
        <div className={s.back}>
          <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: "instant" })}>
            <span aria-hidden="true">↑</span> Top
          </button>
        </div>
      )}
      {sending && <ShareFind find={sending} onClose={() => setSending(null)} />}
    </div>
  );
}

type RowProps = { row: PhraseRow; userId: string; onToggle: (row: PhraseRow, r: Reaction, on: boolean) => Promise<void>; onWithdraw: (row: PhraseRow) => Promise<void>; onSend: (row: PhraseRow) => void };

/** The cypher's colour as the --c variable the stylesheet paints with, or nothing for the brand green. */
function tint(row: PhraseRow): CSSProperties | undefined {
  const colour = row.cipher ? CYPHER_BY_NAME.get(row.cipher)?.colour : undefined;
  return colour ? ({ "--c": colour } as CSSProperties) : undefined;
}

/**
 * Which row the spotlight shows: the first, until you step. It follows the
 * phrase you stepped to while the list refreshes around it, goes back to
 * the first on another section, and gives way to a phrase of yours that has
 * just arrived on top (publishing lands you on it).
 */
function useSpot(rows: PhraseRow[], eyebrow: string | undefined, userId: string) {
  const [pick, setPick] = useState<{ eyebrow?: string; id: string; top?: string; dir: number } | null>(null);
  const top = rows[0];
  let at = 0;
  if (pick && pick.eyebrow === eyebrow && !(top && top.submission_id !== pick.top && top.user_id === userId)) {
    at = Math.max(0, rows.findIndex((r) => r.submission_id === pick.id));
  }
  const go = (to: number, dir: number) => {
    const row = rows[to];
    if (row) setPick({ eyebrow, id: row.submission_id, top: top?.submission_id, dir });
  };
  return { at, go, dir: at > 0 || pick?.eyebrow === eyebrow ? (pick?.dir ?? 0) : 0 };
}

/** Whether somebody has gone a few screens down from the start of the chart (give `start` to it as a ref). */
function useFarDown() {
  const [el, start] = useState<HTMLDivElement | null>(null);
  const [far, setFar] = useState(false);
  useEffect(() => {
    if (!el) return;
    let asked = 0;
    const look = () => {
      asked = 0;
      setFar(el.getBoundingClientRect().top < -3 * window.innerHeight);
    };
    const onScroll = () => {
      asked ||= requestAnimationFrame(look);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(asked);
    };
  }, [el]);
  return { start, far };
}

type SpotProps = RowProps & { eyebrow: string; n: number; dir: number; canPrev: boolean; canNext: boolean; onStep: (d: number) => void };

function Spotlight({ row, n, dir, eyebrow, userId, canPrev, canNext, onStep, onToggle, onWithdraw, onSend }: SpotProps) {
  const [reporting, setReporting] = useState<string | null>(null);
  const box = useRef<HTMLElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const swipedAt = useRef(0);
  const wheelStep = useEffectEvent((d: number) => onStep(d));

  // two fingers sideways on a trackpad: one step per gesture, and the page
  // does not go back a page
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let sum = 0;
    let spent = false;
    let quiet: number | undefined;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      window.clearTimeout(quiet);
      quiet = window.setTimeout(() => {
        sum = 0;
        spent = false;
      }, 220);
      if (spent) return;
      sum += e.deltaX;
      if (Math.abs(sum) >= 40) {
        spent = true;
        wheelStep(sum > 0 ? 1 : -1);
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      window.clearTimeout(quiet);
    };
  }, []);

  const onKey = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement;
    if (t.closest("input, textarea, [role=menu]")) return;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      onStep(e.key === "ArrowRight" ? 1 : -1);
    }
  };

  return (
    <article
      ref={box}
      className={s.spot}
      style={tint(row)}
      tabIndex={0}
      aria-roledescription="carousel"
      aria-label={`${eyebrow}: swipe or use the arrow keys for the next`}
      onKeyDown={onKey}
      onPointerDown={(e) => {
        touch.current = e.pointerType === "mouse" ? null : { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={(e) => {
        const t = touch.current;
        touch.current = null;
        if (!t) return;
        const dx = e.clientX - t.x;
        const dy = e.clientY - t.y;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.3) {
          swipedAt.current = e.timeStamp;
          onStep(dx < 0 ? 1 : -1);
        }
      }}
      onPointerCancel={() => {
        touch.current = null;
      }}
      onClickCapture={(e) => {
        // the end of a swipe is not a press on the phrase under the finger (‹ › always work)
        if (e.timeStamp - swipedAt.current < 300 && !(e.target as HTMLElement).closest(`.${s.spotNav}`)) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
    >
      <div className={s.spotTop}>
        <p className={s.eyebrow}>◆ {eyebrow}</p>
        <span className={s.spotNav}>
          <button type="button" onClick={() => onStep(-1)} disabled={!canPrev} aria-label="Previous" title="Previous (or swipe right)" className={s.spotArrow}>
            ‹
          </button>
          <span className={s.badge} aria-live="polite">
            #{n}
          </span>
          <button type="button" onClick={() => onStep(1)} disabled={!canNext} aria-label="Next" title="Next (or swipe left)" className={s.spotArrow}>
            ›
          </button>
        </span>
      </div>
      <div key={row.submission_id} className={`${s.spotPage} ${dir > 0 ? s.fromNext : dir < 0 ? s.fromPrev : ""}`}>
        <div className={s.spotBody}>
          <button type="button" onClick={() => openInCalculator(row.phrase)} title="Put this phrase in the calculator" className={s.spotPhrase}>
            {row.phrase}
          </button>
          {row.cipher ? (
            <span className={s.spotValue}>
              <span className={s.spotNum}>
                <b>
                  <AlmanacLink value={row.value} cipher={row.cipher} className="text-inherit">
                    {row.value ?? "–"}
                  </AlmanacLink>
                </b>
                <NumberEmblems value={row.value} also={row.tags?.map((t) => t.value)} phrase={row.phrase} size={52} />
              </span>
              <span>{row.cipher}</span>
              <TagChips row={row} />
            </span>
          ) : (
            // published with no cypher on: a number is still a number
            <NumberEmblems value={row.value} phrase={row.phrase} size={52} />
          )}
        </div>
        <div className={s.spotMeta}>
          {row.contributor_name && <MemberLink id={row.user_id} name={row.contributor_name} avatar={row.contributor_avatar} size={24} />}
          <When iso={row.created_at ?? row.published_at} />
          <span className={s.grow} />
          <span className={s.spotDo}>
            <SavePhrase phrase={row.phrase} by={row.contributor_name} mine={!!userId && row.user_id === userId} />
            <SendToSync phrase={row.phrase} onPress={() => onSend(row)} label />
            {row.user_id === userId && <Confirm label="Withdraw" confirm="Withdraw?" danger className={s.withdraw} onConfirm={() => onWithdraw(row)} />}
            {/* no Report word on the banner; a quiet ⋯ keeps the way to report it, which members must have */}
            {row.user_id && row.user_id !== userId && (
              <button
                type="button"
                onClick={() => setReporting((r) => (r === row.submission_id ? null : row.submission_id))}
                aria-expanded={reporting === row.submission_id}
                aria-label="Report this phrase"
                title="Report this phrase"
                className={s.withdraw}
              >
                ⋯
              </button>
            )}
            {/* the reactions at the far right, where the eye ends */}
            <ReactionPills counts={rowCounts(row)} onToggle={(r, on) => onToggle(row, r, on)} />
          </span>
        </div>
        {reporting === row.submission_id && <ReportContent kind="phrase" target={row.submission_id} onDone={() => setReporting(null)} />}
      </div>
    </article>
  );
}

const Row = memo(function Row({ row, n, on, userId, onToggle, onWithdraw, onSend }: RowProps & { n: number; on: boolean }) {
  const digits = String(row.value ?? "").length;
  const colour = row.cipher ? CYPHER_BY_NAME.get(row.cipher)?.colour : undefined;
  return (
    <li className={`${s.row} ${on ? s.rowOn : ""}`} style={tint(row)} aria-current={on ? "true" : undefined}>
      <span className={s.rank}>{n}</span>
      <span className={`${s.tile} ${digits >= 5 ? s.tileXs : digits === 4 ? s.tileSm : ""}`} style={tint(row)} title={row.cipher ?? undefined}>
        <AlmanacLink value={row.value} cipher={row.cipher} className="text-inherit">
          {row.value ?? "–"}
        </AlmanacLink>
      </span>
      <span className={s.body}>
        <button type="button" onClick={() => openInCalculator(row.phrase)} title="Put this phrase in the calculator" className={s.phrase}>
          {row.phrase}
        </button>
        <span className={s.sub}>
          {row.cipher && <span style={{ color: colour }}>{row.cipher}</span>}
          <TagChips row={row} />
          {row.cipher && row.contributor_name && <span className={s.dot}>·</span>}
          {row.contributor_name && <MemberLink id={row.user_id} name={row.contributor_name} avatar={row.contributor_avatar} size={16} muted />}
          <When iso={row.created_at ?? row.published_at} />
        </span>
      </span>
      <NumberEmblems value={row.value} also={row.tags?.map((t) => t.value)} phrase={row.phrase} className={s.rowMarks} />
      <span className={s.side}>
        <SavePhrase phrase={row.phrase} by={row.contributor_name} mine={!!userId && row.user_id === userId} compact />
        <SendToSync phrase={row.phrase} onPress={() => onSend(row)} />
        {row.user_id === userId && <Confirm label="Withdraw" confirm="Withdraw?" danger className={s.withdraw} onConfirm={() => onWithdraw(row)} />}
        <ReactionPills compact counts={rowCounts(row)} onToggle={(r, on) => onToggle(row, r, on)} />
      </span>
    </li>
  );
});

/** The further cyphers a phrase was tagged with, each with its value; one that lands on the same number as the first cypher glows, a collision. Each opens its number in the Index. */
function TagChips({ row }: { row: PhraseRow }) {
  if (!row.tags?.length) return null;
  return (
    <span className={s.tags}>
      {row.tags.map((t) => {
        const same = t.value !== null && t.value === row.value;
        return (
          <span key={t.cipher} className={`${s.tagChip} ${same ? s.tagSame : ""}`} style={{ "--c": CYPHER_BY_NAME.get(t.cipher)?.colour } as CSSProperties} title={same ? `Also ${t.value} in ${t.cipher}: a collision` : `${t.value ?? "no value"} in ${t.cipher}`}>
            <b className="font-mono">
              <AlmanacLink value={t.value} cipher={t.cipher} className="text-inherit">
                {t.value ?? "–"}
              </AlmanacLink>
            </b>
            {t.cipher}
          </span>
        );
      })}
    </span>
  );
}
