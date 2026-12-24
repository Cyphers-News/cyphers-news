import { DECADES, PLACES } from "../movies/rows.ts";

/**
 * The video shop's plan, in metres: a ring of arches standing on still
 * water, up among the clouds. Nothing here touches the screen: mesh.ts turns
 * it into shapes and engine.ts takes you round it.
 *
 * There is an arch for each decade, the oldest on the left and later as you
 * turn to the right, then one for the new releases and one for what members
 * have just brought in. In a decade's arch each shelf is for one type of
 * film, or for two or three small ones that sit well together; which ones
 * follows from the films (movies/rows.ts), so it is not in the plan.
 *
 * You arrive near the middle and look along -z, at the eighties. Every arch
 * is the same and faces the middle, so there are no aisles: whatever you
 * turn to stands in front of you, with open sky between one arch and the
 * next, and nothing but sky behind you.
 */

export type V3 = readonly [number, number, number];
export type Rect = { x: number; y: number; w: number; h: number };

/** A tape, about twice the size of a real one so its cover reads from the middle of the ring. */
export const TAPE = { w: 0.24, h: 0.39, d: 0.06 } as const;

/** How far the arches' fronts are from the middle, the turn from one to the next, and how far out you can go. */
export const RING = { r: 8.3, turn: (25 * Math.PI) / 180, reach: 6.5 } as const;

/** One arch, seen from in front: half its width, how thick and how deep its frame is, where the curve starts, and the shelves inside. */
export const ARCH = { half: 1.07, band: 0.12, depth: 0.38, spring: 2.45, rows: [0.5, 0.98, 1.46, 1.94], cols: PLACES.across, pitch: 0.3, front: 0.315 } as const;
export const ARCH_TOP = ARCH.spring + ARCH.half;
/**
 * The board with a shelf's name on it: how tall, how far its top is under the
 * tapes' feet, and how far out it stands. It is on the edge itself, with the
 * line of light running into it from both sides, so that the name goes with
 * the tapes over it and not with the ones on the shelf below.
 */
export const EDGE = { h: 0.076, under: 0.001, out: ARCH.front + 0.01 } as const;

export type Tone = "lime" | "red" | "white";
/** A neon name: the words as they are broken over the lines of the sign, and the colour of the tube. */
export type SignSpec = { id: string; text: string; lines: string[]; tone: Tone };

/** A decade, what members have just brought in, or the new releases. */
export type BayKind = "decade" | "in" | "new";
/**
 * An arch and the tapes in it. It has a frame of its own: u to the right as
 * you look at it, v up, w out towards you, from the middle of its back, on
 * the water. `yaw` turns that frame onto the plan, and is also the way you
 * look to face the arch.
 */
export type Bay = {
  id: string;
  sign: string;
  kind: BayKind;
  tone: Tone;
  yaw: number;
  o: V3;
  width: number;
  rows: number;
  cols: number;
  slots: number[];
  /** Its places, counted from the bottom left, in the order they are left empty when one list of films fills the whole arch and there are fewer of them than places. */
  gaps: number[];
};

export type Slot = {
  bay: number;
  row: number;
  col: number;
  /** The middle of the tape, in the arch's own frame and on the plan. */
  in: V3;
  at: V3;
};

/** A cloud near enough to drift past: where its middle is, how big, which of the painted ones, and how it moves. */
export type Puff = { at: V3; w: number; h: number; cell: number; flip: boolean; sway: number; phase: number; solid: number };

/** A small cloud raining the site's green code: `at` is under its middle, at the height the rain leaves it. */
export type Shower = { at: V3; w: number };

export type Scene = { bays: Bay[]; slots: Slot[]; signs: SignSpec[]; puffs: Puff[]; showers: Shower[]; big: { at: V3; w: number; h: number } };

/** The ring from left to right: the decades in order, and past the last of them what is newest. */
const PLAN: { id: string; lines: string[]; kind: BayKind; tone: Tone }[] = [
  ...DECADES.map((d) => ({ id: d.id, lines: d.lines, kind: "decade" as const, tone: "lime" as const })),
  { id: "new", lines: ["New", "releases"], kind: "new", tone: "red" },
  { id: "just-in", lines: ["Just in"], kind: "in", tone: "red" },
];
/** Straight ahead as you arrive: the video shop's own decade, and the fullest arch there is. */
const AHEAD = PLAN.findIndex((p) => p.id === "1980s");

/** From an arch's own frame onto the plan. */
export function toWorld(b: Pick<Bay, "o" | "yaw">, u: number, v: number, w: number): V3 {
  const c = Math.cos(b.yaw);
  const s = Math.sin(b.yaw);
  return [b.o[0] + u * c + w * s, b.o[1] + v, b.o[2] - u * s + w * c];
}
/** From the plan into an arch's own frame; `way` for a direction rather than a place. */
export function toLocal(b: Pick<Bay, "o" | "yaw">, p: readonly number[], way = false): [number, number, number] {
  const c = Math.cos(b.yaw);
  const s = Math.sin(b.yaw);
  const x = p[0] - (way ? 0 : b.o[0]);
  const y = p[1] - (way ? 0 : b.o[1]);
  const z = p[2] - (way ? 0 : b.o[2]);
  return [x * c - z * s, y, x * s + z * c];
}

