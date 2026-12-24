"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";

/**
 * The pictures inside the Numogram's zones, painted once in the browser:
 * a ball of energy for each syzygy's light, and for each zone the body the
 * Lemurian Planetwork gives it (Zone-0 the Sun, Zone-1 Mercury ... Zone-9
 * Pluto), lit from the upper left like the rest of the drawing.
 *
 * Every picture is worked out pixel by pixel from 3D noise on a sphere (so
 * there is no seam), turned into a small image, and kept for the visit. The
 * work is done one body at a time when the browser is idle, energy first
 * (the page opens on energy), so the page never stalls for it.
 *
 * The colours keep to the site's palette: no purple, orange or brown, so
 * Mars is red, and Jupiter and Saturn are bands of cream, pale gold and
 * steel instead of tan.
 */

type V3 = [number, number, number];
type RGB = [number, number, number];
type RGBA = [number, number, number, number];

export type Body = { href: string; extent: number };
export type Art = { planet: (Body | undefined)[]; energy: Record<string, string | undefined> };

// ------------------------------------------------------------------- noise

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Improved Perlin noise in 3D, about -1 to 1. */
function makeNoise(seed: number) {
  const rnd = mulberry(seed);
  const perm = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  const p = new Uint8Array(512);
  for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  const lerp = (a: number, b: number, t: number) => a + t * (b - a);
  const grad = (h: number, x: number, y: number, z: number) => {
    const k = h & 15;
    const u = k < 8 ? x : y;
    const v = k < 4 ? y : k === 12 || k === 14 ? x : z;
    return (k & 1 ? -u : u) + (k & 2 ? -v : v);
  };
  return (x: number, y: number, z: number) => {
    const fx = Math.floor(x);
    const fy = Math.floor(y);
    const fz = Math.floor(z);
    const X = fx & 255;
    const Y = fy & 255;
    const Z = fz & 255;
    x -= fx;
    y -= fy;
    z -= fz;
    const u = fade(x);
    const v = fade(y);
    const w = fade(z);
    const A = p[X] + Y;
    const AA = p[A] + Z;
    const AB = p[A + 1] + Z;
    const B = p[X + 1] + Y;
    const BA = p[B] + Z;
    const BB = p[B + 1] + Z;
    return lerp(
      lerp(lerp(grad(p[AA], x, y, z), grad(p[BA], x - 1, y, z), u), lerp(grad(p[AB], x, y - 1, z), grad(p[BB], x - 1, y - 1, z), u), v),
      lerp(lerp(grad(p[AA + 1], x, y, z - 1), grad(p[BA + 1], x - 1, y, z - 1), u), lerp(grad(p[AB + 1], x, y - 1, z - 1), grad(p[BB + 1], x - 1, y - 1, z - 1), u), v),
      w,
    );
  };
}

type Noise = ReturnType<typeof makeNoise>;

/** Layers of noise, finer and fainter each time; about -1 to 1. */
function fbm(n: Noise, x: number, y: number, z: number, oct: number) {
  let sum = 0;
  let amp = 0.5;
  let f = 1;
  let norm = 0;
  for (let i = 0; i < oct; i++) {
    sum += amp * n(x * f, y * f, z * f);
    norm += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return (sum / norm) * 1.6;
}

// ------------------------------------------------------------------ colour

const hex = (h: string): RGB => {
  const m = /^#?([0-9a-f]{6})$/i.exec(h.trim());
  const v = m ? parseInt(m[1], 16) : 0xffffff;
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
};
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const scale = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];

/** A colour ramp: stops at 0..1, read at t (clamped). */
function ramp(stops: [number, string][]) {
  const s = stops.map(([t, c]) => [t, hex(c)] as [number, RGB]);
  return (t: number): RGB => {
    const x = clamp01(t);
    for (let i = 1; i < s.length; i++) {
      if (x <= s[i][0]) {
        const [t0, c0] = s[i - 1];
        const [t1, c1] = s[i];
        return mix(c0, c1, (x - t0) / (t1 - t0 || 1));
      }
    }
    return s[s.length - 1][1];
  };
}

const WHITE: RGB = [255, 255, 255];

// ----------------------------------------------------------------- painter

const LIGHT: V3 = (() => {
  const v: V3 = [-0.55, -0.6, 0.58];
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
})();
const HALF: V3 = (() => {
  const v: V3 = [LIGHT[0], LIGHT[1], LIGHT[2] + 1];
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
})();

