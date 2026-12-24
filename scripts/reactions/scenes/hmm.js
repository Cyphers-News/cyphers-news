/* 6? One eyebrow up. 9? The other. 3? Neither. They go round its head a step at a time, and a finger taps its cheek. */
scene("hmm", {
  says: "Hmmm",
  seconds: 2.8,
  still: 0.56,
  draw(k, t) {
    const { C, c } = k;
    const step = Math.min(2, Math.floor(t * 3));
    const p = t * 3 - step;
    /** Something that is one thing at the first number, another at the second, another at the third. */
    const each = (...v) => k.mix(v[(step + 2) % 3], v[step], k.back(k.seg(p, 0.02, 0.26), 2.2));
    const tilt = each(0.17, -0.15, 0.04);
    const mid = 345;
    const x = mid + each(6, -8, 0);
    const y = 158 + each(0, -2, 4);
    const s = 1.5;
    // the eyes catch the next number at the left and go with it to the middle
    const look = -Math.sin(Math.PI * k.seg(p, 0, 0.42));
    k.backdrop(0.4, { x: mid, y: 130, rain: 0.35, light: "#14481f" });
    const ring = (step + k.io(k.seg(p, 0, 0.4)) + Math.sin(Math.PI * k.seg(p, 0.36, 0.56)) * 0.04) / 3;
    const numbers = (front) => {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3 - ring + 0.25) * k.TAU;
        const near = (Math.sin(a) + 1) / 2;
        if (near >= 0.5 !== front) continue;
        k.word("369"[i], mid + Math.cos(a) * 116, 52 + Math.sin(a) * 18, k.mix(46, 80, near), { fill: near > 0.8 ? C.white : C.ice, light: C.ice, glow: 14, edge: front ? 9 : 0, alpha: k.mix(0.5, 1, near) });
      }
    };
    numbers(false);
    const shoulders = () => { c.moveTo(mid - 122, 340); c.bezierCurveTo(mid - 122, 268, mid - 80, 240, mid, 240); c.bezierCurveTo(mid + 80, 240, mid + 122, 268, mid + 122, 340); };
    k.fill("#0d2a16", shoulders);
    k.neon(C.lime, 4.4, shoulders);
    // a blink at the first number and at the last
    const blink = step === 1 ? 0 : k.hump(p, 0.6, 0.63, 0.69, 0.72);
    // the longer it looks, the narrower the eye that is not raised
    const narrow = k.hump(p, 0.44, 0.58, 0.8, 0.95);
    k.decoder(x, y, s, { eyes: "flat", eye: "rgba(0,0,0,0)", body: false, tilt });
    /** Thick lines that run into each other, with one neon edge round them all: [[width, points], …]. */
    const limb = (parts) => {
      for (const [more, color, glow] of [[5.4, C.lime, 9], [3.2, C.pale, 0], [1.8, C.lime, 0], [0, "#1b5429", 0]])
        for (const [w, points] of parts) glow ? k.neon(color, w + more, () => k.poly(points, false), { glow, core: false }) : k.line(color, w + more, () => k.poly(points, false));
    };
    k.at(x, y, { scale: s, rot: tilt }, () => {
      for (const side of [-1, 1]) {
        const up = side > 0 ? each(1, 0, 0.05) : each(0, 1, 0.05);
        const lid = k.mix(-3 + narrow * 1.5, -21, up);
        k.at(side * 19 - 2 + look * 3, 0, {}, () => {
          if (blink > 0.5) {
            k.neon(C.lime, 4.6, () => k.poly([[-12, 3], [12, 3]], false));
            return;
          }
          // an egg, cut off straight where the lid is
          const high = k.mix(11 - narrow * 4.5, 17, up);
          const cut = Math.asin(k.clamp(lid / high, -1, 1));
          const eye = () => { c.ellipse(0, 0, 14.5, high, 0, cut, Math.PI - cut); c.closePath(); };
          k.fill(C.lime, eye, { glow: 15 });
          c.save();
          c.beginPath();
          eye();
          c.clip();
          k.fill("#041008", () => k.oval(look * 7, k.mix(2, -6, up), 5.6, k.mix(6.6 - narrow * 1.6, 6.6, up)));
          c.restore();
        });
        // the eyebrow: high and round, or down on the eye
        k.at(side * 19 - 2 + look * 3, lid - 5, {}, () => k.neon(C.lime, 4.6, () => { c.moveTo(-13, -side * 2 * (1 - up)); c.quadraticCurveTo(0, -up * 7, 13, side * 2 * (1 - up)); }));
      }
      const mx = each(-6, 3, -2);
      k.neon(C.lime, 4.2, () => k.poly([[mx - 9, 28 + each(1.5, -2, 0)], [mx + 9, 28 + each(-2, 1.5, 0)]], false));
      // the hand: thumb under the chin, and a finger that taps on the cheek
      const tap = Math.max(0, Math.sin(k.TAU * 2 * k.seg(p, 0.42, 0.84))) * 0.3;
      const a = -1.42 + tap;
      limb([[30, [[44, 72], [80, 150]]], [35, [[37, 64], [40, 68]]], [15, [[30, 60], [4, 55]]], [14.5, [[46, 58], [46 + Math.cos(a) * 43, 58 + Math.sin(a) * 43]]]]);
      k.line(C.lime, 2.2, () => k.poly([[33, 92], [61, 79]], false));
      // the fingers that are folded away
      k.line("rgba(162,255,87,.75)", 2.2, () => { c.moveTo(28, 66); c.quadraticCurveTo(36, 63, 38, 68); c.moveTo(30, 75); c.quadraticCurveTo(38, 71, 41, 76); });
    });
    numbers(true);
    // the hum runs along the word
    [..."HMMM"].forEach((letter, i) => k.word(letter, [56, 104, 156, 208][i], 162 - Math.sin(Math.PI * k.seg(p, 0.04 + i * 0.07, 0.3 + i * 0.07)) * 12, 92, { glow: 18 }));
    for (let i = 0; i < 3; i++) {
      const size = k.back(k.seg(t * 3 - i, 0.24, 0.4)) * (1 - k.io(k.seg(t, 0.94, 0.985)));
      k.fill(C.white, () => k.oval(92 + i * 46, 234, 13 * size), { glow: 16, light: C.lime });
    }
  },
});