/** The same numbers every time, so the clouds are where they were. */
function numbers(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Of all the empty places, how many fall to each shelf, the bottom one first: the fewest at eye level. */
const BARE = [0.34, 0.21, 0.15, 0.3];

/** An arch's places in the order they are left empty: here and there, not three side by side nor a hole two high and two wide while it can be helped. */
function gapsOf(rows: number, cols: number, next: () => number): number[] {
  const out: number[] = [];
  const used = Array.from({ length: rows }, () => 0);
  const empty = (row: number, col: number) => col >= 0 && col < cols && out.includes(row * cols + col);
  while (out.length < rows * cols) {
    // the shelf furthest behind its share
    const behind = (r: number) => (used[r] < cols ? BARE[r] * (out.length + 1) - used[r] : -Infinity);
    const row = used.map((_, r) => r).reduce((a, b) => (behind(b) > behind(a) ? b : a));
    let col = -1;
    let least = Infinity;
    for (let c = 0; c < cols; c++) {
      if (empty(row, c)) continue;
      const [l, r] = [empty(row, c - 1), empty(row, c + 1)];
      const three = (l && r) || (l && empty(row, c - 2)) || (r && empty(row, c + 2));
      const hole = [-1, 1].some((up) => empty(row + up, c) && ((l && empty(row + up, c - 1)) || (r && empty(row + up, c + 1))));
      const cost = next() * 1.5 + (l || r ? 0.8 : 0) + (three ? 4 : 0) + (hole ? 3 : 0);
      if (cost < least) [least, col] = [cost, c];
    }
    out.push(row * cols + col);
    used[row]++;
  }
  return out;
}

/** Lays the shop out. The same answer every time. */
export function buildScene(): Scene {
  const bays: Bay[] = [];
  const slots: Slot[] = [];
  const signs: SignSpec[] = [];
  const puffs: Puff[] = [];
  const next = numbers(369);

  PLAN.forEach((p, i) => {
    const round = (i - AHEAD) * RING.turn;
    const back = RING.r + ARCH.depth;
    const text = p.lines.join(" ");
    const bay: Bay = {
      id: p.id,
      sign: text,
      kind: p.kind,
      tone: p.tone,
      yaw: -round,
      o: [Math.sin(round) * back, 0, -Math.cos(round) * back],
      width: ARCH.cols * ARCH.pitch,
      rows: ARCH.rows.length,
      cols: ARCH.cols,
      slots: [],
      gaps: gapsOf(ARCH.rows.length, ARCH.cols, numbers(1988 + i)),
    };
    ARCH.rows.forEach((base, row) => {
      for (let col = 0; col < ARCH.cols; col++) {
        const at: V3 = [(col - (ARCH.cols - 1) / 2) * ARCH.pitch, base + TAPE.h / 2, ARCH.front - 0.014 - TAPE.d / 2];
        bay.slots.push(slots.length);
        slots.push({ bay: i, row, col, in: at, at: toWorld(bay, ...at) });
      }
    });
    bays.push(bay);
    signs.push({ id: p.id, text, lines: p.lines, tone: p.tone });

    // the cloud it stands on: two cushions in front, one at each side, a bank behind
    const on = (u: number, w: number, wide: number, tall: number, sink: number, cell: number, solid = 1) =>
      puffs.push({ at: toWorld(bay, u, tall * (0.5 - sink), w), w: wide, h: tall, cell, flip: next() < 0.5, sway: 0.03, phase: next() * 6.28, solid });
    on(-0.62 + next() * 0.2, 0.66, 2.3 + next() * 0.4, 0.78, 0.2, i % 2, 1);
    on(0.6 + next() * 0.2, 0.78, 2.1 + next() * 0.4, 0.66, 0.2, (i + 1) % 2, 1);
    on(-1.45, 0.1, 1.9 + next() * 0.4, 0.92, 0.18, 2 + (i % 2), 1);
    on(1.5, 0.05, 2.1 + next() * 0.4, 1.0, 0.18, 3 - (i % 2), 1);
    on(0.1, -0.9, 4.4, 1.7, 0.2, (i % 2) + 2, 1);
  });

  // clouds passing by, well clear of the arches: near and small, far and large
  for (let k = 0; k < 15; k++) {
    const round = (k / 15) * Math.PI * 2 + next() * 0.3;
    const far = 13 + next() * 15;
    const wide = 3 + next() * 5;
    puffs.push({ at: [Math.sin(round) * far, 3.2 + next() * 6.5 + far * 0.12, -Math.cos(round) * far], w: wide, h: wide * 0.5, cell: 2 + Math.floor(next() * 4), flip: next() < 0.5, sway: 0.9 + next() * 0.9, phase: next() * 6.28, solid: 0.95 });
  }
  // and a low bank out on the water, so the far edge is cloud and never a line
  for (let k = 0; k < 26; k++) {
    const round = (k / 26) * Math.PI * 2 + next() * 0.16;
    const far = 24 + next() * 20;
    const wide = 11 + next() * 9;
    const tall = wide * 0.36;
    puffs.push({ at: [Math.sin(round) * far, tall * 0.3, -Math.cos(round) * far], w: wide, h: tall, cell: Math.floor(next() * 4), flip: next() < 0.5, sway: 0.7, phase: next() * 6.28, solid: 0.9 });
  }

  // two of them have the site's own weather, in front of a gap between arches: one in the first view, one round to the right
  const showers: Shower[] = [-0.5, 3.62].map((k) => {
    const round = k * RING.turn;
    const far = RING.r - 0.75;
    const [x, z] = [Math.sin(round) * far, -Math.cos(round) * far];
    puffs.push({ at: [x, 3.16, z], w: 1.9, h: 0.95, cell: 2, flip: k > 0, sway: 0, phase: 0, solid: 1 });
    return { at: [x, 2.98, z], w: 1.12 };
  });

  return { bays, slots, signs, puffs, showers, big: { at: [0, 5.55, -11.6], w: 8.2, h: (8.2 * 408) / 1400 } };
}