type Surface = { c: RGB; glow?: number; spec?: number };
type Ring = { rgba: RGBA; z: number } | null;

type Paint = {
  /** the disc in pixels across */
  px: number;
  /** how far the picture reaches past the disc, in radii (rings, corona) */
  extent: number;
  /** turns the planet on the page, degrees (rings and bands lean with it) */
  tilt?: number;
  /** tips the north pole toward the viewer, degrees */
  lean?: number;
  /** turns the planet on its axis, radians */
  spin?: number;
  ambient?: number;
  atmo?: RGB;
  atmoW?: number;
  surface: (s: V3, n: V3) => Surface;
  /** something round the disc, drawn before it: a corona */
  behind?: (x: number, y: number, d: number) => RGBA | null;
  /** rings in the planet's own equator */
  ring?: (rho: number, x: number, y: number) => RGBA | null;
};

/** Paints one body into a canvas, and gives back its picture as a data URL. */
function paint(o: Paint): Body {
  const size = Math.round(o.px * o.extent);
  const cv = document.createElement("canvas");
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext("2d");
  if (!ctx) return { href: "", extent: o.extent };
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const half = size / 2;
  const pxPerUnit = half / o.extent;
  const tilt = ((o.tilt ?? 0) * Math.PI) / 180;
  const lean = ((o.lean ?? 0) * Math.PI) / 180;
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);
  const cl = Math.cos(lean);
  const sl = Math.sin(lean);
  const cs = Math.cos(o.spin ?? 0);
  const ss = Math.sin(o.spin ?? 0);
  const amb = o.ambient ?? 0.07;

  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const X = (i + 0.5 - half) / pxPerUnit;
      const Y = (j + 0.5 - half) / pxPerUnit;
      const d = Math.hypot(X, Y);
      // the page turn: work in the planet's own upright frame
      const x = X * ct + Y * st;
      const y = -X * st + Y * ct;

      let out: RGBA = [0, 0, 0, 0];
      const over = (c: RGBA) => {
        const a = c[3];
        const ia = out[3] * (1 - a);
        const na = a + ia;
        if (na <= 0) return;
        out = [(c[0] * a + out[0] * ia) / na, (c[1] * a + out[1] * ia) / na, (c[2] * a + out[2] * ia) / na, na];
      };

      if (o.behind && d > 0.96) {
        const b = o.behind(X, Y, d);
        if (b) over(b);
      }

      // the ring plane: for this point on the page, where the ring lies and how far toward us
      let ring: Ring = null;
      if (o.ring && Math.abs(sl) > 0.01) {
        const z = (y * cl) / sl;
        const rho = Math.hypot(x, y, z);
        const r = o.ring(rho, x, y);
        if (r) ring = { rgba: r, z };
      }

      const cov = clamp01((1 - d) * pxPerUnit + 0.5);
      const zs = Math.sqrt(Math.max(0, 1 - d * d));
      if (ring && (cov < 1 || ring.z < zs)) over(ring.rgba);

      if (cov > 0) {
        // the normal on the page (lighting is in page space); past the rim, on the rim
        const n: V3 = d > 1 ? [X / d, Y / d, 0] : [X, Y, zs];
        // the point on the planet itself: undo the page turn, then the lean, then the spin
        const bx = x;
        const by = y * cl - zs * sl;
        const bz = y * sl + zs * cl;
        const s: V3 = [bx * cs + bz * ss, by, -bx * ss + bz * cs];
        const f = o.surface(s, n);
        const diff = Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
        const lit = amb + (1 - amb) * Math.pow(diff, 0.85);
        const glow = f.glow ?? 0;
        let c = mix(scale(f.c, lit), f.c, glow);
        if (f.spec) {
          const h = Math.max(0, n[0] * HALF[0] + n[1] * HALF[1] + n[2] * HALF[2]);
          c = mix(c, WHITE, f.spec * Math.pow(h, 42));
        }
        if (o.atmo && o.atmoW) {
          const fres = Math.pow(1 - zs, 2.4);
          const wrap = clamp01(n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2] + 0.45);
          c = mix(c, o.atmo, clamp01(fres * o.atmoW * (0.25 + 0.75 * wrap)));
        }
        over([c[0], c[1], c[2], cov]);
      }

      if (ring && ring.z >= zs) over(ring.rgba);

      const k = (j * size + i) * 4;
      data[k] = out[0];
      data[k + 1] = out[1];
      data[k + 2] = out[2];
      data[k + 3] = Math.round(out[3] * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  return { href: cv.toDataURL("image/webp", 0.92), extent: o.extent };
}

