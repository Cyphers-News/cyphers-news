// Paints the sky over the video store: public/movies/sky.webp (all the clouds round you) and puffs.webp (six
// single clouds), and the copies half their size that phones are sent. Nothing in them is anybody's photograph.
//
//   node scripts/movies/clouds.ts                       all four, in about two minutes
//   node scripts/movies/clouds.ts --look=DIR            the same into DIR, with pictures for looking at
//   node scripts/movies/clouds.ts --look=DIR --scale=0.25   the same, small and quick
//   ... --only=sky                                      only one of the two (sky or puffs)
//   ... --window=30,75,-2,38                            only this piece of the sky (azimuths, elevations)
//
// How a cloud is made, in the order of this file:
//   1. LOOK      the numbers that change how it looks
//   2. chance    own seeded random numbers, so the same input always gives the same picture
//   3. tiles     two blocks of 3D noise: round bumps (cauliflower) and wisps
//   4. growing   big balls stacked into towers, smaller balls budding on them, still smaller ones on those
//   5. baking    the balls melted into one solid with a flat base, on a 3D grid of distances
//   6. light     on a coarser grid: how deep each place lies from the sun, how much sky, side and ground it
//                sees, and how the sunlight that has bounced many times spreads through the cloud
//   7. marching  one look through the clouds, step by step, adding up the light on the way
//   8. layout    which clouds stand where
//   9. crew      the worker threads
//  10. saving    colour carried out under the see-through parts, WebP
//  11. views     ordinary camera pictures made from the saved files

import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { statSync } from "node:fs";
import sharp, { type OverlayOptions } from "sharp";

/** Where the pictures go: the site's own, or a folder of your choice. */
let into = join(dirname(fileURLToPath(import.meta.url)), "../../public/movies");

// ------------------------------------------------------------------------------------------------ 1. LOOK

const LOOK = {
  sunAz: -38,
  sunEl: 27,
  // light, linear, before the /1.5 of the file
  sun: [1.0, 0.985, 0.955],
  skyUp: [0.42, 0.55, 0.72],
  skySide: [0.55, 0.655, 0.76],
  ground: [0.43, 0.52, 0.61],
  haze: [0.86, 0.93, 0.98],
  air: [0.74, 0.865, 0.965],
  airDepth: 52000, // metres after which about 63% of a cloud has gone into the air colour

  first: 0.56, // sunlight bounced once: crisp, strongest round the sun
  second: 0.66, // bounced a few times: gives the bulges their modelling
  many: 0.16, // bounced many times: the soft glow that creeps round corners
  ambient: 1.26,
  crease: 0.45, // how much darker a crease is than a bulge, in the light of the sky
  model: 0.40, // and in the light of the sun
  cave: 0.16, // how much of that comes from the hollows between the bulges (the rest: from facing up or down)
  second_k: 0.45, // how much less the cloud holds back the light of the second kind

  sharp: 0.7, // sharpening of the finished picture, 0 = none

  // shape: how far the bumps stand out, in pixels
  wideBump: 4.6, // bumps 34 pixels wide
  midBump: 3.8, // 13 pixels wide
  fineBump: 2.6, // 8 and 3 pixels wide
};

// ------------------------------------------------------------------------------------------------ 2. chance

type Rnd = () => number;
function rng(seed: number): Rnd {
  let a = (seed * 0x9e3779b1) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash(x: number, y: number, z: number, s: number): number {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(z, 0x9e3779b1) ^ Math.imul(s, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
}
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const RAD = Math.PI / 180;

// ------------------------------------------------------------------------------------------------ 3. tiles

const TN = 128; // cells of a tile along one side; it repeats
const TS = TN + 1; // one more, so that "the next one" never has to wrap round
const TSS = TS * TS;
let BUMPS = new Uint8Array(0);
let WISPS = new Uint8Array(0);
let BENDS = new Uint8Array(0);

/** Round bumps of three sizes, pressed against each other: 8, 16 and 32 along the tile. */
function fillBumps(out: Uint8Array, z0: number, z1: number) {
  const sizes = [8, 16, 32];
  const share = [0.6, 0.27, 0.13];
  const pts = sizes.map((n, s) => {
    const p = new Float32Array(n * n * n * 3);
    for (let z = 0, i = 0; z < n; z++)
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++, i += 3) {
          p[i] = (hash(x, y, z, 11 + s) & 0xffff) / 0xffff;
          p[i + 1] = (hash(x, y, z, 31 + s) & 0xffff) / 0xffff;
          p[i + 2] = (hash(x, y, z, 51 + s) & 0xffff) / 0xffff;
        }
    return p;
  });
  for (let z = z0; z < z1; z++)
    for (let y = 0; y < TN; y++)
      for (let x = 0; x < TN; x++) {
        let v = 0;
        for (let s = 0; s < 3; s++) {
          const n = sizes[s], m = n - 1, p = pts[s], k = n / TN;
          const px = x * k, py = y * k, pz = z * k;
          const cx = Math.floor(px), cy = Math.floor(py), cz = Math.floor(pz);
          let best = 9;
          for (let dz = -1; dz <= 1; dz++)
            for (let dy = -1; dy <= 1; dy++)
              for (let dx = -1; dx <= 1; dx++) {
                const ax = cx + dx, ay = cy + dy, az = cz + dz;
                const i = ((az & m) * n * n + (ay & m) * n + (ax & m)) * 3;
                const ex = ax + p[i] - px, ey = ay + p[i + 1] - py, ez = az + p[i + 2] - pz;
                const d = ex * ex + ey * ey + ez * ez;
                if (d < best) best = d;
              }
          v += share[s] * clamp(1 - best * 0.95, 0, 1);
        }
        out[z * TSS + y * TS + x] = Math.round(clamp(v, 0, 1) * 255);
      }
}

/** Ordinary soft noise: of four sizes for wisps and tears, of the two widest only for gentle bending. */
function fillWisps(out: Uint8Array, z0: number, z1: number, sizes: number, less: number) {
  const G = [1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0, 1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1, 0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1];
  const f = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  for (let z = z0; z < z1; z++)
    for (let y = 0; y < TN; y++)
      for (let x = 0; x < TN; x++) {
        let v = 0, amp = 0.56;
        for (let s = 0, n = 4; s < sizes; s++, n *= 2, amp *= less) {
          const k = n / TN, m = n - 1;
          const px = x * k, py = y * k, pz = z * k;
          const ix = Math.floor(px), iy = Math.floor(py), iz = Math.floor(pz);
          const fx = px - ix, fy = py - iy, fz = pz - iz;
          const g = (cx: number, cy: number, cz: number) => {
            const h = (hash((ix + cx) & m, (iy + cy) & m, (iz + cz) & m, 71 + s) % 12) * 3;
            return G[h] * (fx - cx) + G[h + 1] * (fy - cy) + G[h + 2] * (fz - cz);
          };
          const u = f(fx), w = f(fy), q = f(fz);
          const a = mix(mix(g(0, 0, 0), g(1, 0, 0), u), mix(g(0, 1, 0), g(1, 1, 0), u), w);
          const b = mix(mix(g(0, 0, 1), g(1, 0, 1), u), mix(g(0, 1, 1), g(1, 1, 1), u), w);
          v += amp * mix(a, b, q);
        }
        out[z * TSS + y * TS + x] = Math.round(clamp(0.5 + v * 0.95, 0, 1) * 255);
      }
}

/** Fills the extra layers with copies of the first ones. */
function closeTile(t: Uint8Array) {
  for (let z = 0; z < TS; z++)
    for (let y = 0; y < TS; y++)
      for (let x = 0; x < TS; x++)
        if (x === TN || y === TN || z === TN) t[z * TSS + y * TS + x] = t[(z & 127) * TSS + (y & 127) * TS + (x & 127)];
}

/** Reads a tile between its cells. The coordinates must be above zero. */
function tile(t: Uint8Array, x: number, y: number, z: number): number {
  const x0 = x | 0, y0 = y | 0, z0 = z | 0;
  const fx = x - x0, fy = y - y0, fz = z - z0;
  const i = (z0 & 127) * TSS + (y0 & 127) * TS + (x0 & 127);
  const a = t[i], b = t[i + 1], c = t[i + TS], d = t[i + TS + 1];
  const e = t[i + TSS], f = t[i + TSS + 1], g = t[i + TSS + TS], h = t[i + TSS + TS + 1];
  const p = a + (b - a) * fx, q = c + (d - c) * fx, r = e + (f - e) * fx, s = g + (h - g) * fx;
  const u = p + (q - p) * fy, v = r + (s - r) * fy;
  return (u + (v - u) * fz) * 0.00392156862745098;
}

// ------------------------------------------------------------------------------------------------ 4. growing

/** One tower: where it stands (share of the half width and half depth), how high (share of the height), how thick. */
type Tower = [x: number, z: number, top: number, thick: number];

interface Spec {
  name: string;
  seed: number;
  az: number; // degrees; for a puff: not used
  dist: number; // metres from you to its middle
  base: number; // metres, height of its flat base above your eye
  w: number; // metres across, as you see it
  deep: number; // metres from front to back
  h: number; // metres from base to top
  towers?: Tower[]; // the ones that matter for the outline; left out: made up from the seed
  spread?: number; // how far the shoulders reach, 1 = plain
  lean?: number; // sideways drift per metre of height
  buds?: number; // how many small balls bud on a big one, 1 = plain
  soft?: number; // 0 crisp all over, 1 misty all over
  thick?: number; // how much light it holds back, 1 = plain
  flat?: number; // how softly the base is cut, 1 = plain
  torn?: number; // how far the wisps are pulled out where it is soft, 1 = plain
  lift?: number; // share of the height by which the balls stand above the cut, so that the underside stays round
  px?: number; // metres one pixel covers; left out: from the distance
  drawn?: number; // pulled out sideways by the wind: the fine noise is this many times longer than high
  fill?: number; // extra light in the shade, 0 = none
  cell?: number; // for a puff: which of the six cells it is in; it is then measured in pixels
}

function growBalls(s: Spec, stop: number): Float32Array {
  let rnd = rng(s.seed);
  const bx: number[] = [], by: number[] = [], bz: number[] = [], br: number[] = [];
  const add = (x: number, y: number, z: number, r: number) => { bx.push(x); by.push(y); bz.push(z); br.push(r); };
  const W = s.w / 2, D = s.deep / 2, H = s.h;
  const lean = s.lean ?? 0;
  // Towers: first the ones that make the outline, then as many as fit between them. Each stands under a hill with
  // a broad top and steep shoulders, and is as thick as suits its height, so that low ones are heaps, not beads.
  const peaks: Tower[] = s.towers ?? Array.from({ length: s.w > s.h * 3.2 ? 3 : 2 }, (_, i) => [
    (i === 0 ? 0 : i === 1 ? -0.55 : 0.55) + (rnd() - 0.5) * 0.7, (rnd() - 0.5) * 0.5, i === 0 ? 1 : mix(0.55, 0.9, rnd()), mix(0.24, 0.34, rnd()),
  ] as Tower);
  const tw: number[][] = []; // x, z, top, radius, all in metres
  const thickOf = (top: number, thick: number) => Math.min(thick * W, top * H * 0.52);
  for (const [x, z, top, thick] of peaks) tw.push([x * W * 0.82, z * D * 0.82, top * H, thickOf(top, thick)]);
  const reach = (s.spread ?? 1) * Math.min(W, H * 1.5);
  for (let tries = 0; tries < 1600 && tw.length < 90; tries++) {
    const a = rnd() * 6.283, q = Math.sqrt(rnd());
    let hill = 0;
    for (const [px, pz, top] of peaks) {
      const away = Math.hypot(Math.cos(a) * q * W - px * W * 0.82, (Math.sin(a) * q * D - pz * D * 0.82) * 0.9) / reach;
      hill = Math.max(hill, top * (1 - 0.74 * smooth(0.12, 1.15, away)));
    }
    hill = Math.max(0.2, hill * (1 - 0.3 * smooth(0.7, 1, q))) * mix(0.6, 0.98, Math.pow(rnd(), 0.8));
    const R = thickOf(hill, mix(0.17, 0.3, rnd())) * mix(0.8, 1, rnd());
    const x = Math.cos(a) * q * (W - R * 0.7), z = Math.sin(a) * q * (D - R * 0.7);
    if (tw.some((t) => Math.hypot(x - t[0], z - t[1]) < (t[3] + R) * 0.66)) continue;
    tw.push([x, z, hill * H, R]);
  }
  // each tower: balls stacked from the base up; a waist, then a head that bulges out over it
  for (const [tx, tz, crownY, R] of tw) {
    let x = tx, z = tz;
    const y0 = R * 0.45, y1 = Math.max(y0, crownY - R * 0.98);
    const n = Math.max(1, Math.ceil((y1 - y0) / (R * 0.62)) + 1);
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 1 : i / (n - 1);
      const y = mix(y0, y1, t);
      const waist = n < 3 ? 1 : 1.12 - 0.34 * smooth(0, 0.6, t) + 0.22 * smooth(0.62, 0.95, t);
      add(x + lean * y, y, z, R * waist * mix(0.88, 1.12, rnd()));
      x += (rnd() - 0.5) * R * 0.5;
      z += (rnd() - 0.5) * R * 0.5;
    }
  }
  // the buds: rounds of smaller balls, each sitting on the outside of a bigger one
  const inside = (x: number, y: number, z: number, upto: number) => {
    let best = -1e9;
    for (let i = 0; i < upto; i++) {
      const dx = x - bx[i], dy = y - by[i], dz = z - bz[i];
      const d = br[i] - Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d > best) best = d;
    }
    return best;
  };
  let from = 0, to = bx.length;
  for (let round = 0; round < 4; round++) {
    rnd = rng(s.seed + 1000 * (round + 1));
    const seen = bx.length;
    for (let i = from; i < to; i++) {
      const size = round === 0 ? 0.36 : 0.38; // a bud against the ball it sits on
      if (br[i] * size * 0.8 < stop) continue;
      const count = Math.round((3.1 / (size * size)) * (s.buds ?? 1));
      const turn = rnd() * 6.283, tilt = rnd();
      for (let j = 0; j < count; j++) {
        const cy = clamp(1 - (2 * (j + tilt)) / count + (rnd() - 0.5) * 0.1, -1, 1);
        if (cy < -0.55) continue;
        const a = turn + j * 2.399963 + (rnd() - 0.5) * 0.45;
        const sy = Math.sqrt(Math.max(0, 1 - cy * cy));
        const r = br[i] * size * mix(0.68, 1.36, Math.pow(rnd(), 1.5));
        if (r < stop) continue;
        const out = br[i] - r * mix(0.05, 0.62, rnd());
        const x = bx[i] + Math.cos(a) * sy * out, y = by[i] + cy * out, z = bz[i] + Math.sin(a) * sy * out;
        if (y < r * 0.35) continue;
        if (inside(x, y, z, seen) > r * 0.62) continue; // buried, nobody would see it
        add(x, y, z, r);
      }
    }
    from = seen;
    to = bx.length;
    if (from === to) break;
  }
  const out = new Float32Array(bx.length * 4), lift = (s.lift ?? 0) * H;
  for (let i = 0; i < bx.length; i++) { out[i * 4] = bx[i]; out[i * 4 + 1] = by[i] * (1 - (s.lift ?? 0)) + lift; out[i * 4 + 2] = bz[i]; out[i * 4 + 3] = br[i]; }
  return out;
}

