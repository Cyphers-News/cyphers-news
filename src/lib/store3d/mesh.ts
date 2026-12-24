import { ARCH, TAPE } from "./scene.ts";

/**
 * The arches and the tapes as triangles. Everything is made here from sizes
 * in metres: no model files are downloaded.
 */

type P2 = [number, number];

/** What each part of an arch is made of; the shader is given the number. */
export const PART = { pearl: 0, board: 1, lip: 2, tube: 3, back: 4 } as const;
/** An arch, in its own frame: position 3, normal 3, metres across and up 2, part 1. */
export const ARCH_STRIDE = 9;

/** The line of an arch `r` from its middle: up one side from `foot`, over the top and down the other, with the way out at each point. */
function outline(r: number, foot: number, steps = 40): { p: P2; n: P2 }[] {
  const out: { p: P2; n: P2 }[] = [{ p: [-r, foot], n: [-1, 0] }];
  for (let i = 0; i <= steps; i++) {
    const a = Math.PI - (i / steps) * Math.PI;
    out.push({ p: [Math.cos(a) * r, ARCH.spring + Math.sin(a) * r], n: [Math.cos(a), Math.sin(a)] });
  }
  out.push({ p: [r, foot], n: [1, 0] });
  return out;
}

export function archMesh(): { v: Float32Array; i: Uint16Array } {
  const v: number[] = [];
  const idx: number[] = [];
  const vert = (p: readonly number[], n: readonly number[], part: number, uv: P2 = [p[0], p[1]]) => v.push(...p, ...n, ...uv, part) / ARCH_STRIDE - 1;
  /** A strip between two lines of points. */
  const strip = (a: number[], b: number[]) => {
    for (let i = 0; i + 1 < a.length; i++) idx.push(a[i], b[i], b[i + 1], a[i], b[i + 1], a[i + 1]);
  };
  const quad = (p: number[][], n: number[], part: number, uv?: P2[]) => {
    const k = p.map((q, i) => vert(q, n, part, uv?.[i]));
    idx.push(k[0], k[1], k[2], k[0], k[2], k[3]);
  };
  /** A box, without the sides nobody sees. */
  const box = (u0: number, u1: number, v0: number, v1: number, w0: number, w1: number, part: number, sides: string) => {
    if (sides.includes("F")) quad([[u0, v0, w1], [u1, v0, w1], [u1, v1, w1], [u0, v1, w1]], [0, 0, 1], part);
    if (sides.includes("T")) quad([[u0, v1, w1], [u1, v1, w1], [u1, v1, w0], [u0, v1, w0]], [0, 1, 0], part, [[u0, w1], [u1, w1], [u1, w0], [u0, w0]]);
    if (sides.includes("B")) quad([[u0, v0, w0], [u1, v0, w0], [u1, v0, w1], [u0, v0, w1]], [0, -1, 0], part, [[u0, w0], [u1, w0], [u1, w1], [u0, w1]]);
    if (sides.includes("L")) quad([[u0, v0, w0], [u0, v0, w1], [u0, v1, w1], [u0, v1, w0]], [-1, 0, 0], part);
    if (sides.includes("R")) quad([[u1, v0, w1], [u1, v0, w0], [u1, v1, w0], [u1, v1, w1]], [1, 0, 0], part);
  };

  const { half, band, depth, spring, rows, front } = ARCH;
  const inner = half - band;
  const soft = 0.014;
  const O = outline(half, 0);
  const I = outline(inner, 0);
  /** One line of the frame, moved in or out from an outline, facing partly outwards and partly to the front. */
  const line = (from: typeof O, move: number, w: number, out: number, ahead: number) =>
    from.map(({ p, n }) => vert([p[0] + n[0] * move, p[1] + n[1] * move, w], [n[0] * out, n[1] * out, ahead], PART.pearl));
  // outside, a soft edge, the front, a soft edge, and the inside
  strip(line(O, 0, 0, 1, 0), line(O, 0, depth - soft, 1, 0));
  strip(line(O, 0, depth - soft, 1, 0), line(O, -soft, depth, 0, 1));
  strip(line(O, -soft, depth, 0, 1), line(I, soft, depth, 0, 1));
  strip(line(I, soft, depth, 0, 1), line(I, 0, depth - soft, -1, 0));
  strip(line(I, 0, depth - soft, -1, 0), line(I, 0, 0, -1, 0));

  // the back, dark, so covers and neon stand out from the sky behind it
  {
    const c = vert([0, spring, 0.03], [0, 0, 1], PART.back);
    const ring = I.map(({ p }) => vert([p[0], p[1], 0.03], [0, 0, 1], PART.back));
    for (let i = 0; i < ring.length; i++) idx.push(c, ring[i], ring[(i + 1) % ring.length]);
    const d = vert([0, spring, 0], [0, 0, -1], PART.pearl);
    const out = O.map(({ p }) => vert([p[0], p[1], 0], [0, 0, -1], PART.pearl));
    for (let i = 0; i < out.length; i++) idx.push(d, out[(i + 1) % out.length], out[i]);
  }

  // the foot under the first shelf, down into the cloud it stands on
  box(-inner, inner, 0, rows[0], 0.03, front, PART.pearl, "FT");

  // the shelves, each with a thin line of light along its front
  rows.forEach((base, i) => {
    if (i) box(-inner, inner, base - 0.022, base, 0.03, front, PART.board, "FTB");
    box(-inner + 0.004, inner - 0.004, base - 0.017, base - 0.005, front, front + 0.007, PART.lip, "FTB");
  });

  // the neon tube round the front of the frame
  {
    const r = 0.023;
    const mid = outline(inner + band / 2, 0.24, 56);
    const w = depth + 0.03;
    const sides = 12;
    let last: number[] | null = null;
    for (const { p, n } of mid) {
      const ring: number[] = [];
      for (let k = 0; k <= sides; k++) {
        const a = (k / sides) * Math.PI * 2;
        const q = [n[0] * Math.cos(a), n[1] * Math.cos(a), Math.sin(a)];
        ring.push(vert([p[0] + q[0] * r, p[1] + q[1] * r, w + q[2] * r], q, PART.tube));
      }
      if (last) strip(last, ring);
      last = ring;
    }
  }
  return { v: Float32Array.from(v), i: Uint16Array.from(idx) };
}