/** Craters scattered over a sphere: a darker floor inside a brighter rim. */
function craters(seed: number, count: number, minR: number, maxR: number) {
  const rnd = mulberry(seed);
  const list = Array.from({ length: count }, () => {
    const u = rnd() * 2 - 1;
    const t = rnd() * Math.PI * 2;
    const r = Math.sqrt(1 - u * u);
    return { c: [r * Math.cos(t), u, r * Math.sin(t)] as V3, r: minR + Math.pow(rnd(), 2.2) * (maxR - minR) };
  });
  return (s: V3) => {
    let v = 0;
    for (const k of list) {
      const dot = s[0] * k.c[0] + s[1] * k.c[1] + s[2] * k.c[2];
      if (dot < 0.6) continue;
      const a = Math.acos(Math.min(1, dot)) / k.r;
      if (a < 0.85) v -= 0.16 * (1 - a * 0.4);
      else if (a < 1.12) v += 0.13 * (1 - Math.abs(a - 0.98) / 0.14);
    }
    return v;
  };
}

// ----------------------------------------------------------------- bodies

const PX = 200;

function sun(): Body {
  const n = makeNoise(10);
  const col = ramp([
    [0, "#ffcf2e"],
    [0.55, "#ffe676"],
    [1, "#fffbe9"],
  ]);
  return paint({
    px: PX,
    extent: 1.8,
    surface: (s, nn) => {
      const g = fbm(n, s[0] * 9, s[1] * 9, s[2] * 9, 4);
      const spots = smooth(0.42, 0.6, fbm(n, s[0] * 2.4 + 9, s[1] * 2.4, s[2] * 2.4, 3)) * 0.35;
      const limb = Math.pow(nn[2], 0.55);
      return { c: scale(col(limb * 0.9 + g * 0.12), 1 - spots), glow: 1 };
    },
    behind: (x, y, d) => {
      const ang = Math.atan2(y, x);
      const rays = 0.55 + 0.45 * fbm(n, Math.cos(ang) * 3 + 20, Math.sin(ang) * 3, d * 1.4, 3);
      const a = Math.exp(-(d - 1) * 3.4) * clamp01(rays) * 0.95;
      return a < 0.004 ? null : [...mix(hex("#ffe15a"), hex("#fff6c4"), clamp01(1.4 - d)), a] as RGBA;
    },
  });
}

function mercury(): Body {
  const n = makeNoise(11);
  const cr = craters(111, 46, 0.05, 0.24);
  const col = ramp([
    [0, "#4f5357"],
    [0.5, "#878c90"],
    [1, "#c9cdd0"],
  ]);
  return paint({
    px: PX,
    extent: 1,
    spin: 0.6,
    ambient: 0.05,
    surface: (s) => ({ c: col(0.5 + 0.42 * fbm(n, s[0] * 3.2, s[1] * 3.2, s[2] * 3.2, 5) + cr(s)) }),
  });
}

function venus(): Body {
  const n = makeNoise(12);
  const col = ramp([
    [0, "#e2d48a"],
    [0.45, "#efe4ad"],
    [1, "#fffae6"],
  ]);
  return paint({
    px: PX,
    extent: 1,
    tilt: -8,
    ambient: 0.08,
    atmo: hex("#fff3c8"),
    atmoW: 0.75,
    surface: (s) => {
      const w = fbm(n, s[0] * 1.6, s[1] * 1.6, s[2] * 1.6, 3);
      const v = fbm(n, s[0] * 1.5 + w, s[1] * 5 + w * 1.4, s[2] * 1.5, 5);
      return { c: col(0.5 + 0.45 * v) };
    },
  });
}