// ------------------------------------------------------------------------------------------------ 5. baking

interface Baked {
  name: string;
  az: number; dist: number; base: number; cell: number; puff: boolean; fill: number;
  // grid of distances to the surface, metres, minus inside
  S: Float32Array; nx: number; ny: number; nz: number; h: number;
  x0: number; y0: number; z0: number;
  // coarser grid: sun depth, sky seen above, at the side, ground seen below, soft glow, softness
  C: Float32Array; cx: number; cy: number; cz: number;
  sun: [number, number, number];
  px: number; sigma: number; edge: number; amp: number; far: number; torn: number;
  noise: number[]; // how the fine noise lies in this cloud
  azFrom: number; azTo: number; elFrom: number; elTo: number; // where on the sky it is, degrees
  balls: number;
}
const CELL = 3; // a cell of the light grid is this many cells of the distance grid
const CH = 6;

function bake(s: Spec): Baked {
  const rnd = rng(s.seed + 5000);
  const px = s.px ?? s.dist * ((Math.PI * 2) / SKY_W); // always of the full-size picture, so that a draft shows the same clouds
  const h = Math.max(px * 1.6, s.w / 330);
  const balls = growBalls(s, px * 3.6);
  const nb = balls.length / 4;
  const amp = px * LOOK.fineBump; // fine noise moves the surface in and out by this much
  const far = Math.max(px * 14, h * 7);
  const bend = Math.min(s.w, s.h) * 0.045;

  // box
  let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
  for (let i = 0; i < nb; i++) {
    const x = balls[i * 4], y = balls[i * 4 + 1], z = balls[i * 4 + 2], r = balls[i * 4 + 3];
    x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r);
    y0 = Math.min(y0, y - r); y1 = Math.max(y1, y + r);
    z0 = Math.min(z0, z - r); z1 = Math.max(z1, z + r);
  }
  const pad = bend * 1.2 + far;
  x0 -= pad; x1 += pad; z0 -= pad; z1 += pad; y1 += pad;
  y0 = Math.max(y0 - pad, -far);
  const nx = Math.ceil((x1 - x0) / h / CELL) * CELL + 1, ny = Math.ceil((y1 - y0) / h / CELL) * CELL + 1, nz = Math.ceil((z1 - z0) / h / CELL) * CELL + 1;
  const S = new Float32Array(new SharedArrayBuffer(nx * ny * nz * 4)).fill(far);

  // the balls melt together, slice by slice; the space they sit in is bent a little, so that none stays round
  const o = Array.from({ length: 12 }, () => 200 + rnd() * 128);
  const big = 128 / (Math.min(s.w, s.h * 1.6) * 1.1), small = big * 3.7;
  const wx = new Float32Array(nx * ny), wy = new Float32Array(nx * ny), wz = new Float32Array(nx * ny);
  const step = 4; // the bend is worked out on every 4th cell and drawn out between them
  const kx = Math.ceil(nx / step) + 2, ky = Math.ceil(ny / step) + 2;
  const bendAt = new Float32Array(kx * ky * 3);
  const flat = s.flat ?? 1;
  const order: number[] = Array.from({ length: nb }, (_, i) => i);
  for (let iz = 0; iz < nz; iz++) {
    const z = z0 + iz * h;
    for (let j = 0; j < ky; j++)
      for (let i = 0; i < kx; i++) {
        const x = x0 + i * step * h + 1e5, y = y0 + j * step * h + 1e5, zz = z + 1e5;
        const q = (j * kx + i) * 3;
        const a = big, b = small;
        // (never so strong that space folds over itself: that would grow horns)
        bendAt[q] = bend * ((tile(BENDS, x * a + o[0], y * a + o[1], zz * a + o[2]) - 0.5) * 1.8 + (tile(BENDS, x * b + o[3], y * b + o[4], zz * b + o[5]) - 0.5) * 0.36);
        bendAt[q + 1] = bend * ((tile(BENDS, x * a + o[6], y * a + o[7], zz * a + o[8]) - 0.5) * 1.4 + (tile(BENDS, y * b + o[3], zz * b + o[4], x * b + o[5]) - 0.5) * 0.3);
        bendAt[q + 2] = bend * ((tile(BENDS, x * a + o[9], y * a + o[10], zz * a + o[11]) - 0.5) * 1.8 + (tile(BENDS, zz * b + o[3], x * b + o[4], y * b + o[5]) - 0.5) * 0.36);
      }
    for (let iy = 0; iy < ny; iy++) {
      const j = (iy / step) | 0, fy = iy / step - j;
      for (let ix = 0; ix < nx; ix++) {
        const i = (ix / step) | 0, fx = ix / step - i;
        const q = (j * kx + i) * 3, r = q + kx * 3;
        const m00 = (1 - fx) * (1 - fy), m10 = fx * (1 - fy), m01 = (1 - fx) * fy, m11 = fx * fy;
        const k = iy * nx + ix;
        wx[k] = x0 + ix * h + bendAt[q] * m00 + bendAt[q + 3] * m10 + bendAt[r] * m01 + bendAt[r + 3] * m11;
        wy[k] = y0 + iy * h + bendAt[q + 1] * m00 + bendAt[q + 4] * m10 + bendAt[r + 1] * m01 + bendAt[r + 4] * m11;
        wz[k] = z + bendAt[q + 2] * m00 + bendAt[q + 5] * m10 + bendAt[r + 2] * m01 + bendAt[r + 5] * m11;
      }
    }
    const at = iz * nx * ny;
    for (let bi = 0; bi < nb; bi++) {
      const b = order[bi] * 4;
      const r = balls[b + 3], reach = r + far, wide = reach + bend * 2.2;
      const cz = balls[b + 2];
      if (Math.abs(z - cz) > wide) continue;
      const cx = balls[b], cy = balls[b + 1];
      const i0 = Math.max(0, Math.floor((cx - wide - x0) / h)), i1 = Math.min(nx - 1, Math.ceil((cx + wide - x0) / h));
      const j0 = Math.max(0, Math.floor((cy - wide - y0) / h)), j1 = Math.min(ny - 1, Math.ceil((cy + wide - y0) / h));
      const k = Math.min(r * 0.32, far * 0.9), k4 = 0.25 / k, reach2 = reach * reach;
      for (let iy = j0; iy <= j1; iy++) {
        const row = iy * nx;
        for (let ix = i0; ix <= i1; ix++) {
          const c = row + ix;
          const dx = wx[c] - cx, dy = wy[c] - cy, dz = wz[c] - cz;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 > reach2) continue;
          const d = Math.sqrt(d2) - r;
          const e = S[at + c];
          const m = d < e ? d : e;
          const g = k - Math.abs(d - e);
          S[at + c] = g > 0 ? m - g * g * k4 : m;
        }
      }
    }
  }

  // swelling: bumps of two sizes on the surface, less near the base; then the base is cut flat
  const l1 = px * 34, l2 = px * 13; // width of the bumps
  const s1 = 16 / l1, s2 = 16 / l2, s0 = 32 / (px * 90); // and of the patches in which they stand out more or less
  const a1 = px * LOOK.wideBump, a2 = px * LOOK.midBump;
  const baseK = Math.min(s.h * 0.05, px * 9) * flat + h;
  for (let iz = 0, i = 0; iz < nz; iz++) {
    const z = z0 + iz * h + 1e5;
    for (let iy = 0; iy < ny; iy++) {
      const yy = y0 + iy * h, y = yy + 1e5;
      const up = smooth(0, s.h * 0.3, yy);
      for (let ix = 0; ix < nx; ix++, i++) {
        const d = S[i];
        if (d < far && d > -a1 * 2 - far * 0.5) {
          const x = x0 + ix * h + 1e5;
          const rough = mix(0.4, 1.3, smooth(0.36, 0.64, tile(BENDS, x * s0 + o[7], y * s0 + o[8], z * s0 + o[9])));
          const n1 = tile(BUMPS, x * s1 + o[0], y * s1 + o[1], z * s1 + o[2]);
          const n2 = tile(BUMPS, z * s2 + o[3], x * s2 + o[4], y * s2 + o[5]);
          const fade = rough * (1 - smooth(far * 0.3, far * 0.8, d)); // (none in the open air, or crumbs would float there)
          S[i] = d - ((n1 - 0.55) * 2 * a1 * mix(0.55, 1, up) + (n2 - 0.55) * 2 * a2) * fade;
        }
        // flat base
        const cut = -(yy - (tile(WISPS, (x0 + ix * h + 1e5) * big * 2 + o[6], 7, z * big * 2 + o[8]) - 0.5) * s.h * 0.05);
        const e = S[i];
        const m = cut > e ? cut : e, g = baseK - Math.abs(cut - e);
        S[i] = g > 0 ? m + (g * g * 0.25) / baseK : m;
      }
    }
  }

  // where on the sky it is
  let azFrom = 0, azTo = 0, elFrom = 0, elTo = 0;
  if (s.cell === undefined) {
    azFrom = 1e9; azTo = -1e9; elFrom = 1e9; elTo = -1e9;
    for (let i = 0; i < nb; i++) {
      const r = balls[i * 4 + 3] + bend * 1.2 + a1 + a2 + amp;
      const x = balls[i * 4], y = balls[i * 4 + 1] + s.base, z = s.dist - balls[i * 4 + 2];
      const flatD = Math.hypot(x, z), D3 = Math.hypot(flatD, y);
      const a = Math.atan2(x, z) / RAD, da = Math.asin(Math.min(1, r / flatD)) / RAD;
      const e = Math.atan2(y, flatD) / RAD, de = Math.asin(Math.min(1, r / D3)) / RAD;
      azFrom = Math.min(azFrom, a - da); azTo = Math.max(azTo, a + da);
      elFrom = Math.min(elFrom, e - de); elTo = Math.max(elTo, e + de);
    }
    elFrom = Math.max(elFrom, Math.atan2(s.base - s.h * 0.06, s.dist + s.deep) / RAD - 0.6);
  }

  const mfp = Math.max(14, px * 1.15) / (s.thick ?? 1);
  const c: Baked = {
    name: s.name, az: s.az, dist: s.dist, base: s.base, cell: s.cell ?? -1, puff: s.cell !== undefined, fill: s.fill ?? 0,
    S, nx, ny, nz, h, x0, y0, z0,
    C: new Float32Array(0), cx: (nx - 1) / CELL + 1, cy: (ny - 1) / CELL + 1, cz: (nz - 1) / CELL + 1,
    sun: [0, 1, 0], px, sigma: 1 / (s.cell !== undefined ? (px * 4) / (s.thick ?? 1) : mfp), edge: px * 1.5, amp, far, torn: s.torn ?? 1,
    noise: [], azFrom, azTo, elFrom, elTo, balls: nb,
  };
  if (s.cell !== undefined) { const l = Math.hypot(0.6, 0.68, 0.42); c.sun = [-0.6 / l, 0.68 / l, -0.42 / l]; }
  else {
    const a = (LOOK.sunAz - s.az) * RAD, e = LOOK.sunEl * RAD;
    c.sun = [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)];
  }
  // the fine noise is turned at an angle, so that its repeats never line up with the picture
  const q = rnd() * 6.28, r = 0.5 + rnd() * 0.5;
  const cq = Math.cos(q), sq = Math.sin(q), cr = Math.cos(r), sr = Math.sin(r);
  const f = (16 / (px * 8)) * h; // widest fine bump: 8 pixels
  const p = f / (s.drawn ?? 1);
  c.noise = [cq * p, sq * cr * p, sq * sr * p, -sq * f, cq * cr * f, cq * sr * f, 0, -sr * f, cr * f, 4096 + rnd() * 128, 4096 + rnd() * 128, 4096 + rnd() * 128];
  lightUp(c, s, o);
  return c;
}