/** Where the neon name hangs in an arch: a plane as wide as the opening and half as tall, just off the back. Position 3, picture 2. */
export function nameMesh(): { v: Float32Array; i: Uint16Array } {
  const r = ARCH.half - ARCH.band;
  const y = ARCH.spring - 0.03;
  const w = 0.11;
  return { v: Float32Array.from([-r, y, w, 0, 1, r, y, w, 1, 1, r, y + r, w, 1, 0, -r, y + r, w, 0, 0]), i: Uint16Array.from([0, 1, 2, 0, 2, 3]) };
}

/** One tape on a shelf: position 3, normal 3, across-and-up 2, side 1 (0 front, 1 spine, 2 the rest). */
export function shelfTape(): { v: Float32Array; i: Uint16Array } {
  const { w, h, d } = TAPE;
  const v: number[] = [];
  const idx: number[] = [];
  const quad = (pts: number[][], n: number[], side: number) => {
    const b = v.length / 9;
    [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([u, t], k) => v.push(...pts[k], ...n, u, t, side));
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  const x = w / 2;
  const y = h / 2;
  const z = d / 2;
  quad([[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]], [0, 0, 1], 0);
  quad([[-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z]], [-1, 0, 0], 1);
  quad([[x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z]], [1, 0, 0], 2);
  quad([[-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]], [0, 1, 0], 2);
  quad([[-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z]], [0, -1, 0], 2);
  quad([[x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z]], [0, 0, -1], 2);
  return { v: Float32Array.from(v), i: Uint16Array.from(idx) };
}

/** What the case in your hand is made of, by surface. */
export const SURF = { wrap: 0, plastic: 1, board: 2 } as const;

/** The case, in metres, closed: the front cover faces +z and the spine is on the left. */
export const CASE = { tray: 0.034, lid: 0.026, spine: 0.004, wall: 0.0042, floor: 0.0032, bevel: 0.0024, round: 0.009 } as const;
/**
 * The television inside: one board in three leaves, on the tray, the spine and
 * the lid. They lie `deep` from the outside of each, so once the case is open
 * they are level, side by side, `across` from edge to edge.
 */
export const BOARD = { across: 2 * (TAPE.w - CASE.wall) + TAPE.d, high: TAPE.h - 2 * CASE.wall, deep: 0.0252 } as const;
/** Its picture, 16 to 9, a little `up` from the middle: the case's own buttons go under it. */
export const SCREEN = { w: 0.516, h: (0.516 * 9) / 16, up: 0.0092 } as const;

/** A rectangle with round corners, anticlockwise from the bottom left. `r` is [bottom left, bottom right, top right, top left]. */
function rounded(x0: number, y0: number, x1: number, y1: number, r: number[], steps = 7): P2[] {
  const c: [number, number, number, number][] = [
    [x0 + r[0], y0 + r[0], r[0], Math.PI],
    [x1 - r[1], y0 + r[1], r[1], Math.PI * 1.5],
    [x1 - r[2], y1 - r[2], r[2], 0],
    [x0 + r[3], y1 - r[3], r[3], Math.PI / 2],
  ];
  const out: P2[] = [];
  for (const [cx, cy, rad, a0] of c) for (let i = 0; i <= steps; i++) {
    const a = a0 + (i / steps) * (Math.PI / 2);
    out.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]);
  }
  return out;
}

