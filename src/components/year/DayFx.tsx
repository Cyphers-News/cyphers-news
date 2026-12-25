import type { CSSProperties, ReactNode } from "react";
import type { DayFx as Kind } from "@/lib/year/fx";
import type { DayArt } from "@/lib/year/items";
import { litOf } from "@/lib/year/look";
import { Bat, FxArt, Sun } from "./FxArt";
import styles from "./fx.module.css";

/*
 * A little celebration over a day (confetti on a birthday,
 * hearts on a date, and one for streams, holidays and the rest).
 * Decoration only: hidden from screen readers, never in the way of a press,
 * all of it css. Each has a small drawing in the corner, and something that
 * moves behind the words; still (the switch in Colours, or a device that
 * asks for less motion), the drawing stands there by itself.
 */

/*
 * Where each piece travels (a share of the day's width), and how far into its
 * turn it is when the day appears: scattered, but the same every time. Two
 * lanes each, both clear of the date, which stands at the left of a computer's
 * square and in the middle of a phone's or a tablet's; the css picks one by the
 * screen. `side` is the way in towards the middle.
 */
const WIDE = [36, 72, 54, 93, 45, 80, 63, 87];
const NARROW = [3, 80, 15, 90, 9, 74, 84, 20];
const AHEAD = [0.1, 0.9, 0.35, 0.52, 0.7, 0.22, 0.62, 0.02];
const at = (i: number) => ({ "--i": i, "--wide": `${WIDE[i]}%`, "--narrow": `${NARROW[i]}%`, "--side": NARROW[i] < 50 ? 1 : -1, "--d": AHEAD[i] }) as CSSProperties;
const several = (n: number, piece: (i: number) => ReactNode) => Array.from({ length: n }, (_, i) => piece(i));

/** What moves behind a day's words, for each kind. */
const MOVES: Record<Kind, () => ReactNode> = {
  birthday: () => several(8, (i) => <i key={i} data-k="flake" style={at(i)} />),
  date: () =>
    several(5, (i) => (
      <i key={i} data-k="rise" style={at(i)}><FxArt kind="date" /></i>
    )),
  stream: () => null,
  holiday: () => (
    <i data-k="flight">
      <b />
      <FxArt kind="holiday" />
    </i>
  ),
  // streaks going up, and glints between them
  launch: () => several(8, (i) => <i key={i} data-k={i % 2 ? "glint" : "spark"} style={at(i)} />),
  party: () => several(5, (i) => <i key={i} data-k="spot" style={at(i)} />),
  gig: () =>
    several(5, (i) => (
      <i key={i} data-k="rise" style={at(i)}><FxArt kind="gig" /></i>
    )),
  deadline: () => null,
  snow: () =>
    several(8, (i) => (
      <i key={i} data-k="snow" style={at(i)}>{i % 3 === 0 && <FxArt kind="snow" />}</i>
    )),
  fireworks: () =>
    several(3, (i) => (
      <i key={i} data-k="burst" style={at(i)}><FxArt kind="fireworks" /></i>
    )),
  hearts: () =>
    several(5, (i) => (
      <i key={i} data-k="rise" style={at(i)}><FxArt kind="hearts" /></i>
    )),
  shamrocks: () =>
    several(5, (i) => (
      <i key={i} data-k="leaf" style={at(i)}><FxArt kind="shamrocks" /></i>
    )),
  spooks: () =>
    several(3, (i) => (
      <i key={i} data-k="bat" style={at(i)}><Bat /></i>
    )),
  easter: () =>
    several(3, (i) => (
      <i key={i} data-k="egg" style={at(i)}><FxArt kind="easter" /></i>
    )),
};

/** The corner's drawing while things move: a dot sending out rings, a turning sun, a ring running down; the rest are the drawing itself. */
function Corner({ kind }: { kind: Kind }) {
  if (kind === "stream")
    return (
      <>
        <b data-ring style={at(0)} />
        <b data-ring style={at(1)} />
        <b data-ring style={at(2)} />
        {/* drawn, not a box: at a phone's size a box lands on whole pixels, off the middle of its rings and oval */}
        <svg viewBox="0 0 24 24" fill="currentColor">
          <circle cx="12" cy="12" r="4.6" />
        </svg>
      </>
    );
  if (kind === "holiday") return <Sun rays={styles.rays} />;
  if (kind === "deadline")
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6">
        <circle cx="12" cy="12" r="9.3" opacity=".28" />
        <circle cx="12" cy="12" r="9.3" pathLength="100" strokeDasharray="100" strokeLinecap="round" transform="rotate(-90 12 12)" className={styles.runsDown} />
        <path d="M12 12V6.6" strokeLinecap="round" className={styles.hand} />
      </svg>
    );
  return <FxArt kind={kind} />;
}

/** The animations of one day, on its square or behind the head of its panel. `glass`: the square has several colours, so the drawing stands on a dark disc; `numbered`: its personal day number is shown at its foot. */
export function DayFx({ art, still, glass, numbered, where = "cell" }: { art: DayArt[]; still: boolean; glass?: boolean; numbered?: boolean; where?: "cell" | "head" }) {
  if (art.length === 0) return null;
  return (
    <span className={styles.fx} data-where={where} data-glass={glass || undefined} data-numbered={numbered || undefined} data-still={still || undefined} aria-hidden="true">
      {art.map((a, n) => (
        <span key={a.kind} className={styles.one} data-kind={a.kind} style={{ "--lit": litOf(a.colour), "--n": n } as CSSProperties}>
          {!still && MOVES[a.kind]()}
          <span className={styles.corner}>{still ? <FxArt kind={a.kind} /> : <Corner kind={a.kind} />}</span>
        </span>
      ))}
    </span>
  );
}

/**
 * The same on a note over several days: its drawing travels the length of
 * the bar, behind the words. A bar that runs over a week's end is drawn in
 * two or three pieces; `from` and `to` are the stretch of the whole this
 * piece is (0 to 1), so what leaves one piece comes in on the next.
 */
export function BarFx({ kind, still, days, from, to }: { kind: Kind; still: boolean; days: number; from: number; to: number }) {
  const part = to - from;
  const place = (g: number) => `${(((g - from) / part) * 100).toFixed(2)}%`;
  if (still)
    return to < 1 ? null : (
      <span className={styles.run} data-still="" aria-hidden="true">
        <FxArt kind={kind} />
      </span>
    );
  return (
    <span className={styles.run} data-kind={kind} aria-hidden="true" style={{ "--from": place(-0.06), "--to": place(1.02), "--t": `${Math.min(18, 5 + days * 1.1).toFixed(1)}s` } as CSSProperties}>
      <i>
        <b />
        <FxArt kind={kind} />
      </i>
    </span>
  );
}