// ------------------------------------------------------------------------------------------------ 6. light

function lightUp(c: Baked, s: Spec, o: number[]) {
  const { cx, cy, cz, nx, ny, S } = c;
  const n = cx * cy * cz, H = c.h * CELL;
  const rho = new Float32Array(n);
  const sy = cx, sz = cx * cy;
  for (let z = 0, i = 0; z < cz; z++)
    for (let y = 0; y < cy; y++)
      for (let x = 0; x < cx; x++, i++) rho[i] = smooth(-H * 0.55, H * 0.55, -S[(z * CELL * ny + y * CELL) * nx + x * CELL]);
  const at = (x: number, y: number, z: number) => {
    if (x < 0 || y < 0 || z < 0 || x >= cx - 1 || y >= cy - 1 || z >= cz - 1) return 0;
    const ix = x | 0, iy = y | 0, iz = z | 0, fx = x - ix, fy = y - iy, fz = z - iz;
    const i = iz * sz + iy * sy + ix;
    const a = rho[i] + (rho[i + 1] - rho[i]) * fx, b = rho[i + sy] + (rho[i + sy + 1] - rho[i + sy]) * fx;
    const d = rho[i + sz] + (rho[i + sz + 1] - rho[i + sz]) * fx, e = rho[i + sz + sy] + (rho[i + sz + sy + 1] - rho[i + sz + sy]) * fx;
    const p = a + (b - a) * fy, q = d + (e - d) * fy;
    return p + (q - p) * fz;
  };
  const C = new Float32Array(new SharedArrayBuffer(n * CH * 4));
  const [lx, ly, lz] = c.sun;
  // depth towards the sun
  const ds = 0.7;
  for (let z = 0, i = 0; z < cz; z++)
    for (let y = 0; y < cy; y++)
      for (let x = 0; x < cx; x++, i++) {
        let t = 0;
        for (let k = 0.5; ; k++) {
          const px = x + lx * ds * k, py = y + ly * ds * k, pz = z + lz * ds * k;
          if (px < 0 || py < 0 || pz < 0 || px >= cx - 1 || py >= cy - 1 || pz >= cz - 1) break;
          t += at(px, py, pz);
        }
        C[i * CH] = t * ds * H * c.sigma;
      }
  // what it sees of the sky above, of the bright ring at the side, of the water below
  const dirs: [number, number, number, number, number][] = []; // x, y, z, kind, weight
  const ring = (el: number, count: number, kind: number, w: number, turn: number) => {
    for (let k = 0; k < count; k++) {
      const a = ((k + turn) / count) * 2 * Math.PI;
      dirs.push([Math.cos(a) * Math.cos(el * RAD), Math.sin(el * RAD), Math.sin(a) * Math.cos(el * RAD), kind, w]);
    }
  };
  dirs.push([0, 1, 0, 1, 0.3]); ring(50, 5, 1, 0.14, 0.1);
  ring(14, 6, 2, 1 / 6, 0.35);
  dirs.push([0, -1, 0, 3, 0.36]); ring(-42, 4, 3, 0.16, 0.6);
  const soft = c.sigma * 0.34 * H;
  const reach = [0.7, 1.6, 2.9, 4.8, 7.6, 11.6], gap = [0.9, 1.1, 1.6, 2.3, 3.4, 4.6];
  for (let z = 0, i = 0; z < cz; z++)
    for (let y = 0; y < cy; y++)
      for (let x = 0; x < cx; x++, i++) {
        if (rho[i] === 0 && S[(z * CELL * ny + y * CELL) * nx + x * CELL] >= c.far) { C[i * CH + 1] = C[i * CH + 2] = C[i * CH + 3] = 1; continue; }
        for (const [dx, dy, dz, kind, w] of dirs) {
          let t = 0;
          for (let k = 0; k < 6; k++) t += at(x + dx * reach[k], y + dy * reach[k], z + dz * reach[k]) * gap[k];
          C[i * CH + kind] += w * Math.exp(-t * soft);
        }
      }
  for (let k = 1; k <= 3; k++) {
    let v: Float32Array = new Float32Array(n);
    for (let i = 0; i < n; i++) v[i] = C[i * CH + k];
    const edge = v.slice();
    for (const st of [1, sy, sz]) v = spread(v, st, n);
    for (let i = 0; i < n; i++) C[i * CH + k] = v[i] > 0 ? v[i] : edge[i];
  }
  // the soft glow: sunlight that has lost its direction and seeps from cell to cell until it gets out
  const less = 0.12; // only this share of a bounce turns the light round
  const kOut = 0.55 / H, aOut = (0.42 / H) * H * H;
  const kk = new Float32Array(n), Q = new Float32Array(n), loss = new Float32Array(n), J = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const inn = rho[i] * c.sigma * less;
    kk[i] = Math.max(inn, kOut);
    Q[i] = inn * Math.exp(-less * C[i * CH]) * H * H;
    loss[i] = aOut * (1 - smooth(0.05, 0.6, rho[i]));
  }
  const fx = new Float32Array(n), fy = new Float32Array(n), fz = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (i + 1 < n) fx[i] = 2 / (3 * (kk[i] + kk[i + 1]));
    if (i + sy < n) fy[i] = 2 / (3 * (kk[i] + kk[i + sy]));
    if (i + sz < n) fz[i] = 2 / (3 * (kk[i] + kk[i + sz]));
  }
  const over = 1.8;
  for (let turn = 0; turn < 90; turn++)
    for (let z = 1; z < cz - 1; z++)
      for (let y = 1; y < cy - 1; y++) {
        let i = z * sz + y * sy + 1;
        for (let x = 1; x < cx - 1; x++, i++) {
          const a = fx[i - 1], b = fx[i], d = fy[i - sy], e = fy[i], f = fz[i - sz], g = fz[i];
          const v = (a * J[i - 1] + b * J[i + 1] + d * J[i - sy] + e * J[i + sy] + f * J[i - sz] + g * J[i + sz] + Q[i]) / (a + b + d + e + f + g + loss[i]);
          J[i] += over * (v - J[i]);
        }
      }
  // near the skin the glow drops steeply; take it from a little way in, so that the grid never shows
  let g: Float32Array = J, w: Float32Array = Float32Array.from(rho, (r) => r * r);
  for (let i = 0; i < n; i++) g[i] *= w[i];
  for (const st of [1, sy, sz, 1, sy, sz, 1, sy, sz]) { g = spread(g, st, n); w = spread(w, st, n); }
  for (let i = 0; i < n; i++) J[i] = g[i] / (w[i] + 1e-4);
  // softness: wisps low down and in patches, crisp crowns
  const sn = 128 / (Math.min(s.w, s.h * 1.6) * 0.8);
  const base = s.soft ?? 0.3;
  for (let z = 0, i = 0; z < cz; z++)
    for (let y = 0; y < cy; y++)
      for (let x = 0; x < cx; x++, i++) {
        C[i * CH + 4] = J[i] * 0.5;
        const yy = c.y0 + y * H;
        const f = tile(WISPS, (c.x0 + x * H + 1e5) * sn + o[2], (yy + 1e5) * sn + o[5], (c.z0 + z * H + 1e5) * sn + o[8]);
        C[i * CH + 5] = clamp(base + (0.5 - Math.min(1, yy / s.h)) * 0.5 + (f - 0.5) * 2.2, 0, 1);
      }
  c.C = C;
}

