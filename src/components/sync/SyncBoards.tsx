"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { phrases as api } from "@/lib/community/api";
import { boardBy, type Standing } from "@/lib/community/standings";
import type { LeaderRow } from "@/lib/community/types";
import { earnedNow, onEarned } from "@/lib/social/earned";
import { MemberLink } from "@/components/community/ui";
import { useRail } from "@/components/legion/rail";
import { HOLD_MS, useTurns } from "@/components/legion/turns";
import s from "./boards.module.css";

type Board = { key: Standing; title: string; sub: string; one: string; many: string; empty: string };
/** In the order they come round: the posters and commenters first, everybody's Thanks last. */
const BOARDS: Board[] = [
  { key: "posts", title: "Top posters", sub: "Posts and stories that earned Thanks", one: "post or story", many: "posts and stories", empty: "No posts yet. The first one gets ⭐ 100." },
  { key: "comments", title: "Top commenters", sub: "Comments that earned Thanks", one: "comment", many: "comments", empty: "No comments yet. The first one gets ⭐ 50." },
  { key: "entries", title: "Top entries", sub: "Phrases published in the Log", one: "entry", many: "entries", empty: "No entries yet. Publish a phrase in the Log to be the first." },
  { key: "thanks", title: "Most Thanks", sub: "The most Thanks in all", one: "Thanks", many: "Thanks", empty: "Nobody is on the board yet. The first post gets ⭐ 100." },
];
const KEYS = BOARDS.map((b) => b.key);
/** How many the strip on a narrow page slides through, and how many the card beside the feed has room for. */
const TOP = 25;
const ROWS = 5;

/**
 * The leaderboards on Sync, one at a time: the top posters, the top
 * commenters, the top entries, then everybody's Thanks. A
 * card over the people you may know, five places high with your own among
 * them; on a narrow page a strip over the feed, whose row slides. It
 * swipes, has a dot for each board and a pause, and moves on by itself
 * (turns.ts). It counts again when you earn something.
 */
export function SyncBoards({ userId }: { userId: string }) {
  const [rows, setRows] = useState<LeaderRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [round, setRound] = useState(0);
  const again = useCallback(() => setRound((n) => n + 1), []);
  useEffect(() => {
    let live = true;
    api
      .standings()
      .then((all) => {
        if (!live) return;
        setRows(all);
        setFailed(false);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [round]);
  useEffect(() => onEarned(() => earnedNow() && again()), [again]);

  const { attach, style: rail, goTo, pages } = useRail<HTMLOListElement>();
  const start = useCallback(() => goTo(0), [goTo]);
  const { on, leaving, still, stopped, reduce, tick, show, toggle, hold, swipe } = useTurns(KEYS, { onTurn: start });
  const board = BOARDS.find((b) => b.key === on) ?? BOARDS[0];

  const { rows: top, me } = boardBy(rows ?? [], board.key, userId, TOP);
  const place = top.findIndex((r) => r.user_id === userId);
  // your own place stands under the others when you are not among them: in the card under four, in the strip after its last
  const under = rows !== null && top.length > 0 && (place < 0 || place >= ROWS);
  const said = (n: number) => `${n.toLocaleString("en-GB")} ${n === 1 ? board.one : board.many}`;
  const count = (n: number) => (
    <b className={s.count} title={said(n)}>
      {board.key === "thanks" && <span aria-hidden="true">⭐ </span>}
      {n.toLocaleString("en-GB")}
      <span className="sr-only"> {n === 1 ? board.one : board.many}</span>
    </b>
  );

  return (
    <section className={s.board} aria-labelledby="sync-board" aria-roledescription="carousel" {...hold}>
      <div className={s.head} {...swipe}>
        <h2 id="sync-board" className={`${s.title} ${s.turn} ${leaving ? s.leaving : ""}`} title={board.sub} aria-live={still ? "polite" : "off"}>
          {board.title}
        </h2>
        <span className={s.dots} role="group" aria-label="Pick a board">
          {BOARDS.map((b) => {
            const lit = b.key === board.key;
            return (
              <button key={b.key} type="button" onClick={() => !lit && show(b.key)} aria-pressed={lit} aria-label={b.title} title={b.title} className={`${s.dot} ${lit ? s.dotOn : ""}`}>
                <span>{lit && !still && !leaving && <i key={tick} style={{ animationDuration: `${HOLD_MS}ms` }} />}</span>
              </button>
            );
          })}
          {!reduce && (
            <button type="button" onClick={toggle} aria-pressed={stopped} aria-label={stopped ? "Play the boards" : "Pause the boards"} title={stopped ? "Play" : "Pause"} className={s.pause}>
              <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true" fill="currentColor">
                {stopped ? <path d="M3 1.5v9l7-4.5z" /> : <path d="M2.5 1.5h2.4v9H2.5zM7.1 1.5h2.4v9H7.1z" />}
              </svg>
            </button>
          )}
        </span>
      </div>
      <p className={`${s.sub} ${s.turn} ${leaving ? s.leaving : ""}`}>{board.sub}</p>
      {/* a row that slides is swiped along; one that does not is swiped to the next board */}
      <div className={`${s.body} ${s.turn} ${leaving ? s.leaving : ""}`} onDragStart={(e) => e.preventDefault()} {...(pages > 1 && top.length > 0 ? {} : swipe)}>
        {failed && rows === null ? (
          <p className={s.say}>
            The board did not come.{" "}
            <button type="button" onClick={again} className={s.again}>
              Try again
            </button>
          </p>
        ) : rows === null ? (
          <p className={s.say}>Counting…</p>
        ) : top.length === 0 ? (
          <p className={s.say}>{board.empty}</p>
        ) : (
          <ol key={board.key} ref={attach} style={pages > 1 ? rail : { ...rail, touchAction: "pan-y" }} className={`${s.rows} ${under ? s.fewer : ""}`}>
            {top.map((r, i) => {
              const mine = r.user_id === userId;
              return (
                <li key={r.user_id} style={{ "--share": r.count / top[0].count, "--i": Math.min(i, 8) } as CSSProperties} className={`${s.row} ${mine ? s.mine : ""}`}>
                  <span className={s.place}>{r.rank}</span>
                  <MemberLink id={r.user_id} name={mine ? "You" : r.display_name} avatar={r.avatar} size={22} />
                  {count(r.count)}
                </li>
              );
            })}
          </ol>
        )}
        {under && (
          <p className={`${s.row} ${s.mine} ${place < 0 ? "" : s.inRow}`} title={me ? undefined : `No ${board.many} of yours have counted yet`}>
            <span className={s.place}>{me?.rank ?? "–"}</span>
            <span>You</span>
            {count(me?.count ?? 0)}
          </p>
        )}
      </div>
      <Link href={`/log?tab=leaderboard${board.key === "thanks" ? "" : `&rank=${board.key}`}` as never} className={s.full}>
        Full leaderboard →
      </Link>
    </section>
  );
}