/** The case and the television in it: position 3, normal 3, picture 2, part 1 (0 tray, 1 spine, 2 lid), surface 1. */
export const HELD_STRIDE = 10;
export function heldMesh(): { v: Float32Array; i: Uint16Array } {
  const v: number[] = [];
  const idx: number[] = [];
  const { w: W, h: H, d: D } = TAPE;
  const full = W + D + W;
  const vert = (p: number[], n: number[], uv: P2, part: number, surf: number) => v.push(...p, ...n, ...uv, part, surf) / HELD_STRIDE - 1;
  /** Where a point on the outside sits on the printed wrapper: back, spine, front from left to right. */
  const onFront = (x: number, y: number): P2 => [(W + D + x + W / 2) / full, 0.5 - y / H];
  const onBack = (x: number, y: number): P2 => [(W / 2 - x) / full, 0.5 - y / H];

  const fan = (pts: P2[], z: number, up: 1 | -1, uv: (x: number, y: number) => P2, part: number, surf: number) => {
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    const c = vert([cx, cy, z], [0, 0, up], uv(cx, cy), part, surf);
    const ring = pts.map((p) => vert([p[0], p[1], z], [0, 0, up], uv(p[0], p[1]), part, surf));
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      if (up > 0) idx.push(c, a, b);
      else idx.push(c, b, a);
    });
  };
  /** The way out from an outline at each of its points. */
  const outward = (pts: P2[]) =>
    pts.map((_, i) => {
      const a = pts[(i + pts.length - 1) % pts.length];
      const b = pts[(i + 1) % pts.length];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const l = Math.hypot(dx, dy) || 1;
      return [dy / l, -dx / l] as P2;
    });
  const ring = (a: P2[], za: number, na: number[][], b: P2[], zb: number, nb: number[][], flip: boolean, part: number, surf: number, uv: (x: number, y: number) => P2 = () => [0, 0]) => {
    const A = a.map((p, i) => vert([p[0], p[1], za], na[i], uv(p[0], p[1]), part, surf));
    const B = b.map((p, i) => vert([p[0], p[1], zb], nb[i], uv(p[0], p[1]), part, surf));
    A.forEach((p, i) => {
      const j = (i + 1) % A.length;
      if (flip) idx.push(p, A[j], B[j], p, B[j], B[i]);
      else idx.push(p, B[j], A[j], p, B[i], B[j]);
    });
  };

  /** Half a case: `out` is the way its outside faces. */
  const shell = (part: number, out: 1 | -1, deep: number) => {
    const { wall, floor, bevel, round, spine } = CASE;
    const x0 = -W / 2 + spine;
    const x1 = W / 2;
    const y1 = H / 2;
    const zO = (out * D) / 2;
    const zI = zO - out * deep;
    const o = rounded(x0, -y1, x1, y1, [0.0012, round, round, 0.0012]);
    const oi = rounded(x0, -y1 + bevel, x1 - bevel, y1 - bevel, [0.0004, round - bevel, round - bevel, 0.0004]);
    const inn = rounded(x0 + 0.0008, -y1 + wall, x1 - wall, y1 - wall, [0.001, round - wall + 0.001, round - wall + 0.001, 0.001]);
    const n = outward(o).map(([a, b]) => [a, b, 0]);
    const face = o.map(() => [0, 0, out]);
    const uv = out > 0 ? onFront : onBack;
    fan(oi, zO, out, uv, part, SURF.wrap);
    ring(oi, zO, face, o, zO - out * bevel, n, out < 0, part, SURF.plastic, uv);
    ring(o, zO - out * bevel, n, o, zI, n, out < 0, part, SURF.plastic);
    ring(o, zI, o.map(() => [0, 0, -out]), inn, zI, inn.map(() => [0, 0, -out]), out < 0, part, SURF.plastic);
    const nin = outward(inn).map(([a, b]) => [-a, -b, 0]);
    ring(inn, zI, nin, inn, zO - out * floor, nin, out < 0, part, SURF.plastic);
    fan(inn, zO - out * floor, -out as 1 | -1, () => [0, 0], part, SURF.plastic);
    // the thin bend that holds it to the spine: hidden while the case is shut, and no daylight between them when it is open
    const zb = zO - out * 0.0008;
    const bend = [[-W / 2 + 0.0006, -y1 + bevel, zb], [x0 + 0.002, -y1 + bevel, zb], [x0 + 0.002, y1 - bevel, zb], [-W / 2 + 0.0006, y1 - bevel, zb]].map((p) => vert(p, [0, 0, -out], [0, 0], part, SURF.plastic));
    idx.push(bend[0], bend[1], bend[2], bend[0], bend[2], bend[3]);
  };
  shell(0, -1, CASE.tray);
  shell(2, 1, CASE.lid);

  // the spine: a slab hinged to both halves, with the wrapper running over it and a little way round each edge
  {
    const x0 = -W / 2;
    const x1 = x0 + CASE.spine;
    const z = D / 2;
    // its top and bottom edges are worn round, the same as the halves' are
    const b = CASE.bevel;
    const y = H / 2 - b;
    const quad = (p: number[][], n: number[] | number[][], uv: P2[], surf: number) => {
      const a = p.map((q, k) => vert(q, (Array.isArray(n[0]) ? n[k] : n) as number[], uv[k], 1, surf));
      idx.push(a[0], a[1], a[2], a[0], a[2], a[3]);
    };
    const across = (zAt: number) => (W + zAt + D / 2) / full;
    const down = (yAt: number) => 0.5 - yAt / H;
    const none: P2[] = [[0, 0], [0, 0], [0, 0], [0, 0]];
    quad([[x0, -y, -z], [x0, -y, z], [x0, y, z], [x0, y, -z]], [-1, 0, 0], [[across(-z), down(-y)], [across(z), down(-y)], [across(z), down(y)], [across(-z), down(y)]], SURF.wrap);
    quad([[x0, -y, z], [x1, -y, z], [x1, y, z], [x0, y, z]], [0, 0, 1], [onFront(x0, -y), onFront(x1, -y), onFront(x1, y), onFront(x0, y)], SURF.wrap);
    quad([[x1, -y, -z], [x0, -y, -z], [x0, y, -z], [x1, y, -z]], [0, 0, -1], [onBack(x1, -y), onBack(x0, -y), onBack(x0, y), onBack(x1, y)], SURF.wrap);
    quad([[x1, -y, z], [x1, -y, -z], [x1, y, -z], [x1, y, z]], [1, 0, 0], none, SURF.plastic);
    for (const k of [1, -1]) {
      const [e, t] = [k * y, k * (y + b)];
      const up = [0, k, 0];
      const c = z - b;
      quad([[x0, e, -z], [x0, e, z], [x0 + b, t, c], [x0 + b, t, -c]], [[-1, 0, 0], [-1, 0, 0], up, up], none, SURF.plastic);
      quad([[x0, e, z], [x1, e, z], [x1, t, c], [x0 + b, t, c]], [[0, 0, 1], [0, 0, 1], up, up], none, SURF.plastic);
      quad([[x1, e, -z], [x0, e, -z], [x0 + b, t, -c], [x1, t, -c]], [[0, 0, -1], [0, 0, -1], up, up], none, SURF.plastic);
      quad([[x0 + b, t, c], [x1, t, c], [x1, t, -c], [x0 + b, t, -c]], up, none, SURF.plastic);
    }
  }

  // the television's leaves. Their picture is told by where a point lies on the open board: metres from its middle
  {
    const y = BOARD.high / 2;
    const edge = W / 2 - CASE.wall;
    const half = BOARD.across / 2;
    const leaf = (part: number, n: number[], p: number[][], across: number[]) => {
      const k = p.map((q, i) => vert(q, n, [across[i], q[1]], part, SURF.board));
      idx.push(k[0], k[1], k[2], k[0], k[2], k[3]);
    };
    const tray = BOARD.deep - D / 2;
    leaf(0, [0, 0, 1], [[-W / 2, -y, tray], [edge, -y, tray], [edge, y, tray], [-W / 2, y, tray]], [D / 2, half, half, D / 2]);
    const spine = BOARD.deep - W / 2;
    leaf(1, [1, 0, 0], [[spine, -y, D / 2], [spine, -y, -D / 2], [spine, y, -D / 2], [spine, y, D / 2]], [-D / 2, D / 2, D / 2, -D / 2]);
    leaf(2, [0, 0, -1], [[edge, -y, -tray], [-W / 2, -y, -tray], [-W / 2, y, -tray], [edge, y, -tray]], [-half, -D / 2, -D / 2, -half]);
  }
  return { v: Float32Array.from(v), i: Uint16Array.from(idx) };
}

/** The printed sheet before it is folded round the case: how far along (0 to 1) and up (0 to 1). The shader bends it. */
export function sheetMesh(cols = 96): { v: Float32Array; i: Uint16Array } {
  const v: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= cols; i++) v.push(i / cols, 0, i / cols, 1);
  for (let i = 0; i < cols; i++) idx.push(i * 2, i * 2 + 2, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 1);
  return { v: Float32Array.from(v), i: Uint16Array.from(idx) };
}