/** Mixes every cell with its two neighbours in one direction. */
function spread(a: Float32Array, st: number, n: number): Float32Array {
  const b = new Float32Array(n);
  for (let i = st; i < n - st; i++) b[i] = 0.25 * (a[i - st] + a[i + st]) + 0.5 * a[i];
  return b;
}

// ------------------------------------------------------------------------------------------------ 7. marching

// the cloud being looked through; set by take()
let S: Float32Array = new Float32Array(0), C: Float32Array = new Float32Array(0);
let sY = 0, sZ = 0, mX = 0, mY = 0, mZ = 0, cY = 0, cZ = 0, dFar = 0;
let n0 = 0, n1 = 0, n2 = 0, n3 = 0, n4 = 0, n5 = 0, n6 = 0, n7 = 0, n8 = 0, n9 = 0, n10 = 0, n11 = 0;
let AMP = 0, EDGE = 0, REACH = 0, TORN = 1;
let cur: Baked | null = null;
function take(c: Baked) {
  if (cur === c) return;
  cur = c;
  S = c.S; C = c.C;
  sY = c.nx; sZ = c.nx * c.ny; mX = c.nx - 1.001; mY = c.ny - 1.001; mZ = c.nz - 1.001;
  cY = c.cx * CH; cZ = c.cx * c.cy * CH; dFar = c.far;
  [n0, n1, n2, n3, n4, n5, n6, n7, n8, n9, n10, n11] = c.noise;
  AMP = c.amp; EDGE = c.edge; REACH = c.amp * 1.7; TORN = c.torn;
}

/** Distance to the big shape, metres; x, y, z in cells of the grid. */
function dist(x: number, y: number, z: number): number {
  if (!(x >= 0 && y >= 0 && z >= 0 && x < mX && y < mY && z < mZ)) return dFar;
  const ix = x | 0, iy = y | 0, iz = z | 0;
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const i = iz * sZ + iy * sY + ix;
  const a = S[i], b = S[i + 1], c = S[i + sY], d = S[i + sY + 1];
  const j = i + sZ;
  const e = S[j], f = S[j + 1], g = S[j + sY], h = S[j + sY + 1];
  const p = a + (b - a) * fx, q = c + (d - c) * fx, r = e + (f - e) * fx, s = g + (h - g) * fx;
  const u = p + (q - p) * fy, v = r + (s - r) * fy;
  return u + (v - u) * fz;
}

/** Distance with the fine bumps and wisps on it. d is what dist() gave. */
function fine(d: number, x: number, y: number, z: number, soft: number): number {
  const u = x * n0 + y * n3 + z * n6 + n9, v = x * n1 + y * n4 + z * n7 + n10, w = x * n2 + y * n5 + z * n8 + n11;
  const a = tile(BUMPS, u, v, w);
  const b = tile(BUMPS, v * 2.63, w * 2.63, u * 2.63);
  let e = d - AMP * ((a - 0.55) * 2 + (b - 0.55) * 0.75);
  if (soft > 0.02) {
    const f = tile(WISPS, w * 0.31, u * 0.31, v * 0.31);
    const g = tile(WISPS, u * 1.13, v * 1.13, w * 1.13);
    const q = ((0.52 - f) * 9 + (0.5 - g) * 4.5) * TORN;
    e += soft * AMP * (q < 0 ? q * (1 - 0.8 * smooth(AMP * 1.5, AMP * 5, d)) : q); // (no lonely crumbs far outside)
  }
  return e;
}

/** How thick the cloud is here, 0 to 1. */
function thick(x: number, y: number, z: number, soft: number, reach: number, edge: number): number {
  const d = dist(x, y, z);
  if (d > reach) return 0;
  if (d < -reach - edge) return 1;
  const e = -fine(d, x, y, z, soft) / edge;
  if (e <= 0) return 0;
  if (e >= 1) return 1;
  return e * e * (3 - 2 * e);
}

const G = new Float64Array(CH);
function lightAt(x: number, y: number, z: number) {
  x /= CELL; y /= CELL; z /= CELL;
  const ax = mX / CELL, ay = mY / CELL, az = mZ / CELL;
  if (x < 0) x = 0; else if (x > ax) x = ax;
  if (y < 0) y = 0; else if (y > ay) y = ay;
  if (z < 0) z = 0; else if (z > az) z = az;
  const ix = x | 0, iy = y | 0, iz = z | 0;
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const i = iz * cZ + iy * cY + ix * CH;
  const gx = 1 - fx, gy = 1 - fy, gz = 1 - fz;
  const a = gx * gy * gz, b = fx * gy * gz, c = gx * fy * gz, d = fx * fy * gz, e = gx * gy * fz, f = fx * gy * fz, g = gx * fy * fz, h = fx * fy * fz;
  for (let k = 0; k < CH; k++) {
    const j = i + k;
    G[k] = C[j] * a + C[j + CH] * b + C[j + cY] * c + C[j + cY + CH] * d + C[j + cZ] * e + C[j + cZ + CH] * f + C[j + cZ + cY] * g + C[j + cZ + cY + CH] * h;
  }
}

/** One value only: 0 the depth towards the sun, 4 the glow. */
function lightOne(x: number, y: number, z: number, k: number): number {
  x /= CELL; y /= CELL; z /= CELL;
  const ax = mX / CELL, ay = mY / CELL, az = mZ / CELL;
  if (x < 0) x = 0; else if (x > ax) x = ax;
  if (y < 0) y = 0; else if (y > ay) y = ay;
  if (z < 0) z = 0; else if (z > az) z = az;
  const ix = x | 0, iy = y | 0, iz = z | 0;
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const i = iz * cZ + iy * cY + ix * CH + k, j = i + cZ;
  const a = C[i] + (C[i + CH] - C[i]) * fx, b = C[i + cY] + (C[i + cY + CH] - C[i + cY]) * fx;
  const c = C[j] + (C[j + CH] - C[j]) * fx, d = C[j + cY] + (C[j + cY + CH] - C[j + cY]) * fx;
  const p = a + (b - a) * fy, q = c + (d - c) * fy;
  return p + (q - p) * fz;
}

/** Share of light thrown on by an angle, 1 = the same all round. */
function throwOn(cos: number, g: number): number {
  const q = 1 + g * g - 2 * g * cos;
  return (1 - g * g) / (q * Math.sqrt(q));
}

let outR = 0, outG = 0, outB = 0, outT = 1;
const LSTEP = 6;
const LGO = new Float64Array(LSTEP + 1);

