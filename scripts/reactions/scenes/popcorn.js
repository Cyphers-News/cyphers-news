/* Two people are at it, left and right, and it would not miss a word: hand to mouth, and once it forgets halfway. */
scene("popcorn", {
  says: "Go on...",
  seconds: 2.8,
  still: 0.52,
  draw(k, t) {
    const { C, c } = k;
    /** From mark to mark: [[when, what], …]. */
    const along = (marks) => marks.reduce((v, [at, to], i) => (i && t >= marks[i - 1][0] ? k.mix(marks[i - 1][1], to, k.io(k.seg(t, marks[i - 1][0], at))) : v), marks[0][1]);
    // left, right, left, right, as at a game of tennis
    const look = along([[0, -1], [0.1, -1], [0.14, 1], [0.26, 1], [0.3, -1], [0.42, -1], [0.46, 1], [0.56, 1], [0.6, -1], [0.7, -1], [0.74, 1], [0.88, 1], [0.93, -1], [1, -1]]);
    // the hand that eats: 0 is in the bucket, 1 is at the mouth
    const hand = along([[0, -0.1], [0.04, -0.2], [0.13, 1], [0.18, 1], [0.29, 0], [0.34, -0.2], [0.43, 0.58], [0.73, 0.58], [0.77, 1.04], [0.82, 1], [0.93, 0], [1, -0.1]]);
    const stuck = k.hump(t, 0.4, 0.45, 0.72, 0.75);
    const chew = k.hump(t, 0.17, 0.2, 0.36, 0.4) + k.hump(t, 0.81, 0.84, 0.96, 0.99);
    const nod = Math.abs(k.wave(t, 9)) * chew;
    const mid = 148;
    const x = mid + look * 9;
    const y = 117 - stuck * 3 + nod * 4;
    const o = { scale: 1.2, rot: look * 0.09 };
    k.backdrop(t, { x: 164, y: 130, rain: 0.4, light: "#14481f" });
    const shoulders = () => { c.moveTo(mid - 112, 330); c.bezierCurveTo(mid - 112, 214, mid - 68, 176, mid, 176); c.bezierCurveTo(mid + 68, 176, mid + 112, 214, mid + 112, 330); };
    k.fill("#0d2a16", shoulders);
    k.neon(C.lime, 4.2, shoulders);
    k.decoder(x, y, o.scale, { eyes: "flat", eye: "rgba(0,0,0,0)", body: false, tilt: o.rot, squash: nod * 0.04 - stuck * 0.03 });
    k.at(x, y, o, () => {
      for (const side of [-1, 1]) {
        k.fill(C.lime, () => k.oval(side * 19 + look * 5, -9, 15 + stuck * 2, 17 + stuck * 3), { glow: 15 });
        k.fill("#041008", () => k.oval(side * 19 + look * 13, -9, 6, 7.4));
      }
      const wide = Math.max(stuck, k.clamp((hand - 0.4) / 0.3)) * (1 - k.seg(chew, 0, 0.5));
      if (wide > 0.1) k.fill(C.lime, () => k.oval(look * 4, 24, 7 + wide * 5, 2 + wide * 9), { glow: 10 });
      else k.neon(C.lime, 4, () => k.poly([[look * 4 - 9 + k.wave(t, 9) * 5 * chew, 25], [look * 4 + 9 + k.wave(t, 9) * 5 * chew, 25 + k.wave(t, 9, 0.25) * 4 * chew]], false));
    });
    /** One of them, burst open: a crooked lump, and what is left of the husk at one side. */
    const pop = (px, py, r, rot = 0) => k.at(px, py, { rot, scale: r / 15 }, () => {
      const lumps = [[-8, -2, 8.5], [2, -8, 9.5], [10, 1, 6.5], [0, 5, 8]];
      k.fill("#1c4a26", () => lumps.forEach(([a, b, q]) => k.oval(a, b, q + 2.2)));
      k.fill(C.gold, () => k.oval(8, 8, 5, 3.6, -0.6));
      k.fill(C.white, () => lumps.forEach(([a, b, q]) => k.oval(a, b, q)));
      k.line("#a9cf9f", 1.8, () => { c.moveTo(-5, 2); c.quadraticCurveTo(-1, -3, 1, 2); c.moveTo(4, -2); c.quadraticCurveTo(6, -5, 9, -4); });
    });
    /** An arm: thick lines that run into each other, with one neon edge round them all: [[width, points], …]. */
    const limb = (parts) => {
      for (const [more, color, glow] of [[7.4, C.lime, 9], [4.6, C.pale, 0], [2.6, C.lime, 0], [0, "#1b5429", 0]])
        for (const [w, points] of parts) glow ? k.neon(color, w + more, () => k.poly(points, false), { glow, core: false }) : k.line(color, w + more, () => k.poly(points, false));
    };
    // out of the heap, round to the side, and up to the mouth
    const eat = () => {
      const h = k.clamp(hand);
      const [ax, ay, mx, my] = [mid + 52, 210 - k.clamp(hand, -1, 0) * 60, x + 38, y + 58];
      const hx = (1 - h) ** 2 * ax + 2 * h * (1 - h) * (mid + 104) + h * h * mx;
      const hy = (1 - h) ** 2 * ay + 2 * h * (1 - h) * 146 + h * h * my;
      // the fingers point up to the mouth on the way, and down into the bucket
      const a = k.mix(-2.5, -2.15, h);
      const by = (turn, r) => [hx + Math.cos(a + turn) * r, hy + Math.sin(a + turn) * r];
      const held = chew < 0.3 && hand > 0;
      if (held) pop(...by(-0.1, 31), 14, 1);
      limb([[27, [[mid + 118, 300], by(Math.PI, 16)]], [28, [by(0, -8), by(0, 9)]], [13, [by(0, -4), by(1.05, 21)]]]);
      if (held) pop(...by(0.5, 27), 13, 3);
      k.line(C.lime, 2.8, () => k.poly([by(2.35, 20), by(-2.35, 20)], false));
    };
    if (hand < 0.35) eat();
    // the heap, the bucket in front of it, and those that jump
    for (const [at, px, high, r] of [[0.02, -68, 88, 16], [0.3, 78, 96, 16], [0.36, -74, 70, 15], [0.6, -76, 102, 17], [0.8, 82, 78, 16]]) {
      const p = k.seg((t - at + 1) % 1, 0, 0.22);
      if (p > 0 && p < 1) pop(mid + px + Math.sign(px) * p * 26, 200 - high * 4 * p * (1 - p), r, p * 5);
    }
    [[-70, 196], [-46, 188], [-18, 184], [12, 185], [41, 188], [69, 195], [-58, 202], [-30, 198], [-2, 196], [28, 198], [56, 202]].forEach(([px, py], i) => pop(mid + px, py, 17, i * 1.9));
    const side = (u, v) => [mid + (u * 2 - 1) * k.mix(92, 72, v), k.mix(206, 316, v)];
    for (let i = 0; i < 7; i++) k.fill(i % 2 ? "#2f9e3c" : C.white, () => k.poly([side(i / 7, 0), side((i + 1) / 7, 0), side((i + 1) / 7, 1), side(i / 7, 1)]));
    k.neon(C.lime, 4, () => k.poly([side(0, 1), side(0, 0), side(1, 0), side(1, 1)], false));
    // the other arm holds it, a little tighter while it forgets itself
    const hold = stuck * 4;
    limb([[27, [[mid - 122, 330], [mid - 98, 262]]], [29, [[mid - 92, 256], [mid - 68 + hold, 250]]], [13, [[mid - 88, 250], [mid - 76 + hold, 226]]]]);
    k.line(C.lime, 2.8, () => k.poly([[mid - 115, 264], [mid - 90, 274]], false));
    if (hand >= 0.35) eat();
    k.word("GO", 346, 106, 118, { glow: 20 });
    k.word("ON", 326, 204, 118, { glow: 20 });
    for (let i = 0; i < 3; i++) {
      const size = k.back(k.seg(t, 0.08 + i * 0.1, 0.14 + i * 0.1)) * (1 - k.seg(t, 0.93, 0.97));
      k.fill(C.white, () => k.box(387 + i * 24 - 9 * size, 246 - 18 * size, 18 * size, 18 * size), { glow: 14, light: C.lime });
    }
  },
});
