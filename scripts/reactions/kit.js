/*
 * What every moving reaction is drawn with (see make.mjs). A scene is
 *   scene("no-way", { says: "No way", seconds: 2.4, still: 0.5, draw(k, t) { … } });
 * `t` runs from 0 to 1 and round again: the last frame has to lead back into
 * the first. Nothing here may be random or look at a clock: k.rand(i) is the
 * same number every time. The picture is 480 by 300 to draw in, kept at 400
 * by 250 and mostly seen half that size, so: one thing, large, and one or
 * two words.
 */
const W = 480;
const H = 300;
const C = {
  ink: "#030704",
  deep: "#07150b",
  leaf: "#12351d",
  lime: "#a2ff57",
  pale: "#dcffc0",
  mint: "#35f59a",
  ice: "#8fe9ff",
  gold: "#fff27a",
  white: "#f5fcef",
  red: "#ff4f63",
  steel: "#a9bdb0",
};
const SCENES = {};
const scene = (id, s) => (SCENES[id] = { id, ...s });

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const TAU = Math.PI * 2;

function kit(c) {
  const k = { c, W, H, C, TAU, clamp };

  /* ---- time ---- */
  /** How far `t` is through the part of the loop from a to b: 0 before it, 1 after it. */
  k.seg = (t, a, b) => clamp((t - a) / (b - a));
  /** In and out again: 0, up to 1 between a and b, down again between y and z. */
  k.hump = (t, a, b, y, z) => k.io(k.seg(t, a, b)) * (1 - k.io(k.seg(t, y, z)));
  k.in = (x) => x * x * x;
  k.out = (x) => 1 - (1 - x) ** 3;
  k.io = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
  /** Past the mark and back to it. */
  k.back = (x, s = 1.9) => 1 + (s + 1) * (x - 1) ** 3 + s * (x - 1) ** 2;
  k.spring = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.exp(-6.5 * x) * Math.cos(15 * x));
  k.bounce = (x) => {
    const n = 7.5625;
    if (x < 1 / 2.75) return n * x * x;
    if (x < 2 / 2.75) return n * (x -= 1.5 / 2.75) * x + 0.75;
    if (x < 2.5 / 2.75) return n * (x -= 2.25 / 2.75) * x + 0.9375;
    return n * (x -= 2.625 / 2.75) * x + 0.984375;
  };
  /** A wave that closes: n whole times a loop. */
  k.wave = (t, n = 1, from = 0) => Math.sin(TAU * (n * t + from));
  k.mix = (a, b, x) => a + (b - a) * x;
  k.rand = (i) => {
    const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  /** A knock that dies away over x from 0 to 1: [dx, dy]. */
  k.shake = (x, by = 8) => (x <= 0 || x >= 1 ? [0, 0] : [Math.sin(x * 61) * by * (1 - x) ** 2, Math.cos(x * 47) * by * 0.7 * (1 - x) ** 2]);

  /* ---- placing ---- */
  k.at = (x, y, o, fn) => {
    c.save();
    c.translate(x, y);
    if (o.rot) c.rotate(o.rot);
    if (o.skew) c.transform(1, 0, o.skew, 1, 0, 0);
    c.scale((o.scale ?? 1) * (o.sx ?? 1), (o.scale ?? 1) * (o.sy ?? 1));
    if (o.alpha !== undefined) c.globalAlpha *= clamp(o.alpha);
    fn();
    c.restore();
  };

  /* ---- drawing: `fn` lays a path, without beginPath ---- */
  /** A filled shape, with light around it if `glow` is a size. */
  k.fill = (color, fn, { glow = 0, light = color } = {}) => {
    c.save();
    if (glow) {
      c.shadowColor = light;
      c.shadowBlur = glow * SCALE;
    }
    c.fillStyle = color;
    c.beginPath();
    fn(c);
    c.fill();
    c.restore();
  };
  /** A neon tube: light around it, its colour, and a pale core. */
  k.neon = (color, width, fn, { glow = 14, core = true, join = "round" } = {}) => {
    c.save();
    c.lineCap = "round";
    c.lineJoin = join;
    c.strokeStyle = color;
    c.shadowColor = color;
    c.shadowBlur = glow * SCALE;
    c.lineWidth = width;
    c.beginPath();
    fn(c);
    c.stroke();
    c.stroke();
    if (core) {
      c.shadowBlur = 0;
      c.globalAlpha *= 0.75;
      c.strokeStyle = C.white;
      c.lineWidth = width * 0.34;
      c.stroke();
    }
    c.restore();
  };
  /** A plain line. */
  k.line = (color, width, fn, { cap = "round", join = "round" } = {}) => {
    c.save();
    c.lineCap = cap;
    c.lineJoin = join;
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    fn(c);
    c.stroke();
    c.restore();
  };
  /** Big letters (Bebas Neue, capitals), their middle at x, y. */
  k.word = (text, x, y, size, { fill = C.white, glow = 16, light = C.lime, edge = 0, edgeColor = C.ink, spacing = 0.02, font = "Bebas", alpha = 1, align = "center", weight = 400 } = {}) => {
    c.save();
    c.globalAlpha *= alpha;
    c.font = `${weight} ${size}px ${font}`;
    c.letterSpacing = `${size * spacing}px`;
    c.textAlign = align;
    c.textBaseline = "alphabetic";
    // Bebas stands .7 high: this puts its middle on y
    const by = y + size * (font === "Bebas" ? 0.35 : 0.36);
    const bx = align === "center" ? x + (size * spacing) / 2 : x;
    if (edge) {
      c.lineJoin = "round";
      c.strokeStyle = edgeColor;
      c.lineWidth = edge;
      c.strokeText(text, bx, by);
    }
    c.fillStyle = fill;
    if (glow) {
      c.shadowColor = light;
      c.shadowBlur = glow * SCALE;
      c.fillText(text, bx, by);
    }
    c.fillText(text, bx, by);
    c.restore();
  };
  /** Numbers and small print (Roboto Mono). */
  k.mono = (text, x, y, size, o = {}) => k.word(text, x, y, size, { font: "Mono", weight: 500, glow: 8, spacing: 0, ...o });
  k.wide = (text, size, { spacing = 0.02, font = "Bebas", weight = 400 } = {}) => {
    c.save();
    c.font = `${weight} ${size}px ${font}`;
    c.letterSpacing = `${size * spacing}px`;
    const w = c.measureText(text).width;
    c.restore();
    return w;
  };

  /* ---- shapes to lay a path with ---- */
  k.oval = (x, y, rx, ry = rx, rot = 0) => {
    c.moveTo(x + rx * Math.cos(rot), y + rx * Math.sin(rot));
    c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, TAU);
  };
  k.box = (x, y, w, h, r = 0) => c.roundRect(x, y, w, h, r);
  k.poly = (points, close = true) => {
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    if (close) c.closePath();
  };
  k.star = (x, y, r, rot = 0, n = 5, waist = 0.46) => k.poly(Array.from({ length: n * 2 }, (_, i) => [x + Math.sin(rot + (i * Math.PI) / n) * r * (i % 2 ? waist : 1), y - Math.cos(rot + (i * Math.PI) / n) * r * (i % 2 ? waist : 1)]));
  k.heart = (x, y, s) => {
    c.moveTo(x, y + s * 0.92);
    c.bezierCurveTo(x - s * 1.5, y - s * 0.12, x - s * 0.82, y - s * 1.12, x, y - s * 0.36);
    c.bezierCurveTo(x + s * 0.82, y - s * 1.12, x + s * 1.5, y - s * 0.12, x, y + s * 0.92);
  };

  /* ---- the place it all happens in ---- */
  const GLYPHS = "ｱｶｻﾀﾅﾊﾏﾔﾗﾜ0123456789ﾘｷｼﾁﾆﾋﾐ36933";
  /** The dark, a light behind the subject, and the site's rain, which goes round once a loop. */
  k.backdrop = (t, { light = "#123f1f", x = W / 2, y = H * 0.46, rain = 0.5, reach = 300 } = {}) => {
    c.fillStyle = C.ink;
    c.fillRect(-60, -60, W + 120, H + 120);
    const g = c.createRadialGradient(x, y, 0, x, y, reach);
    g.addColorStop(0, light);
    g.addColorStop(0.55, C.deep);
    g.addColorStop(1, "rgba(3,7,4,0)");
    c.fillStyle = g;
    c.fillRect(-60, -60, W + 120, H + 120);
    if (!rain) return;
    c.save();
    c.font = "13px Mono, 'Hiragino Sans', monospace";
    c.textAlign = "center";
    const row = 17;
    const rows = Math.ceil(H / row) + 1;
    for (let i = 0; i < 24; i++) {
      const turn = rows + 6;
      // whole rows at a time, as the site's own rain does it
      const head = Math.floor(((t + k.rand(i)) % 1) * turn);
      for (let j = 0; j < 9; j++) {
        const at = head - j;
        if (at < 0 || at > rows) continue;
        c.globalAlpha = rain * (j ? 0.34 * (1 - j / 9) : 0.75);
        c.fillStyle = j ? "#3f9c43" : C.lime;
        c.fillText(GLYPHS[Math.floor(k.rand(i * 31 + at * 7) * GLYPHS.length)], 10 + i * 20, at * row);
      }
    }
    c.restore();
  };
  /** Light from behind, in rays that turn by one of their own widths a loop. */
  k.rays = (t, x, y, { n = 14, color = C.lime, alpha = 0.13, reach = 420 } = {}) => {
    c.save();
    const g = c.createRadialGradient(x, y, 10, x, y, reach);
    g.addColorStop(0, color);
    g.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = g;
    c.globalAlpha *= alpha;
    c.beginPath();
    for (let i = 0; i < n; i++) {
      const a = ((i + t) / n) * TAU;
      c.moveTo(x, y);
      c.lineTo(x + Math.cos(a) * reach, y + Math.sin(a) * reach);
      c.lineTo(x + Math.cos(a + Math.PI / n) * reach, y + Math.sin(a + Math.PI / n) * reach);
      c.closePath();
    }
    c.fill();
    c.restore();
  };
  /** Lines rushing out from a point, for something fast. */
  k.rush = (t, x, y, { n = 26, color = C.pale, alpha = 0.5, from = 90, reach = 330, turns = 3 } = {}) => {
    c.save();
    c.lineCap = "round";
    c.strokeStyle = color;
    for (let i = 0; i < n; i++) {
      const p = (t * turns + k.rand(i + 5)) % 1;
      const a = (i / n) * TAU + k.rand(i) * 0.2;
      const r = from + p * reach;
      c.globalAlpha = alpha * Math.sin(Math.PI * p);
      c.lineWidth = 1 + p * 3;
      c.beginPath();
      c.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      c.lineTo(x + Math.cos(a) * (r + 18 + p * 46), y + Math.sin(a) * (r + 18 + p * 46));
      c.stroke();
    }
    c.restore();
  };
  /** Bits thrown out from x, y over p from 0 to 1. `glyphs` throws letters or numbers instead of sparks. */
  k.burst = (p, x, y, { n = 22, reach = 150, up = 0, fall = 90, size = 4, colors = [C.lime, C.pale, C.mint, C.gold], glyphs = "", seed = 1, spread = TAU, aim = -Math.PI / 2 } = {}) => {
    if (p <= 0 || p >= 1) return;
    c.save();
    for (let i = 0; i < n; i++) {
      const a = aim + (k.rand(seed * 97 + i) - 0.5) * spread;
      const v = 0.35 + 0.65 * k.rand(seed * 53 + i * 3);
      const o = k.out(p) * reach * v;
      const px = x + Math.cos(a) * o;
      const py = y + Math.sin(a) * o - up * p + fall * p * p;
      const color = colors[i % colors.length];
      c.globalAlpha = (1 - p) ** 0.7;
      const s = size * (0.6 + 0.8 * k.rand(seed * 11 + i));
      if (glyphs) k.mono(glyphs[(i * 7 + seed) % glyphs.length], px, py, s * 4.4, { fill: color, light: color, glow: 8, alpha: (1 - p) ** 0.6 });
      else k.fill(color, () => k.oval(px, py, s * (1 - p * 0.6)), { glow: 8 });
    }
    c.restore();
  };
  /** A ring that opens and is gone. */
  k.ring = (p, x, y, { reach = 170, color = C.lime, width = 7 } = {}) => {
    if (p <= 0 || p >= 1) return;
    k.at(x, y, { alpha: (1 - p) ** 1.4 }, () => k.neon(color, Math.max(0.5, width * (1 - p)), () => k.oval(0, 0, 12 + k.out(p) * reach), { core: false }));
  };
  /** Four-pointed glints. */
  k.glint = (x, y, r, alpha = 1, color = C.white) => {
    if (r <= 0 || alpha <= 0) return;
    k.at(x, y, { alpha }, () => k.fill(color, () => k.star(0, 0, r, 0, 4, 0.16), { glow: 10, light: C.lime }));
  };

  /* ---- the Decoder: a hood, the dark in it, and two eyes ---- */
  const EYES = {
    open: (w) => k.oval(0, 0, 8.5 * w, 12.5),
    wide: (w) => k.oval(0, 0, 14 * w, 16.5),
    small: (w) => k.oval(0, 0, 5 * w, 6),
    flat: (w) => k.box(-10 * w, -3.2, 20 * w, 6.4, 3.2),
    half: (w) => {
      c.moveTo(-10 * w, -1.5);
      c.lineTo(10 * w, -1.5);
      c.ellipse(0, -1.5, 10 * w, 9.5, 0, 0, Math.PI);
    },
  };
  /**
   * The one who does the reacting. s: size (1 is about 150 high). eyes: open,
   * wide, small, flat, half, happy, shut, cross, heart, star, angry or sad;
   * blink closes them (0 to 1); look: [x, y] from -1 to 1. mouth: "", o,
   * smile, grin, flat, wobble. hands: up to two of { x, y, rot } from the
   * middle of the face, in the same measure. body: false for the head alone.
   */
  k.decoder = (x, y, s = 1, { eyes = "open", blink = 0, look = [0, 0], mouth = "", open = 1, tilt = 0, squash = 0, hands = [], body = true, rim = C.lime, eye = C.lime, alpha = 1 } = {}) => {
    k.at(x, y, { scale: s, rot: tilt, sx: 1 + squash * 0.5, sy: 1 - squash, alpha }, () => {
      const cloth = c.createLinearGradient(-50, -80, 60, 90);
      cloth.addColorStop(0, "#1f5a30");
      cloth.addColorStop(0.5, "#0f3019");
      cloth.addColorStop(1, "#071a0d");
      if (body) {
        const shape = () => {
          c.moveTo(-74, 118);
          c.bezierCurveTo(-74, 66, -52, 44, 0, 44);
          c.bezierCurveTo(52, 44, 74, 66, 74, 118);
          c.closePath();
        };
        k.fill(cloth, shape);
        k.neon(rim, 3.4, () => {
          c.moveTo(-74, 118);
          c.bezierCurveTo(-74, 66, -52, 44, 0, 44);
          c.bezierCurveTo(52, 44, 74, 66, 74, 118);
        });
        k.line("rgba(162,255,87,.5)", 2.4, () => {
          c.moveTo(-9, 60);
          c.lineTo(-12, 88);
          c.moveTo(9, 60);
          c.lineTo(12, 84);
        });
      }
      const hood = () => {
        c.moveTo(-54, 40);
        c.bezierCurveTo(-74, 8, -66, -46, -20, -66);
        c.bezierCurveTo(-4, -73, 14, -84, 27, -90);
        c.bezierCurveTo(27, -78, 34, -66, 44, -52);
        c.bezierCurveTo(70, -20, 68, 16, 54, 40);
        c.bezierCurveTo(36, 62, -36, 62, -54, 40);
        c.closePath();
      };
      k.fill(cloth, hood);
      k.neon(rim, 3.8, hood);
      // the dark inside, and the light the eyes throw on it
      const dark = c.createRadialGradient(0, 2, 6, 0, 2, 52);
      dark.addColorStop(0, "#0b2a14");
      dark.addColorStop(1, "#010301");
      k.fill(dark, () => k.oval(0, 2, 45, 43));
      k.line("rgba(162,255,87,.34)", 2, () => k.oval(0, 2, 45, 43));
      const lx = look[0] * 13;
      const ly = look[1] * 11;
      for (const side of [-1, 1]) {
        const near = 1 - 0.16 * side * -look[0];
        k.at(side * 18 + lx, -1 + ly, { sy: Math.max(0.09, 1 - blink), sx: near }, () => {
          if (eyes === "happy") return k.neon(eye, 5, () => c.arc(0, 6, 10, Math.PI * 1.08, Math.PI * 1.92));
          if (eyes === "sad") return k.neon(eye, 5, () => c.arc(0, -5, 10, Math.PI * 0.08, Math.PI * 0.92));
          if (eyes === "shut") return k.neon(eye, 4.6, () => k.poly([[-10, 0], [10, 0]], false));
          if (eyes === "cross") return k.neon(eye, 5, () => { k.poly([[-8, -8], [8, 8]], false); k.poly([[8, -8], [-8, 8]], false); });
          if (eyes === "heart") return k.fill(C.red, () => k.heart(0, 0, 14), { glow: 14 });
          if (eyes === "star") return k.fill(C.gold, () => k.star(0, 0, 16), { glow: 14 });
          if (eyes === "angry") return k.fill(eye, () => k.poly([[-11, side < 0 ? -9 : -1], [11, side < 0 ? -1 : -9], [9, 8], [-9, 8]]), { glow: 14 });
          k.fill(eye, () => EYES[eyes](1), { glow: 16 });
          if (eyes === "wide") k.fill("#041008", () => k.oval(look[0] * 4, look[1] * 4, 5));
          else if (eyes === "open") k.fill(C.white, () => k.oval(-2.4, -4.4, 2.1, 2.9));
        });
      }
      const my = 24 + ly * 0.7;
      if (mouth === "o") k.fill(eye, () => k.oval(lx * 0.8, my, 6.5 * open, 8.5 * open), { glow: 10 });
      if (mouth === "smile") k.neon(eye, 3.6, () => c.arc(lx * 0.8, my - 6, 11, Math.PI * 0.15, Math.PI * 0.85));
      if (mouth === "flat") k.neon(eye, 3.6, () => k.poly([[lx * 0.8 - 9, my], [lx * 0.8 + 9, my]], false));
      if (mouth === "wobble") k.neon(eye, 3.6, () => { c.moveTo(lx * 0.8 - 12, my); c.quadraticCurveTo(lx * 0.8 - 6, my - 7, lx * 0.8, my); c.quadraticCurveTo(lx * 0.8 + 6, my + 7, lx * 0.8 + 12, my); });
      if (mouth === "grin") k.fill(eye, () => { c.moveTo(lx * 0.8 - 15, my - 6); c.lineTo(lx * 0.8 + 15, my - 6); c.ellipse(lx * 0.8, my - 6, 15, 13 * open, 0, 0, Math.PI); }, { glow: 12 });
      for (const h of hands) k.hand(h.x, h.y, h);
    });
  };
  /** A mitten: the thumb is on the left; flip: true for the other hand. */
  k.hand = (x, y, { rot = 0, flip = false, size = 1, rim = C.lime } = {}) =>
    k.at(x, y, { rot, scale: size, sx: flip ? -1 : 1 }, () => {
      const shape = () => {
        c.moveTo(-10, 15);
        c.bezierCurveTo(-17, 8, -24, 0, -20, -5);
        c.bezierCurveTo(-16, -9, -11, -3, -9, -1);
        c.bezierCurveTo(-12, -16, -7, -21, 2, -21);
        c.bezierCurveTo(14, -21, 16, -8, 13, 4);
        c.bezierCurveTo(12, 10, 11, 15, 9, 17);
        c.closePath();
      };
      k.fill("#14401f", shape);
      k.neon(rim, 3, shape, { glow: 9 });
    });

  /** Last of all: the corners darker. (No fine lines across: they would double the size of every file.) */
  k.finish = () => {
    c.save();
    const g = c.createRadialGradient(W / 2, H / 2, H * 0.52, W / 2, H / 2, W * 0.66);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,.62)");
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    c.restore();
  };
  return k;
}

/* ---- one frame, drawn twice as large and brought down ---- */
const SCALE = 2;
const big = document.createElement("canvas");
big.width = W * SCALE;
big.height = H * SCALE;
const bigC = big.getContext("2d");
const small = document.createElement("canvas");
small.width = 400;
small.height = 250;
const smallC = small.getContext("2d");
function frame(id, t) {
  const s = SCENES[id];
  bigC.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  bigC.globalAlpha = 1;
  bigC.shadowBlur = 0;
  bigC.clearRect(0, 0, W, H);
  const k = kit(bigC);
  bigC.save();
  s.draw(k, t);
  bigC.restore();
  k.finish();
  smallC.imageSmoothingQuality = "high";
  smallC.drawImage(big, 0, 0, small.width, small.height);
  return small;
}