/** Looks along one line through one cloud, adding to outR, outG, outB; outT is what is left to see behind it. */
function march(c: Baked, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, u: number) {
  take(c);
  const ih = 1 / c.h;
  // where the line goes in and out of the box
  let t0 = 0, t1 = 1e12;
  const bx1 = c.x0 + (c.nx - 1) * c.h, by1 = c.y0 + (c.ny - 1) * c.h, bz1 = c.z0 + (c.nz - 1) * c.h;
  {
    const iv = 1 / (dx || 1e-12); let a = (c.x0 - ox) * iv, b = (bx1 - ox) * iv; if (a > b) { const q = a; a = b; b = q; }
    if (a > t0) t0 = a; if (b < t1) t1 = b;
  }
  {
    const iv = 1 / (dy || 1e-12); let a = (c.y0 - oy) * iv, b = (by1 - oy) * iv; if (a > b) { const q = a; a = b; b = q; }
    if (a > t0) t0 = a; if (b < t1) t1 = b;
  }
  {
    const iv = 1 / (dz || 1e-12); let a = (c.z0 - oz) * iv, b = (bz1 - oz) * iv; if (a > b) { const q = a; a = b; b = q; }
    if (a > t0) t0 = a; if (b < t1) t1 = b;
  }
  if (t0 >= t1) return;
  // from here on in cells of the grid; t stays in metres
  const gx0 = (ox - c.x0) * ih, gy0 = (oy - c.y0) * ih, gz0 = (oz - c.z0) * ih;
  const gdx = dx * ih, gdy = dy * ih, gdz = dz * ih;
  const [lx, ly, lz] = c.sun;
  const cos = lx * dx + ly * dy + lz * dz;
  const p1 = throwOn(cos, 0.82) * 0.55 + throwOn(cos, 0.35) * 0.3 + throwOn(cos, -0.25) * 0.15;
  const p2 = throwOn(cos, 0.42) * 0.7 + throwOn(cos, -0.2) * 0.3;
  const px = c.px, sigma = c.sigma, mfp = 1 / sigma;
  const fineStep = Math.min(px * 0.8, mfp * 0.45);
  // steps towards the sun: short ones first
  const g = 1.75;
  let far = 0, len = px * 0.8;
  for (let k = 0; k < LSTEP; k++) { LGO[k] = len; far += len; len *= g; }
  const lgx = lx * ih, lgy = ly * ih, lgz = lz * ih;

  let t = t0 + u * fineStep, T = outT, turn = u;
  let R = 0, Gn = 0, B = 0, W = 0, tw = 0;
  const wide = Math.min(REACH * 3.2, c.far * 0.95); // soft places reach further
  const inn = c.h * CELL * 0.6;
  for (let guard = 0; guard < 900 && t < t1; guard++) {
    const x = gx0 + gdx * t, y = gy0 + gdy * t, z = gz0 + gdz * t;
    const d = dist(x, y, z);
    if (d > wide) { t += Math.max(fineStep, (d - wide * 0.8) * 0.85); continue; }
    lightAt(x, y, z);
    const soft = G[5];
    const reach = Math.min(wide, REACH * (1 + soft * 2.2)), edge = EDGE * (1 + soft * 9);
    if (d > reach) { t += Math.max(fineStep, (d - reach) * 0.8); continue; }
    let r = 1;
    let e = d;
    if (d >= -reach - edge) {
      e = fine(d, x, y, z, soft);
      const q = -e / edge;
      if (q <= 0.002) { t += Math.max(fineStep * 0.8, Math.min(e * 0.5, fineStep * 3)); continue; }
      r = q >= 1 ? 1 : q * q * (3 - 2 * q);
    }
    const ext = sigma * r * (1 - soft * 0.72);
    const ds = fineStep * (1.7 - 0.7 * T); // the less is left to see, the longer the steps
    const pass = Math.exp(-ext * ds);
    const vUp = G[1], vSide = G[2], vDown = G[3];
    const glow = lightOne(x + gdx * inn, y + gdy * inn, z + gdz * inn, 4);

    // how deep it lies, seen from the sun
    turn += 0.618034; if (turn >= 1) turn -= 1;
    let tau = 0, go = 0;
    for (let k = 0; k < LSTEP; k++) {
      const l = LGO[k];
      const m = go + l * (0.25 + 0.5 * turn);
      if (k < 4) tau += thick(x + lgx * m, y + lgy * m, z + lgz * m, soft, reach, edge) * l;
      else tau += clamp(0.5 - dist(x + lgx * m, y + lgy * m, z + lgz * m) / (AMP * 3), 0, 1) * l; // far off the fine bumps do not matter
      go += l;
    }
    tau *= sigma * (1 - soft * 0.6);
    tau += lightOne(x + lgx * far, y + lgy * far, z + lgz * far, 0);

    // how open it lies: a crease gets less light than a bulge, an underside less than a top
    const d1 = dist(x, y + px * 3 * ih, z), d2 = dist(x, y + px * 8 * ih, z), d3 = dist(x, y + px * 20 * ih, z);
    const r5 = px * 5 * ih;
    const hollow = (dist(x + r5, y, z) + dist(x - r5, y, z) + dist(x, y + r5, z) + dist(x, y - r5, z) + dist(x, y, z + r5) + dist(x, y, z - r5)) / 6 - d;
    const cave = clamp(hollow / px - 0.35, -1.5, 1.5) * LOOK.cave;
    const open = clamp(0.5 + d / (AMP * 9) + ((d1 - d) / (px * 3)) * 0.14 + ((d2 - d) / (px * 8)) * 0.17 + ((d3 - d) / (px * 20)) * 0.17, 0, 1);

    const lit = Math.exp(-LOOK.second_k * tau);
    const openSun = clamp(open + cave, 0, 1), openSky = clamp(open + cave * 0.5, 0, 1); // hollows show most in the sun
    const sunny = LOOK.first * p1 * Math.exp(-tau) + (LOOK.second * p2 * lit + LOOK.many * glow) * (1 - LOOK.model + 2 * LOOK.model * openSun);
    // the light of the sky, the horizon and the water: which of them reaches this place decides its colour;
    // a cloud swallows next to no light, so a hidden place is hardly darker than an open one
    const wu = vUp * 1.1 + 0.05, ws = vSide + 0.06, wd = vDown * 0.9 + 0.05;
    const a = ((LOOK.ambient + c.fill) * (1 - LOOK.crease + LOOK.crease * openSky)) / (wu + ws + wd);
    let aR = LOOK.skyUp[0] * wu + LOOK.skySide[0] * ws + LOOK.ground[0] * wd;
    const aG = LOOK.skyUp[1] * wu + LOOK.skySide[1] * ws + LOOK.ground[1] * wd;
    let aB = LOOK.skyUp[2] * wu + LOOK.skySide[2] * ws + LOOK.ground[2] * wd;
    // where the sun shines, the neighbouring cloud is white too, and its light takes the blue away
    const near = lit * 0.55;
    aR += (aG - aR) * near; aB += (aG - aB) * near;
    const w = T * (1 - pass);
    R += w * (sunny * LOOK.sun[0] + a * aR);
    Gn += w * (sunny * LOOK.sun[1] + a * aG);
    B += w * (sunny * LOOK.sun[2] + a * aB);
    W += w; tw += w * t;
    T *= pass;
    t += ds;
    if (T < 0.008) { T = 0; break; }
  }
  if (W > 0) {
    const top = Math.max(R, Gn, B) / W;
    if (top > 0.8) { const q = (0.8 + 0.7 * (1 - Math.exp(-(top - 0.8) / 0.7))) / top; R *= q; Gn *= q; B *= q; }
    const air = c.puff ? 0 : 1 - Math.exp(-(tw / W) / LOOK.airDepth);
    outR += R * (1 - air) + LOOK.air[0] * W * air;
    outG += Gn * (1 - air) + LOOK.air[1] * W * air;
    outB += B * (1 - air) + LOOK.air[2] * W * air;
  }
  outT = T;
}

// ------------------------------------------------------------------------------------------------ 8. layout

const BASE = 460; // metres above your eye: the flat base of every big cloud is at this height

/** A cloud given by what you see: where, how far, how wide and how high in degrees. */
function seen(name: string, seed: number, az: number, km: number, wide: number, top: number, more: Partial<Spec> = {}): Spec {
  const dist = km * 1000;
  const w = 2 * dist * Math.tan((wide / 2) * RAD), h = dist * Math.tan(top * RAD) - BASE;
  return { name, seed, az, dist, base: BASE, w, deep: Math.min(w, Math.max(w * 0.55, h * 1.1)), h, ...more };
}

function layoutSky(): Spec[] {
  const out: Spec[] = [];
  // the two great towers
  out.push(seen("great", 3, 50, 7.6, 28.5, 33.6, {
    deep: 3900, lean: 0.03, soft: 0.12, spread: 0.8,
    towers: [[-0.06, -0.3, 1, 0.33], [0.3, -0.1, 0.8, 0.26], [-0.44, 0.0, 0.66, 0.25], [0.62, 0.1, 0.5, 0.21], [-0.78, 0.1, 0.36, 0.17], [0.08, 0.5, 0.42, 0.22]],
  }));
  out.push(seen("left", 5, -90, 8.2, 26, 27.6, {
    deep: 3700, lean: -0.03, soft: 0.2, spread: 0.85,
    towers: [[0.2, -0.25, 1, 0.31], [-0.26, 0.0, 0.76, 0.27], [0.62, 0.05, 0.56, 0.22], [-0.66, 0.1, 0.46, 0.2], [-0.1, 0.5, 0.4, 0.22]],
  }));
  // the near bank
  const near: [string, number, number, number, number, number][] = [
    // name, seed, azimuth, km, degrees wide, degrees high
    ["n1", 1, 80, 9.2, 31, 15.5],
    ["n2", 2, 27, 11.5, 22, 9.4],
    ["n3", 2, 108, 12.4, 28, 11.6],
    ["n4", 3, 136, 15, 25, 8.4],
    ["n5", 2, 165, 17, 27, 7.4],
    ["n6", 4, -165, 14, 26, 8.2],
    ["n7", 6, -138, 16, 23, 7.6],
    ["n8", 1, -114, 10.4, 28, 13.5],
    ["n9", 4, -66, 9.8, 24, 14.2],
    ["n10", 2, -44, 13, 22, 9.6],
    ["n11", 3, -20, 15, 21, 8.6],
    ["n12", 3, 4, 18, 20, 6.8],
  ];
  // round the sun the edges are thinner and more torn, so that they glow
  const torn = (az: number) => 0.28 * (1 - smooth(25, 75, Math.abs(az - LOOK.sunAz)));
  for (const [name, seed, az, km, wide, top] of near) out.push(seen(name, seed, az, km, wide, top, { soft: 0.2 + torn(az) }));
  // scraps: small torn pieces drifting beside the big ones
  const rag = rng(77);
  for (const of of out.slice(0, 13)) {
    const count = of.name === "great" || of.name === "left" ? 5 : 3;
    for (let i = 0; i < count; i++) {
      const side = rag() < 0.5 ? -1 : 1, x = side * of.w * 0.5 * mix(0.78, 1.22, rag()), y = of.h * mix(0.04, 0.8, Math.pow(rag(), 1.6));
      const w = mix(300, 950, Math.pow(rag(), 1.4)) * (of.dist / 9000), dist = of.dist - of.deep * mix(0.1, 0.5, rag());
      out.push({ name: `${of.name}s${i}`, seed: Math.floor(rag() * 9999), az: of.az + Math.atan(x / dist) / RAD, dist, base: of.base + y, w, deep: w * 0.7, h: w * mix(0.3, 0.45, rag()), soft: 0.9, thick: 0.3, flat: 2 });
    }
  }
  // the middle and the far bank, all round
  const rnd = rng(5);
  for (let i = 0; i < 18; i++) {
    const az = -180 + (i + 0.5 + (rnd() - 0.5) * 0.6) * 20;
    const ahead = Math.abs(az) < 34;
    out.push(seen(`m${i}`, 100 + i, az, mix(18, 25, rnd()), mix(17, 26, rnd()), ahead ? mix(4.6, 6.4, rnd()) : mix(5.2, 8.6, rnd()), { soft: 0.22 + torn(az) }));
  }
  for (let i = 0; i < 26; i++) {
    const az = -180 + (i + 0.5 + (rnd() - 0.5) * 0.7) * (360 / 26);
    out.push(seen(`f${i}`, 200 + i, az, mix(34, 58, rnd()), mix(13, 20, rnd()), mix(2.6, 4.9, rnd()), { soft: 0.25 }));
  }
  // loose puffs, higher up; each with its own height
  const loose: [number, number, number, number, number][] = [
    // azimuth, elevation, degrees wide, km away, softness
    [-62, 31, 9, 4.2, 0.75], [-54, 39, 4, 4.4, 0.9], [-19, 41, 7, 4, 0.85], [12, 46, 10, 3.6, 0.75], [23, 38, 3.5, 4, 0.9],
    [86, 27, 8, 4.6, 0.7], [97, 34, 4.5, 4.4, 0.85], [128, 22, 9, 5, 0.65], [150, 35, 6, 4, 0.8], [-172, 24, 7, 5, 0.7],
    [-148, 41, 8, 3.8, 0.8], [-120, 30, 5, 4.4, 0.85], [-112, 47, 6.5, 3.6, 0.8], [62, 50, 7, 3.6, 0.8], [-32, 53, 4.5, 3.6, 0.9],
  ];
  const bit = rng(41);
  const puff = (name: string, seed: number, az: number, el: number, wide: number, km: number, soft: number, high: number) => {
    const slant = km * 1000, w = 2 * slant * Math.tan((wide / 2) * RAD);
    out.push({ name, seed, az, dist: slant * Math.cos(el * RAD), base: slant * Math.sin(el * RAD) - w * high * 0.5, w, deep: w * 0.75, h: w * high, soft, thick: 0.28, px: (slant * 2 * Math.PI) / SKY_W, flat: 2 });
  };
  loose.forEach(([az, el, wide, km, soft], i) => {
    puff(`l${i}`, 300 + i, az, el, wide, km, soft, mix(0.3, 0.44, bit()));
    const pieces = Math.floor(bit() * 3.4);
    for (let k = 0; k < pieces; k++) {
      const side = bit() < 0.5 ? -1 : 1, a = az + (side * wide * mix(0.55, 1.05, bit())) / Math.cos(el * RAD), e = el + wide * mix(-0.35, 0.3, bit()), size = wide * mix(0.14, 0.4, bit());
      if (Math.abs(a) < 28 && e < 35) continue; // the neon sign hangs here
      puff(`l${i}${"abc"[k]}`, 400 + i * 5 + k, a, e, size, km, 0.95, mix(0.3, 0.6, bit()));
    }
  });
  return out;
}

