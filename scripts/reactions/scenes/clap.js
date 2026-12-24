/* Clap, clap, clap, and then one from as far as its arms will go. The word jumps at each. */
scene("clap", {
  says: "Bravo",
  seconds: 2.3,
  still: 0.82,
  draw(k, t) {
    const { C, c } = k;
    const F = 1 / 46;
    // when, how long the hands stay together, how much comes off
    const claps = [[2 * F, 1.2 * F, 1], [8 * F, 1.2 * F, 1], [14 * F, 1.2 * F, 1], [28 * F, 8 * F, 2.2]];
    /** How long ago that was; less than 0 when it is still to come. */
    const since = (at) => ((t - at + 1.5) % 1) - 0.5;
    const pulse = (at, from, to) => (since(at) > 0 ? Math.sin(Math.PI * k.seg(since(at), from, to)) : 0);
    const apart = Math.min(...claps.map(([at, hold]) => (since(at) < 0 ? 1 - k.seg(since(at), -2.4 * F, 0) ** 2 : k.back(k.seg(since(at), hold, hold + 2.6 * F), 1.6))));
    // out as far as it goes, and held there, before the big one
    const reach = k.back(k.seg(t, 17 * F, 21 * F), 2) * (1 - k.in(k.seg(t, 25 * F, 28 * F)));
    const strike = 28 * F;
    const big = k.seg(t, strike, strike + 0.24);
    const hit = pulse(strike, 0, 5 * F);
    const nod = claps.reduce((v, [at, , far]) => v + pulse(at, -0.5 * F, 3.6 * F) * far ** 0.5, 0);
    // it leans to one side at one, and to the other at the next
    const to = (at) => k.back(k.seg(t, at - F, at + 2 * F), 2.4);
    const sway = to(2 * F) - 2 * to(8 * F) + 2 * to(14 * F) - to(18 * F);
    const [dx, dy] = k.shake(k.seg(t, strike, strike + 4 * F), 13);
    c.translate(dx, dy);
    // the rain holds still here: enough is moving
    k.backdrop(0.4, { y: 150, rain: 0.35, light: t > strike && t < 34 * F ? "#257031" : "#14481f" });
    if (t > strike && t < 34 * F) k.rays(0.3, 240, 200, { alpha: 0.26 });
    k.ring(big * 1.7, 240, 196, { reach: 270, width: 12 });
    const pow = Math.sin(Math.PI * k.seg(t, strike - 0.6 * F, strike + 4 * F));
    if (pow > 0) k.fill(C.lime, () => k.star(240, 176, 186 * pow, 0.13, 12, 0.66), { glow: 16 });
    for (const side of [-1, 1]) k.burst(k.seg(t, strike, strike + 0.36), 240 + side * 70, 170, { n: 9, reach: 230, size: 8, fall: 150, aim: -Math.PI / 2 + side * 0.62, spread: 1.3, seed: 5 + side, colors: [C.white, C.lime, C.ice, C.mint] });
    const wide = reach > 0.5;
    k.decoder(240 + sway * 5, 112 + nod * 6 - reach * 5, 1.23, { eyes: wide ? "wide" : "happy", mouth: wide ? "o" : "grin", look: [0, wide ? -0.12 : 0], tilt: sway * 0.07, squash: nod * 0.07 - reach * 0.06 });
    // what comes off at each: three strokes to a side
    claps.forEach(([at, , far]) => {
      const p = k.seg(since(at), 0, 0.08 * (1 + far) / 2);
      if (p <= 0 || p >= 0.8) return;
      const more = 0.6 + far * 0.4;
      k.neon(C.pale, 8 * (1 - p) ** 0.5, () => {
        for (const a of [-0.62, -0.22, 0.18]) for (const side of [-1, 1]) {
          const r = 82 + k.out(p) * 46 * more;
          const q = r + 34 * more * (1 - p);
          c.moveTo(240 + side * Math.cos(a) * r, 186 + Math.sin(a) * r);
          c.lineTo(240 + side * Math.cos(a) * q, 186 + Math.sin(a) * q);
        }
      });
    });
    /** Thick lines that run into each other, with one neon edge round them all: [[width, points], …]. */
    const limb = (parts) => {
      for (const [more, color, glow] of [[9, C.lime, 10], [5.4, C.pale, 0], [3, C.lime, 0], [0, "#1b5429", 0]])
        for (const [w, points] of parts) glow ? k.neon(color, w + more, () => k.poly(points, false), { glow, core: false }) : k.line(color, w + more, () => k.poly(points, false));
    };
    for (const side of [-1, 1]) {
      const near = 1 - k.clamp(apart);
      const hx = 240 + side * (18 + apart * 78 + reach * 66);
      const hy = 206 - apart * 2 - reach * 38 - (side > 0 ? 8 * near : 0) + hit * 5;
      // one hand comes down across the other
      const a = -Math.PI / 2 + side * k.mix(0.2 + reach * 0.18, side > 0 ? -0.68 : -0.2, near);
      const by = (turn, r) => [hx + Math.cos(a + turn) * r, hy + Math.sin(a + turn) * r];
      const elbow = [240 + side * (184 + reach * 20), 340];
      limb([[48, [elbow, by(0, -28)]], [52, [by(0, -14), by(0, 24)]], [20, [by(0, -10), by(side * -1.3, 39)]]]);
      k.line(C.lime, 3.6, () => k.poly([by(-2.25, 37), by(2.25, 37)], false));
    }
    [..."BRAVO"].forEach((letter, i) => {
      const late = Math.abs(i - 2) * 0.012;
      const jump = claps.reduce((v, [at, , far]) => v + pulse(at, late, late + 0.07 + far * 0.025) * 9 * far, 0);
      k.at(240 + (i - 2) * 46, 264 - jump, { rot: (i - 2) * jump * 0.006 }, () => k.word(letter, 0, 0, 90, { edge: 13, glow: 20, spacing: 0 }));
    });
  },
});
