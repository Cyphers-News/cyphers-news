"use client";

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { phrases as api } from "@/lib/community/api";
import type { BoardTop } from "@/lib/community/types";
import { HOW_EARNED } from "@/lib/movies/points";
import { MemberLink } from "@/components/community/ui";
import { useRail } from "./rail";
import { RailArrows } from "./RailArrows";
import { HOLD_MS, useTurns } from "./turns";
import s from "@/components/community/chart.module.css";

/** How many each board's row holds (it swipes and slides), and past how many See all opens it out into a grid. */
const ALL = 25;
const FEW = 5;
/** In front of a count of Thanks. */
const STAR = "⭐\u00a0";

type BoardKey = "reactions" | "reactors" | "entries" | "leaders";
type Board = {
  key: BoardKey;
  title: string;
  sub: string;
  /** what the number counts, one and many */
  one: string;
  many: string;
  /** after the count in its tooltip: "on Ann's phrases since Monday" */
  tip: (whose: string) => string;
  empty: string;
  /** the count is Thanks, so it has their star */
  star?: boolean;
  /** the tooltip on your own place with nothing to count, where "No reactions for you" would not read well */
  none?: string;
  load: (userId: string) => Promise<BoardTop | null>;
};

// Weekly boards reset at midnight on Monday in London. Leaderboard is all time.
const BOARDS: Board[] = [
  {
    key: "reactions",
    title: "Top this week",
    sub: "Most reactions on their phrases since Monday",
    one: "reaction",
    many: "reactions",
    tip: (whose) => `on ${whose} phrases since Monday`,
    empty: "No reactions yet this week. The board starts again every Monday at midnight, UK time.",
    load: () =>
      api.weekTop(ALL).then((w) =>
        w
          ? {
              rows: w.rows.map((r) => ({ user_id: r.user_id, display_name: r.display_name, avatar: r.avatar, count: r.reactions, rank: r.rank })),
              me: w.me ? { rank: w.me.rank, count: w.me.reactions } : null,
            }
          : null,
      ),
  },
  {
    key: "reactors",
    title: "Top reactors",
    sub: "Reactions given to other members’ phrases since Monday",
    one: "reaction",
    many: "reactions",
    tip: () => "given to other members’ phrases since Monday",
    empty: "No reactions to other members’ phrases yet this week.",
    load: () => api.weekReactors(ALL),
  },
  {
    key: "entries",
    title: "Top this week",
    sub: "Most entries submitted since Monday",
    one: "entry",
    many: "entries",
    tip: () => "published since Monday",
    empty: "No entries yet this week. The board starts again every Monday at midnight, UK time.",
    load: (userId) => api.weekEntries(userId, ALL),
  },
  {
    key: "leaders",
    title: "Leaderboard",
    sub: "Most entries of all time",
    one: "entry",
    many: "entries",
    tip: () => "published in all",
    empty: "No entries yet.",
    load: (userId) => api.leadersTop(userId, ALL),
  },
];

/** How the Leaderboard reads once the database ranks members by Thanks, the site's points. */
const IN_THANKS: Partial<Board> = {
  sub: `All-time Thanks: ${HOW_EARNED}`,
  one: "Thanks",
  many: "Thanks",
  tip: () => `in all: ${HOW_EARNED}`,
  star: true,
  none: "Post on Sync, leave a comment or publish a phrase to get on this board",
};

/** A board's answer: its rows, null where the database does not have it yet (the board is left out), or failed. */
type Got = BoardTop | null | "failed";

/**
 * Top this week: a slim strip under Hot right now, four boards in turn. Each
 * board is one row of the top 25 that swipes and slides (rail.ts), with your
 * own place pinned at the end (lit in the row when you are in it). The strip
 * moves on to the next board by itself every few seconds, like the Hot strip
 * above it (turns.ts): the same dots (pick a board, the lit one filling as it
 * waits) and pause button, and a swipe across its head changes the board too.
 * It holds still while pointed at, while paused, with reduced motion, or opened
 * out ("See all" opens the board into a grid). A board the database does not
 * have yet is left out; with none, the strip is not shown at all.
 */