/** The pale haze that lies on the water: how solid it is at this height. */
const hazeAt = (el: number) => 0.975 * Math.exp(-Math.pow(Math.max(0, el - 0.4) / 2.9, 1.9));

/** Very faint streaks of ice, far above everything: a few patches, each combed in its own direction. */
const STREAKS: [number, number, number, number, number, number][] = [
  // azimuth, elevation, half length, half width, tilt in degrees, strength
  [-8, 58, 30, 8, 12, 0.3], [42, 64, 26, 7, -14, 0.24], [104, 52, 32, 8, 10, 0.28], [168, 60, 30, 9, -8, 0.24], [-128, 56, 30, 7, 14, 0.26], [-74, 66, 24, 7, -10, 0.22],
];
function streaks(az: number, el: number): number {
  if (el < 34) return 0;
  let sum = 0;
  const ce = Math.cos(el * RAD), se = Math.sin(el * RAD);
  for (let i = 0; i < STREAKS.length; i++) {
    const [a0, e0, long, wide, tilt, strong] = STREAKS[i];
    // flat coordinates round the middle of the patch: x to the right, y up, in degrees
    const q = (az - a0) * RAD, c0 = Math.cos(e0 * RAD), s0 = Math.sin(e0 * RAD);
    const cos = s0 * se + c0 * ce * Math.cos(q);
    if (cos < 0.5) continue;
    const x = (ce * Math.sin(q)) / cos / RAD, y = (c0 * se - s0 * ce * Math.cos(q)) / cos / RAD;
    const ct = Math.cos(tilt * RAD), st = Math.sin(tilt * RAD);
    const u = x * ct + y * st, v = y * ct - x * st + u * u * 0.006; // each combed line hangs a little
    if (Math.abs(u) > long * 1.25 || Math.abs(v) > wide * 1.6) continue;
    const o = 300 + i * 37;
    const w = v + (tile(WISPS, u * 0.9 + o, v * 1.2 + o, 11) - 0.5) * 7;
    const f = tile(WISPS, u * 0.75 + o, w * 7 + o, 40) * 0.62 + tile(WISPS, u * 1.6 + o, w * 17 + o, 77) * 0.38;
    const body = smooth(0.36, 0.72, tile(WISPS, u * 1.3 + o, w * 2.6 + o, 90));
    sum += smooth(0.34, 0.86, f) * body * (1 - smooth(0.35, 1.2, Math.abs(u) / long)) * (1 - smooth(0.25, 1.4, Math.abs(w) / wide)) * strong;
  }
  return Math.min(sum, 0.34);
}

const PUFF_W = 2048, PUFF_H = 1536, CELL_W = 1024, CELL_H = 512;

/** The six single clouds. Everything is in pixels of the picture; base is counted from the bottom of the cell. */
function layoutPuffs(): Spec[] {
  const one = { az: 0, dist: 3000, px: 1.6 };
  return [
    { ...one, name: "cushion a", cell: 0, seed: 3, base: 118, w: 850, deep: 520, h: 240, soft: 0.22, fill: 0.5, flat: 2.6, spread: 1.7, buds: 0.8,
      towers: [[-0.08, 0, 1, 0.27], [0.36, 0.1, 0.92, 0.25], [-0.5, 0.05, 0.86, 0.25], [0.74, 0, 0.6, 0.2], [-0.84, 0, 0.5, 0.17]] },
    { ...one, name: "cushion b", cell: 1, seed: 8, base: 118, w: 850, deep: 520, h: 240, soft: 0.22, fill: 0.5, flat: 2.6, spread: 1.7, buds: 0.8,
      towers: [[0.16, 0, 1, 0.27], [-0.3, 0.1, 0.95, 0.26], [0.6, 0.05, 0.8, 0.23], [-0.68, 0, 0.68, 0.21], [0.88, 0, 0.42, 0.15]] },
    { ...one, name: "heap a", cell: 2, seed: 5, base: 66, w: 780, deep: 520, h: 368, soft: 0.16, fill: 0.2, buds: 0.8 },
    { ...one, name: "heap b", cell: 3, seed: 12, base: 66, w: 780, deep: 520, h: 368, soft: 0.16, fill: 0.2, buds: 0.8 },
    { ...one, name: "drift", cell: 4, seed: 11, px: 2.6, base: 190, w: 860, deep: 200, h: 132, soft: 1, thick: 0.16, torn: 2, flat: 6, drawn: 3.5, fill: 0.3, lift: 0.15, spread: 1.3 },
    { ...one, name: "ball", cell: 5, seed: 4, base: 124, w: 330, deep: 310, h: 262, soft: 0.6, thick: 0.5, fill: 0.3, flat: 5, lift: 0.2, spread: 2, towers: [[0, 0, 1, 0.62], [0.55, 0, 0.8, 0.42], [-0.55, 0.05, 0.78, 0.42]] },
  ];
}

// ------------------------------------------------------------------------------------------------ 9. crew

const SKY_W = 4096, SKY_H = 1024;
const elOf = (t: number) => -2 + 92 * Math.pow(Math.max(0, t), 1.5);
const rowOf = (el: number) => 1 - Math.pow(clamp((el + 2) / 92, 0, 1), 1 / 1.5);

interface Job {
  sky: boolean; W: number; H: number; tiles: Int32Array; count: Int32Array; out: Float32Array; clouds: Baked[]; min: number; max: number;
}

function paintSkyTile(j: Job, tx: number, ty: number, tw: number, th: number) {
  const { W, H, out } = j;
  const az0 = (tx / W - 0.5) * 360, az1 = ((tx + tw) / W - 0.5) * 360;
  const el1 = elOf(1 - ty / H), el0 = elOf(1 - (ty + th) / H);
  const near: Baked[] = [];
  for (const c of j.clouds) {
    if (c.elTo < el0 || c.elFrom > el1) continue;
    const mid = (az0 + az1) / 2 - c.az, a = mid - Math.round(mid / 360) * 360, half = (az1 - az0) / 2;
    if (a + half < c.azFrom || a - half > c.azTo) continue;
    near.push(c);
  }
  near.sort((a, b) => a.dist - b.dist);
  for (let y = ty; y < ty + th; y++)
    for (let x = tx; x < tx + tw; x++) {
      const h = hash(x, y, 5, 9);
      const j1 = (h & 0xffff) / 65536, j2 = (h >>> 16) / 65536, j3 = (hash(x, y, 6, 9) & 0xffff) / 65536;
      let r = 0, g = 0, b = 0, a = 0, n = 0;
      let lo = 9, hi = -9, alo = 9, ahi = -9;
      const mid = elOf(1 - (y + 0.5) / H);
      const max = near.length && mid > 0.1 ? j.max : 0;
      for (; n < max; n++) {
        if (n >= j.min && hi - lo < 0.03 && ahi - alo < 0.03) break;
        const sx = (j1 + n * 0.7548776662466927) % 1, sy = (j2 + n * 0.5698402909980532) % 1, su = (j3 + n * 0.6180339887) % 1;
        const az = ((x + sx) / W - 0.5) * 360, el = elOf(1 - (y + sy) / H);
        const ce = Math.cos(el * RAD), se = Math.sin(el * RAD);
        outR = outG = outB = 0; outT = 1;
        for (const c of near) {
          const q = (az - c.az) * RAD;
          march(c, 0, -c.base, c.dist, Math.sin(q) * ce, se, -Math.cos(q) * ce, su);
          if (outT < 0.008) break;
        }
        const al = 1 - outT;
        r += outR; g += outG; b += outB; a += al;
        const l = outG;
        if (l < lo) lo = l; if (l > hi) hi = l; if (al < alo) alo = al; if (al > ahi) ahi = al;
      }
      if (n) { r /= n; g /= n; b /= n; a /= n; }
      const st = streaks(((x + 0.5) / W - 0.5) * 360, mid) * (1 - a);
      const hz = hazeAt(mid), k = 1 - hz;
      const i = (y * W + x) * 4;
      out[i] = (r + st * 0.80) * k + LOOK.haze[0] * hz;
      out[i + 1] = (g + st * 0.95) * k + LOOK.haze[1] * hz;
      out[i + 2] = (b + st) * k + LOOK.haze[2] * hz;
      out[i + 3] = (a + st) * k + hz;
    }
}

function paintPuffTile(j: Job, tx: number, ty: number, tw: number, th: number) {
  const { W, out } = j, k = PUFF_W / W;
  const cell = Math.floor((ty * k) / CELL_H) * 2 + Math.floor((tx * k) / CELL_W);
  const c = j.clouds.find((q) => q.cell === cell);
  if (!c) return;
  for (let y = ty; y < ty + th; y++)
    for (let x = tx; x < tx + tw; x++) {
      const h = hash(x, y, 5, 19);
      const j1 = (h & 0xffff) / 65536, j2 = (h >>> 16) / 65536, j3 = (hash(x, y, 6, 19) & 0xffff) / 65536;
      let r = 0, g = 0, b = 0, a = 0, n = 0, lo = 9, hi = -9, alo = 9, ahi = -9;
      for (; n < j.max; n++) {
        if (n >= j.min && hi - lo < 0.03 && ahi - alo < 0.03) break;
        const px = (x + ((j1 + n * 0.7548776662466927) % 1)) * k - (cell % 2) * CELL_W - CELL_W / 2;
        const py = CELL_H * (Math.floor(cell / 2) + 1) - (y + ((j2 + n * 0.5698402909980532) % 1)) * k;
        outR = outG = outB = 0; outT = 1;
        march(c, px, py - c.base, c.dist, 0, 0, -1, (j3 + n * 0.6180339887) % 1);
        const al = 1 - outT;
        r += outR; g += outG; b += outB; a += al;
        if (outG < lo) lo = outG; if (outG > hi) hi = outG; if (al < alo) alo = al; if (al > ahi) ahi = al;
      }
      const i = (y * W + x) * 4;
      out[i] = r / n; out[i + 1] = g / n; out[i + 2] = b / n; out[i + 3] = a / n;
    }
}