function earth(): Body {
  const n = makeNoise(13);
  const c2 = makeNoise(31);
  const ocean = ramp([
    [0, "#082a63"],
    [1, "#1f6dd0"],
  ]);
  const land = ramp([
    [0, "#2c7432"],
    [0.5, "#57a147"],
    [1, "#a2c98a"],
  ]);
  return paint({
    px: PX,
    extent: 1,
    tilt: -23,
    spin: 2.2,
    ambient: 0.06,
    atmo: hex("#74b8ff"),
    atmoW: 1.1,
    surface: (s) => {
      const h = fbm(n, s[0] * 1.7, s[1] * 1.7, s[2] * 1.7, 6);
      const ice = Math.abs(s[1]) > 0.84 + 0.05 * fbm(n, s[0] * 6, s[1] * 6, s[2] * 6, 2);
      let c: RGB;
      let spec = 0;
      if (ice) c = hex("#f2f7fb");
      else if (h > 0.08) {
        c = land(clamp01((h - 0.08) * 2.6));
        if (h > 0.5) c = mix(c, hex("#b4bab2"), smooth(0.5, 0.7, h));
      } else {
        c = ocean(clamp01((h + 0.55) / 0.63));
        spec = 0.65;
      }
      const sw = fbm(c2, s[0] * 1.3, s[1] * 1.3, s[2] * 1.3, 2);
      const cloud = smooth(0.1, 0.48, fbm(c2, s[0] * 2.6 + sw, s[1] * 3.4, s[2] * 2.6 - sw, 5));
      return { c: mix(c, WHITE, cloud * 0.92), spec: spec * (1 - cloud) };
    },
  });
}

function mars(): Body {
  const n = makeNoise(14);
  const col = ramp([
    [0, "#5e131b"],
    [0.35, "#a52e37"],
    [0.7, "#d1474f"],
    [1, "#ef8188"],
  ]);
  return paint({
    px: PX,
    extent: 1,
    tilt: -25,
    spin: 1.1,
    ambient: 0.05,
    atmo: hex("#ff9aa2"),
    atmoW: 0.35,
    surface: (s) => {
      let c = col(0.52 + 0.45 * fbm(n, s[0] * 2.3, s[1] * 2.3, s[2] * 2.3, 6));
      const maria = smooth(0.12, 0.38, fbm(n, s[0] * 1.1 + 3, s[1] * 1.1, s[2] * 1.1, 3));
      c = scale(c, 1 - 0.32 * maria);
      if (s[1] < -0.86 + 0.04 * fbm(n, s[0] * 8, s[1] * 8, s[2] * 8, 2)) c = hex("#f7f2f2");
      return { c };
    },
  });
}

function jupiter(): Body {
  const n = makeNoise(15);
  const band = ramp([
    [0, "#f5eed6"],
    [0.18, "#e7d898"],
    [0.32, "#f8f3e2"],
    [0.47, "#a9b4bf"],
    [0.6, "#efe6c4"],
    [0.76, "#dccb88"],
    [0.88, "#c7ced5"],
    [1, "#f5eed6"],
  ]);
  return paint({
    px: PX,
    extent: 1,
    tilt: -3,
    spin: 0.4,
    ambient: 0.06,
    atmo: hex("#f6f0dc"),
    atmoW: 0.3,
    surface: (s) => {
      const turb = fbm(n, s[0] * 3, s[1] * 9, s[2] * 3, 5);
      const lat = s[1];
      const t = (((lat * 3.1 + turb * 0.09) % 1) + 1) % 1;
      let c = band(t);
      c = mix(c, WHITE, smooth(0.35, 0.8, fbm(n, s[0] * 7, s[1] * 22, s[2] * 7, 3)) * 0.18);
      // the great spot, a storm south of the equator
      const lon = Math.atan2(s[0], s[2]);
      const dx = (lon - 0.35) / 0.34;
      const dy = (lat - 0.36) / 0.11;
      const q = dx * dx + dy * dy;
      if (q < 1.25) {
        const swirl = 0.5 + 0.5 * Math.sin(Math.atan2(dy, dx) * 2 + q * 6);
        c = mix(c, mix(hex("#c94653"), hex("#ee8a93"), swirl * 0.6), clamp01((1.25 - q) * 1.6) * 0.92);
      }
      return { c };
    },
  });
}