export function TopThisWeek({ userId }: { userId: string }) {
  const [all, setAll] = useState(false);
  const [got, setGot] = useState<Partial<Record<BoardKey, Got>>>({});
  const { attach, style: railStyle, edges, slide, goTo } = useRail<HTMLOListElement>();

  useEffect(() => {
    let live = true;
    for (const b of BOARDS) {
      b.load(userId)
        .then((v) => {
          if (live) setGot((g) => ({ ...g, [b.key]: v }));
        })
        .catch(() => {
          if (live) setGot((g) => ({ ...g, [b.key]: "failed" }));
        });
    }
    return () => {
      live = false;
    };
  }, [userId]);

  // the boards to show: any the database does not have yet are left out
  const boards = useMemo(
    () =>
      BOARDS.filter((b) => got[b.key] !== null).map((b) => {
        const v = got[b.key];
        return v && v !== "failed" && v.thanks ? { ...b, ...IN_THANKS } : b;
      }),
    [got],
  );
  const keys = useMemo(() => boards.map((b) => b.key), [boards]);
  const start = useCallback(() => goTo(0), [goTo]);
  // a swipe across the head (title and dots) changes the board; the row itself swipes its members
  const { on: at, leaving, still, stopped, reduce, tick, show, toggle, hold, swipe } = useTurns(keys, { held: all, onTurn: start });
  const board = boards.find((b) => b.key === at);

  // nothing yet, or no board the database has: nothing
  if (!board) return null;
  if (boards.every((b) => got[b.key] === undefined)) return null;
  const data = got[board.key];

  const failed = data === "failed";
  const rows = data && data !== "failed" ? data.rows : [];
  const me = data && data !== "failed" ? data.me : null;
  const meInRow = rows.some((r) => r.user_id === userId);
  const more = rows.length > FEW;
  const unit = (n: number) => (n === 1 ? board.one : board.many);

  return (
    <section className={s.week} aria-labelledby="week-title" aria-roledescription="carousel" {...hold}>
      <div className={s.weekHead} style={{ touchAction: "pan-y" }} {...swipe}>
        <h2 id="week-title" className={`${s.weekTitle} ${s.cycleTitle} ${leaving ? s.cycleOut : ""} m-0 flex flex-wrap items-baseline gap-x-3 gap-y-1`} aria-live={still ? "polite" : "off"}>
          <span className={`display ${s.sectTitle}`}>{board.title}</span>
          <span className="microcap text-ink-4">{board.sub}</span>
        </h2>
        {!all && boards.length > 1 && (
          <span className={s.weekDots} role="group" aria-label="Pick a board">
            {boards.map((b) => {
              const on = b.key === board.key;
              return (
                <button
                  key={b.key}
                  type="button"
                  onClick={() => {
                    if (!on) show(b.key);
                  }}
                  aria-pressed={on}
                  aria-label={`${b.title}: ${b.sub}`}
                  title={b.sub}
                  className={`${s.cycleDot} ${on ? s.cycleDotOn : ""}`}
                >
                  {on && !still && !leaving && <span key={`${b.key}-${tick}`} className={s.cycleBar} style={{ animationDuration: `${HOLD_MS}ms` }} />}
                </button>
              );
            })}
            {!reduce && (
              <button type="button" onClick={toggle} aria-pressed={stopped} aria-label={stopped ? "Play the boards" : "Pause the boards"} title={stopped ? "Play" : "Pause"} className={`${s.tab} ${s.tabSm} ml-1`}>
                {stopped ? "▶" : "❚❚"}
              </button>
            )}
          </span>
        )}
        {more && (
          <button type="button" onClick={() => setAll((v) => !v)} aria-expanded={all} className={`${s.tab} ${s.tabSm} flex-none`}>
            {all ? "Fewer" : "See all →"}
          </button>
        )}
      </div>
      <div className={`${s.cycle} ${leaving ? s.cycleOut : ""}`}>
        {failed ? (
          <p className="m-0 text-tiny text-ink-3">This board could not load. It will try again next time you open the Log.</p>
        ) : data === undefined ? (
          <p className="m-0 text-tiny text-ink-3">Counting…</p>
        ) : rows.length === 0 ? (
          <p className="m-0 text-tiny text-ink-3">{board.empty}</p>
        ) : (
          <div className={s.weekRow}>
            <div className={s.railWrap}>
              <ol key={board.key} ref={attach} style={railStyle} className={`${s.rail} ${s.weekList} ${all ? s.weekListAll : ""}`}>
                {rows.map((r, i) => {
                  const mine = r.user_id === userId;
                  const n = r.count.toLocaleString("en-GB");
                  return (
                    <li key={r.user_id} style={{ "--i": i } as CSSProperties} className={`${s.weekChip} ${mine ? s.weekMe : ""} ${r.rank === 1 ? s.weekFirst : ""}`}>
                      <span className={`${s.weekRank} font-mono`}>#{r.rank}</span>
                      <MemberLink id={r.user_id} name={mine ? "You" : r.display_name} avatar={r.avatar} size={20} />
                      <b className={`${s.weekCount} font-mono`} title={`${n} ${unit(r.count)} ${board.tip(mine ? "your" : `${r.display_name}’s`)}`}>
                        {board.star && STAR}
                        {n}
                      </b>
                    </li>
                  );
                })}
              </ol>
              {!all && <RailArrows edges={edges} slide={slide} label="board" />}
            </div>
            {/* your own place, pinned at the end when the row does not show you */}
            {!meInRow && (
              <span
                className={`${s.weekChip} ${s.weekMe} ${s.weekPinned}`}
                title={me?.rank ? `You are number ${me.rank} on this board` : me ? `Outside the top ${ALL}` : (board.none ?? `No ${board.many} for you on this board yet`)}
              >
                <span className={`${s.weekRank} font-mono`}>{me?.rank ? `#${me.rank}` : "–"}</span>
                <span>You</span>
                <b className={`${s.weekCount} font-mono`}>
                  {board.star && STAR}
                  {me ? me.count.toLocaleString("en-GB") : 0}
                </b>
              </span>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