/** For choosing shapes: one cloud alone, straight through a camera, over plain blue. */
function cast(spec: Spec, az: number, up: number, fov: number, vw: number, vh: number, n: number): Uint8Array {
  const c = bake(spec), pic = new Uint8Array(vw * vh * 3);
  const f = Math.tan((fov / 2) * RAD), ca = Math.cos(az * RAD), sa = Math.sin(az * RAD), cu = Math.cos(up * RAD), su = Math.sin(up * RAD);
  for (let y = 0; y < vh; y++)
    for (let x = 0; x < vw; x++) {
      let r = 0, g = 0, b = 0, a = 0, s = 0;
      for (let k = 0; k < n; k++) {
        const h = hash(x, y, k, 3);
        const px = ((x + (h & 255) / 256) / vw * 2 - 1) * f * (vw / vh), py = (1 - (y + ((h >>> 8) & 255) / 256) / vh * 2) * f;
        const y1 = py * cu + su, z1 = -cu + py * su, l = 1 / Math.hypot(px, y1, z1);
        const dx = (px * ca - z1 * sa) * l, dy = y1 * l, dz = (px * sa + z1 * ca) * l;
        s = dy;
        const e = Math.asin(dy), q = Math.atan2(dx, -dz) - c.az * RAD, ce = Math.cos(e);
        outR = outG = outB = 0; outT = 1;
        if (dy > 0) march(c, 0, -c.base, c.dist, Math.sin(q) * ce, dy, -Math.cos(q) * ce, ((h >>> 16) & 255) / 256);
        r += outR / n; g += outG / n; b += outB / n; a += (1 - outT) / n;
      }
      const sky = blue(Math.max(0, s)), i = (y * vw + x) * 3;
      pic[i] = toByte(roll(sky[0] * (1 - a) + r)); pic[i + 1] = toByte(roll(sky[1] * (1 - a) + g)); pic[i + 2] = toByte(roll(sky[2] * (1 - a) + b));
    }
  cur = null;
  return pic;
}

/** What a worker is asked to do. */
type Order = { do: "tiles"; z0: number; z1: number } | { do: "bake"; spec: Spec } | { do: "cast"; a: Parameters<typeof cast> } | { do: "paint"; job: Job };

async function main() {
  const T0 = performance.now();
  const say = (s: string) => console.log(`${((performance.now() - T0) / 1000).toFixed(1).padStart(6)} s  ${s}`);
  const args: Record<string, string> = {};
  for (const a of process.argv.slice(2)) { const m = a.match(/^--([^=]+)(?:=(.*))?$/); if (m) args[m[1]] = m[2] ?? "1"; }
  const scale = Number(args.scale ?? 1), threads = Math.min(6, Number(args.threads ?? 6));
  if (args.look) into = args.look;
  sharp.concurrency(2);

  const [bumps, wisps, bends] = [0, 1, 2].map(() => new SharedArrayBuffer(TS * TSS));
  for (const k in args) if (k.startsWith("look.")) (LOOK as Record<string, unknown>)[k.slice(5)] = args[k].includes(",") ? args[k].split(",").map(Number) : Number(args[k]);
  const crew = Array.from({ length: threads }, () => new Worker(fileURLToPath(import.meta.url), { workerData: { bumps, wisps, bends, look: LOOK } }));
  const ask = <T,>(w: Worker, msg: Order) => new Promise<T>((ok, no) => {
    const done = (m: T) => { w.off("error", no); ok(m); };
    w.once("message", done); w.once("error", no);
    w.postMessage(msg);
  });
  await Promise.all(crew.map((w, i) => ask(w, { do: "tiles", z0: Math.floor((i * TN) / threads), z1: Math.floor(((i + 1) * TN) / threads) })));
  for (const b of [bumps, wisps, bends]) closeTile(new Uint8Array(b));
  say("noise tiles");

  const other: Record<string, number> = {}; // for trying things: --set.soft=0.5
  for (const k in args) if (k.startsWith("set.")) other[k.slice(4)] = Number(args[k]);
  if (args.cast) {
    const specs = args.cast.split(",").map((n) => ({ ...layoutSky().find((q) => q.name === n)!, ...other }));
    const seeds = (args.seeds ?? "1,2,3,4,5,6,7,8,9,10,11,12").split(",").map(Number), cols = Number(args.cols ?? (specs.length > 1 ? seeds.length : 4));
    const wide = Number(args.wide ?? 480), high = Number(args.high ?? 400), fov = Number(args.fov ?? 40), up = Number(args.up ?? 15);
    const todo = specs.flatMap((spec, r) => seeds.map((seed, i) => ({ spec: { ...spec, seed }, i: r * seeds.length + i }))), parts: OverlayOptions[] = [];
    await Promise.all(crew.map(async (w) => {
      for (let t = todo.shift(); t; t = todo.shift()) {
        const look = args.up ? up : Math.atan((t.spec.base + t.spec.h / 2) / t.spec.dist) / RAD;
        const pic = await ask<Uint8Array>(w, { do: "cast", a: [t.spec, t.spec.az, look, fov, wide, high, 3] });
        parts.push({ input: Buffer.from(pic), raw: { width: wide, height: high, channels: 3 }, left: (t.i % cols) * wide, top: Math.floor(t.i / cols) * high });
      }
    }));
    await sharp({ create: { width: cols * wide, height: Math.ceil(parts.length / cols) * high, channels: 3, background: "#000" } }).composite(parts).jpeg({ quality: 92 }).toFile(join(into, args.to ?? "cast.jpg"));
    say(args.to ?? "cast.jpg");
    for (const w of crew) w.terminate();
    return;
  }

  const grow = async (specs: Spec[]) => {
    const size = (q: Spec) => (q.w * q.h * q.deep) / (q.px ?? q.dist / 652) ** 3;
    const queue = [...specs].sort((a, b) => size(b) - size(a)), baked: Baked[] = [];
    await Promise.all(crew.map(async (w) => {
      for (let q = queue.shift(); q; q = queue.shift()) {
        const t = performance.now(), b = await ask<Baked>(w, { do: "bake", spec: q });
        baked.push(b);
        if (args.talk) say(`  ${b.name}: ${b.balls} balls, grid ${b.nx} x ${b.ny} x ${b.nz}, az ${(b.az + b.azFrom).toFixed(0)}..${(b.az + b.azTo).toFixed(0)}, el ${b.elFrom.toFixed(1)}..${b.elTo.toFixed(1)}, ${((performance.now() - t) / 1000).toFixed(1)} s`);
      }
    }));
    return baked.sort((a, b) => a.dist - b.dist);
  };
  const paint = async (sky: boolean, clouds: Baked[], W: number, H: number, x0: number, x1: number, y0: number, y1: number) => {
    const list: number[] = [];
    for (let y = y0; y < y1; y += 32) for (let x = x0; x < x1; x += 32) list.push(x, y, Math.min(32, x1 - x), Math.min(32, y1 - y));
    const tiles = new Int32Array(new SharedArrayBuffer(list.length * 4)); tiles.set(list);
    const job: Job = {
      sky, W, H, clouds, tiles, count: new Int32Array(new SharedArrayBuffer(4)), out: new Float32Array(new SharedArrayBuffer(W * H * 16)),
      min: Number(args.min ?? 4), max: Number(args.max ?? (sky ? 12 : 10)),
    };
    await Promise.all(crew.map((w) => ask(w, { do: "paint", job })));
    return job.out;
  };
  const save = async (light: Float32Array, W: number, H: number, round: boolean, file: string) => {
    const flat = finish(light, W, H, round);
    if (args.raw) await sharp(flat, { raw: { width: W, height: H, channels: 4 } }).png({ compressionLevel: 3 }).toFile(join(into, file.replace(".webp", "-raw.png")));
    await sharp(flat, { raw: { width: W, height: H, channels: 4 } }).webp(WEBP).toFile(join(into, file));
    // half the size for a phone, and saved smaller
    await sharp(join(into, file)).resize({ width: W / 2, kernel: "lanczos3" }).webp({ quality: 78, alphaQuality: 82, effort: 6, smartSubsample: true }).toFile(join(into, file.replace(".webp", "-small.webp")));
    say(`${file}: ${Math.round(statSync(join(into, file)).size / 1024)} KB`);
    return (await sharp(join(into, file)).ensureAlpha().raw().toBuffer()) as Buffer;
  };
  const jpeg = (pic: Buffer, width: number, height: number, file: string) =>
    sharp(pic, { raw: { width, height, channels: 3 } }).jpeg({ quality: 93, chromaSubsampling: "4:4:4" }).toFile(join(into, file));

  if (args.only !== "puffs") {
    const W = Math.round(SKY_W * scale), H = Math.round(SKY_H * scale);
    let specs = layoutSky();
    if (args.solo) specs = specs.filter((q) => args.solo.split(",").includes(q.name));
    const clouds = await grow(specs);
    say(`sky: ${clouds.length} clouds grown`);
    let x0 = 0, x1 = W, y0 = 0, y1 = H;
    if (args.window) {
      const [a0, a1, e0, e1] = args.window.split(",").map(Number);
      x0 = Math.floor((a0 / 360 + 0.5) * W); x1 = Math.ceil((a1 / 360 + 0.5) * W);
      y0 = Math.max(0, Math.floor(rowOf(e1) * H)); y1 = Math.min(H, Math.ceil(rowOf(e0) * H));
    }
    const light = await paint(true, clouds, W, H, x0, x1, y0, y1);
    say("sky: painted");
    const seen = await save(light, W, H, true, args.window || args.solo ? "draft-sky.webp" : "sky.webp");
    if (args.look) for (const v of (args.views ?? "-90,-38,0,45,180,0:30").split(",")) {
      const [az, up] = `${v}:0`.split(":").map(Number);
      await jpeg(view(seen, W, H, az, up, 1600, 900), 1600, 900, `${args.tag ?? ""}view-${az}${up ? `-up${up}` : ""}.jpg`);
    }
  }
  if (args.only !== "sky") {
    const W = Math.round(PUFF_W * scale), H = Math.round(PUFF_H * scale);
    let specs = layoutPuffs();
    if (args.seeds) specs.forEach((q, i) => (q.seed = Number(args.seeds.split(",")[i]) || q.seed));
    if (args.cell) specs = specs.filter((q) => args.cell.split(",").includes(String(q.cell))).map((q) => ({ ...q, ...other }));
    const clouds = await grow(specs);
    say(`puffs: ${clouds.length} clouds grown`);
    const light = await paint(false, clouds, W, H, 0, W, 0, H);
    say("puffs: painted");
    const seen = await save(light, W, H, false, args.cell ? "draft-puffs.webp" : "puffs.webp");
    if (args.look) {
      const [pic, w, h] = puffView(seen, W, H);
      await jpeg(pic, w, h, args.cell ? `${args.tag ?? "draft-"}puffs-view.jpg` : "puffs-view.jpg");
    }
  }
  for (const w of crew) w.terminate();
}