function saturn(): Body {
  const n = makeNoise(16);
  const band = ramp([
    [0, "#f2e8bd"],
    [0.3, "#e3d38d"],
    [0.55, "#f7f0d5"],
    [0.8, "#e8dba3"],
    [1, "#f2e8bd"],
  ]);
  const ringCol = ramp([
    [0, "#9da3a6"],
    [0.4, "#e8dfbd"],
    [0.75, "#f3ecd2"],
    [1, "#cfd2cf"],
  ]);
  return paint({
    px: PX,
    extent: 2.3,
    tilt: -17,
    lean: 24,
    ambient: 0.07,
    atmo: hex("#f8f1d6"),
    atmoW: 0.3,
    surface: (s) => {
      const turb = fbm(n, s[0] * 3, s[1] * 7, s[2] * 3, 4);
      const t = (((s[1] * 2.2 + turb * 0.05) % 1) + 1) % 1;
      return { c: band(t) };
    },
    ring: (rho) => {
      if (rho < 1.24 || rho > 2.27) return null;
      if (rho > 1.95 && rho < 2.03) return null; // the Cassini Division
      if (rho > 2.19 && rho < 2.21) return null; // the Encke Gap
      const fine = 0.5 + 0.5 * Math.sin(rho * 140) * Math.sin(rho * 37);
      const a = rho < 1.53 ? 0.32 : rho < 1.95 ? 0.9 : 0.72;
      const c = ringCol(clamp01((rho - 1.24) / 1.03));
      return [...scale(c, 0.88 + 0.12 * fine), a * (0.85 + 0.15 * fine)] as RGBA;
    },
  });
}

function uranus(): Body {
  const n = makeNoise(17);
  const col = ramp([
    [0, "#79d4dc"],
    [1, "#cbf6f4"],
  ]);
  return paint({
    px: PX,
    extent: 1.95,
    tilt: 72,
    lean: 52,
    ambient: 0.08,
    atmo: hex("#c4f7ff"),
    atmoW: 0.8,
    surface: (s) => ({ c: col(0.62 + 0.18 * Math.sin(s[1] * 5) + 0.12 * fbm(n, s[0] * 2, s[1] * 6, s[2] * 2, 3)) }),
    ring: (rho) => {
      const bands = [1.62, 1.7, 1.86];
      for (const b of bands) if (Math.abs(rho - b) < 0.018) return [200, 236, 240, 0.55];
      return null;
    },
  });
}

function neptune(): Body {
  const n = makeNoise(18);
  const col = ramp([
    [0, "#132c85"],
    [0.5, "#2856d2"],
    [1, "#4f8bff"],
  ]);
  return paint({
    px: PX,
    extent: 1,
    tilt: -28,
    spin: 0.9,
    ambient: 0.07,
    atmo: hex("#86b6ff"),
    atmoW: 0.9,
    surface: (s) => {
      let c = col(0.5 + 0.35 * fbm(n, s[0] * 2.2, s[1] * 6, s[2] * 2.2, 4) + 0.12 * Math.sin(s[1] * 7));
      const lon = Math.atan2(s[0], s[2]);
      const dx = (lon + 0.35) / 0.3;
      const dy = (s[1] - 0.32) / 0.1;
      const q = dx * dx + dy * dy;
      if (q < 1) c = mix(c, hex("#0c1f5c"), (1 - q) * 0.85);
      const streak = smooth(0.5, 0.78, fbm(n, s[0] * 3 + 7, s[1] * 16, s[2] * 3, 4));
      return { c: mix(c, hex("#f2f7ff"), streak * 0.75) };
    },
  });
}

function pluto(): Body {
  const n = makeNoise(19);
  const cr = craters(119, 18, 0.05, 0.16);
  const col = ramp([
    [0, "#5f6469"],
    [0.5, "#9a9fa3"],
    [1, "#d6d9db"],
  ]);
  const heart: V3 = [0.18, 0.22, 0.958];
  return paint({
    px: PX,
    extent: 1,
    ambient: 0.05,
    atmo: hex("#d8e6f0"),
    atmoW: 0.18,
    surface: (s) => {
      let c = col(0.48 + 0.4 * fbm(n, s[0] * 2.6, s[1] * 2.6, s[2] * 2.6, 5) + cr(s));
      const a = Math.acos(Math.min(1, s[0] * heart[0] + s[1] * heart[1] + s[2] * heart[2]));
      const edge = 0.6 + 0.14 * fbm(n, s[0] * 3.4, s[1] * 3.4, s[2] * 3.4, 3);
      if (a < edge) c = mix(c, hex("#f5f5f2"), smooth(edge, edge - 0.12, a) * 0.9);
      return { c };
    },
  });
}

const PAINTERS = [sun, mercury, venus, earth, mars, jupiter, saturn, uranus, neptune, pluto];