// ------------------------------------------------------------------------------------------------ 10. saving

const WEBP = { quality: 96, alphaQuality: 100, smartSubsample: true, effort: 5, exact: true };

/**
 * Turns light times transparency (what the marching gives) into what the shop loads: sRGB of (light / 1.5), not
 * multiplied by the transparency, with the colour of each edge carried outwards under the see-through parts.
 */
function finish(p: Float32Array, W: number, H: number, round: boolean): Buffer {
  // ever smaller copies, each cell holding the colours of the four below it, weighted by how solid they are
  const levels: { w: number; h: number; d: Float32Array }[] = [];
  let w = W, h = H;
  let d = new Float32Array(W * H * 4);
  for (let i = 0; i < p.length; i += 4) {
    const a = p[i + 3], k = a > 0.0005 ? Math.min(1, a * 6) / a : 0;
    d[i] = p[i] * k; d[i + 1] = p[i + 1] * k; d[i + 2] = p[i + 2] * k; d[i + 3] = a * k;
  }
  levels.push({ w, h, d });
  while (w > 2 && h > 2) {
    const w2 = Math.ceil(w / 2), h2 = Math.ceil(h / 2), e = new Float32Array(w2 * h2 * 4);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4, j = ((y >> 1) * w2 + (x >> 1)) * 4;
        for (let k = 0; k < 4; k++) e[j + k] += d[i + k];
      }
    for (let i = 0; i < e.length; i += 4) if (e[i + 3] > 1) { const q = 1 / e[i + 3]; e[i] *= q; e[i + 1] *= q; e[i + 2] *= q; e[i + 3] = 1; }
    levels.push({ w: w2, h: h2, d: e });
    w = w2; h = h2; d = e;
  }
  for (let l = levels.length - 2; l >= 0; l--) {
    const a = levels[l], b = levels[l + 1];
    for (let y = 0; y < a.h; y++)
      for (let x = 0; x < a.w; x++) {
        const i = (y * a.w + x) * 4, miss = 1 - a.d[i + 3];
        if (miss <= 0) continue;
        const u = (x - 0.5) / 2, v = clamp((y - 0.5) / 2, 0, b.h - 1);
        let u0 = Math.floor(u); const fu = u - u0;
        const v0 = Math.floor(v), fv = v - v0, v1 = Math.min(b.h - 1, v0 + 1);
        let u1 = u0 + 1;
        if (round) { u0 = (u0 + b.w) % b.w; u1 = u1 % b.w; } else { u0 = clamp(u0, 0, b.w - 1); u1 = clamp(u1, 0, b.w - 1); }
        for (let k = 0; k < 4; k++) {
          const c = mix(mix(b.d[(v0 * b.w + u0) * 4 + k], b.d[(v0 * b.w + u1) * 4 + k], fu), mix(b.d[(v1 * b.w + u0) * 4 + k], b.d[(v1 * b.w + u1) * 4 + k], fu), fv);
          a.d[i + k] += miss * c;
        }
      }
  }
  // a touch of sharpening, as every camera does: each pixel moves a little away from the mean of its neighbours
  const out = Buffer.alloc(W * H * 4), full = levels[0].d, bright = new Float32Array(W * H);
  for (let i = 0; i < bright.length; i++) bright[i] = full[i * 4 + 1] / Math.max(1e-6, full[i * 4 + 3]);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const j = y * W + x, i = j * 4;
      const l = round ? y * W + ((x + W - 1) % W) : y * W + Math.max(0, x - 1), r = round ? y * W + ((x + 1) % W) : y * W + Math.min(W - 1, x + 1);
      const u = y > 0 ? -W : 0, d = y < H - 1 ? W : 0;
      const mean = 0.25 * bright[j] + 0.125 * (bright[l] + bright[r] + bright[j + u] + bright[j + d]) + 0.0625 * (bright[l + u] + bright[r + u] + bright[l + d] + bright[r + d]);
      const crisp = 1 + (LOOK.sharp * clamp(bright[j] - mean, -0.08, 0.08)) / Math.max(0.05, bright[j]);
      const q = crisp / Math.max(1e-6, full[i + 3]) / 1.5;
      for (let k = 0; k < 3; k++) out[i + k] = toByte(full[i + k] * q);
      out[i + 3] = Math.round(clamp(p[i + 3], 0, 1) * 255);
    }
  return out;
}

// ------------------------------------------------------------------------------------------------ 11. views

const LIN = Float64Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });

/** An ordinary camera picture, 50 degrees from top to bottom, made from the saved sky the way the shop does it. */
function view(sky: Buffer, W: number, H: number, az: number, up: number, vw: number, vh: number): Buffer {
  const out = Buffer.alloc(vw * vh * 3);
  const f = Math.tan(25 * RAD), ca = Math.cos(az * RAD), sa = Math.sin(az * RAD), cu = Math.cos(up * RAD), su = Math.sin(up * RAD);
  const sx = Math.sin(LOOK.sunAz * RAD) * Math.cos(LOOK.sunEl * RAD), sy = Math.sin(LOOK.sunEl * RAD), sz = -Math.cos(LOOK.sunAz * RAD) * Math.cos(LOOK.sunEl * RAD);
  const col = [0, 0, 0, 0];
  for (let y = 0; y < vh; y++)
    for (let x = 0; x < vw; x++) {
      const px = ((x + 0.5) / vw * 2 - 1) * f * (vw / vh), py = (1 - (y + 0.5) / vh * 2) * f;
      // ahead, then tipped up, then turned
      const y1 = py * cu + su, z1 = -cu + py * su;
      let dx = px * ca - z1 * sa, dy = y1, dz = px * sa + z1 * ca;
      const l = 1 / Math.hypot(dx, dy, dz); dx *= l; dy *= l; dz *= l;
      const water = dy < 0;
      const e = Math.asin(Math.abs(dy)) / RAD, a = Math.atan2(dx, -dz) / RAD;
      const b = blue(Math.abs(dy));
      const c = dx * sx + Math.abs(dy) * sy + dz * sz;
      const ang = Math.acos(clamp(c, -1, 1)) / RAD;
      const glow = 0.55 * Math.exp(-ang / 3.2) + 0.2 * Math.exp(-ang / 13) + 6 * (1 - smooth(0.75, 1.15, ang));
      const u = (a / 360 + 0.5) * W - 0.5, v = clamp(rowOf(e) * H - 0.5, 0, H - 1.001);
      const u0 = Math.floor(u), fu = u - u0, v0 = Math.floor(v), fv = v - v0;
      const i00 = (v0 * W + ((u0 + W) % W)) * 4, i10 = (v0 * W + ((u0 + 1 + W) % W)) * 4;
      const i01 = i00 + W * 4, i11 = i10 + W * 4;
      for (let k = 0; k < 4; k++) {
        const g = k < 3 ? (n: number) => LIN[sky[n + k]] * 1.5 : (n: number) => sky[n + 3] / 255;
        col[k] = mix(mix(g(i00), g(i10), fu), mix(g(i01), g(i11), fu), fv);
      }
      const o = (y * vw + x) * 3, dark = water ? 0.86 : 1;
      const sunc = [1, 0.97, 0.9];
      for (let k = 0; k < 3; k++) out[o + k] = toByte(roll(mix(b[k] + glow * sunc[k], col[k], col[3]) * dark));
    }
  return out;
}

/** The six puffs on mid blue as they are, and below them each at three times its size, to look at the edges. */
function puffView(p: Buffer, W: number, H: number): [Buffer, number, number] {
  const sky = blue(0.3), cw = W / 2, ch = H / 3, w = W + cw * 3 * 2, h = Math.max(H, ch * 3 * 3), out = Buffer.alloc(w * h * 3);
  const put = (x0: number, y0: number, zoom: number, sx: number, sy: number, sw: number, sh: number) => {
    for (let y = 0; y < sh * zoom; y++)
      for (let x = 0; x < sw * zoom; x++) {
        const u = clamp((x + 0.5) / zoom - 0.5, 0, sw - 1.001) + sx, v = clamp((y + 0.5) / zoom - 0.5, 0, sh - 1.001) + sy;
        const u0 = Math.floor(u), v0 = Math.floor(v), fu = u - u0, fv = v - v0, i = (v0 * W + u0) * 4, j = i + W * 4;
        const m = (k: number, f: (n: number) => number) => mix(mix(f(i + k), f(i + 4 + k), fu), mix(f(j + k), f(j + 4 + k), fu), fv);
        const a = m(3, (n) => p[n] / 255), o = ((y0 + y) * w + x0 + x) * 3;
        for (let k = 0; k < 3; k++) out[o + k] = toByte(roll(mix(sky[k], m(k, (n) => LIN[p[n]] * 1.5), a)));
      }
  };
  put(0, 0, 1, 0, 0, W, H);
  for (let i = 0; i < 6; i++) put(W + (i % 2) * cw * 3, Math.floor(i / 2) * ch * 3, 3, (i % 2) * cw, Math.floor(i / 2) * ch, cw, ch);
  return [out, w, h];
}

function blue(s: number): number[] {
  const a = smooth(0, 0.28, s), b = smooth(0.2, 0.95, s);
  const lo = [0.74, 0.88, 0.97], mid = [0.22, 0.5, 0.9], hi = [0.055, 0.22, 0.62];
  return lo.map((v, k) => mix(mix(v, mid[k], a), hi[k], b));
}
const roll = (x: number) => (x < 0.8 ? x : 0.8 + 0.2 * (1 - Math.exp(-(x - 0.8) / 0.2)));
const toSrgb = (x: number) => (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055);
const toByte = (x: number) => Math.round(clamp(toSrgb(clamp(x, 0, 1)), 0, 1) * 255);

if (isMainThread) {
  await main();
} else {
  Object.assign(LOOK, workerData.look);
  BUMPS = new Uint8Array(workerData.bumps);
  WISPS = new Uint8Array(workerData.wisps);
  BENDS = new Uint8Array(workerData.bends);
  parentPort!.on("message", (m: Order) => {
    if (m.do === "tiles") { fillBumps(BUMPS, m.z0, m.z1); fillWisps(WISPS, m.z0, m.z1, 4, 0.55); fillWisps(BENDS, m.z0, m.z1, 2, 0.3); parentPort!.postMessage(1); }
    if (m.do === "bake") parentPort!.postMessage(bake(m.spec));
    if (m.do === "cast") parentPort!.postMessage(cast(...m.a));
    if (m.do === "paint") {
      const j: Job = m.job;
      for (;;) {
        const i = Atomics.add(j.count, 0, 1) * 4;
        if (i >= j.tiles.length) break;
        (j.sky ? paintSkyTile : paintPuffTile)(j, j.tiles[i], j.tiles[i + 1], j.tiles[i + 2], j.tiles[i + 3]);
      }
      cur = null;
      parentPort!.postMessage(1);
    }
  });
}