/** A ball of energy in one light: a white-hot core, electric veins, and a corona of the same. */
function energy(light: string): string {
  const size = 160;
  const extent = 1.55;
  const cv = document.createElement("canvas");
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext("2d");
  if (!ctx) return "";
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const half = size / 2;
  const col = hex(light);
  const n = makeNoise(7 + Math.round(col[0] + col[1] * 3 + col[2] * 7));
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const X = ((i + 0.5 - half) / half) * extent;
      const Y = ((j + 0.5 - half) / half) * extent;
      const d = Math.hypot(X, Y);
      if (d > extent) continue;
      const w1 = fbm(n, X * 1.7, Y * 1.7, 0.5, 4);
      const w2 = fbm(n, X * 1.7 + 5.2, Y * 1.7 + 1.3, 0.5, 4);
      const ridge = 1 - Math.abs(n((X + 0.65 * w1) * 2.4, (Y + 0.65 * w2) * 2.4, 3.1));
      const veins = Math.pow(ridge, 7);
      const core = Math.exp(-d * d * 2.4);
      const body = d < 1 ? (0.3 + 0.55 * veins + 0.38 * smooth(0.5, 1, d)) * (1 - smooth(0.93, 1.03, d) * 0.4) : 0;
      const corona = d > 0.85 ? Math.exp(-(d - 0.85) * 4.4) * (0.12 + 0.95 * veins) : 0;
      const a = clamp01(body + corona + core * 0.95);
      const c = mix(col, WHITE, clamp01(core * 1.15 + veins * 0.5));
      const k = (j * size + i) * 4;
      data[k] = c[0];
      data[k + 1] = c[1];
      data[k + 2] = c[2];
      data[k + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  return cv.toDataURL("image/webp", 0.9);
}

// ------------------------------------------------------------------ store

const PLANET: (Body | undefined)[] = Array(10).fill(undefined);
const ENERGY = new Map<string, string>();
const queue: (() => void)[] = [];
const listeners = new Set<() => void>();
let version = 0;
let running = false;

function bump() {
  version++;
  listeners.forEach((l) => l());
}

function pump() {
  if (running) return;
  const next = queue.shift();
  if (!next) return;
  running = true;
  const go = () => {
    try {
      next();
    } finally {
      running = false;
      bump();
      pump();
    }
  };
  if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(go, { timeout: 400 });
  else window.setTimeout(go, 16);
}

/** Energy pictures kept at most: dragging the colour glider asks for new ones at every step. */
const ENERGY_KEEP = 30;

function ensure(lights: string[]) {
  const want = new Set(lights);
  // energy asked for by an earlier colour and not painted yet is no longer wanted
  for (let i = queue.length - 1; i >= 0; i--) {
    const light = (queue[i] as { light?: string }).light;
    if (light !== undefined && !want.has(light)) queue.splice(i, 1);
  }
  for (const l of want) {
    if (ENERGY.has(l) || queue.some((q) => (q as { light?: string }).light === l)) continue;
    const job = Object.assign(
      () => {
        if (ENERGY.has(l)) return;
        ENERGY.set(l, energy(l));
        // forget the oldest, never one showing now
        for (const k of ENERGY.keys()) {
          if (ENERGY.size <= ENERGY_KEEP) break;
          if (!want.has(k)) ENERGY.delete(k);
        }
      },
      { light: l },
    );
    queue.unshift(job);
  }
  PAINTERS.forEach((p, i) => {
    if (PLANET[i] || queue.some((q) => (q as { zone?: number }).zone === i)) return;
    const job = Object.assign(() => {
      if (!PLANET[i]) PLANET[i] = p();
    }, { zone: i });
    queue.push(job);
  });
  pump();
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/**
 * The pictures for the given lights, filling in as they are painted (null
 * on the server, and any not yet painted are undefined: draw a stand-in).
 * Nothing is painted until `on` (the energy-and-planets zones are showing).
 */
export function useArt(lights: string[], on = true): Art | null {
  const v = useSyncExternalStore(
    subscribe,
    () => version,
    () => -1,
  );
  const key = lights.join(",");
  useEffect(() => {
    if (on) ensure(key.split(","));
  }, [key, on]);
  return useMemo(() => {
    if (v < 0) return null;
    const energyFor: Record<string, string | undefined> = {};
    for (const l of key.split(",")) energyFor[l] = ENERGY.get(l);
    return { planet: PLANET.slice(), energy: energyFor };
  }, [v, key]);
}
