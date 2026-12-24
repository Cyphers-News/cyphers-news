/* He hugs a heart full of numbers. It beats twice, the second beat throws him back as far as his arms go, and he comes back with a squeeze that makes two small ones pop out. */
scene("love", {
  says: "Love it",
  seconds: 2.4,
  still: 0.4,
  draw(k, t) {
    const { C, c } = k;
    // one beat: out, a little too far back, and still
    const beat = (at, by, last) => {
      const x = k.seg(t, at, at + last);
      return x <= 0 || x >= 1 ? 0 : by * (1 - x) ** 2 * Math.sin(x * 9.4);
    };
    const swell = beat(0.07, 0.17, 0.09) + beat(0.165, 0.36, 0.13);
    // how far he is thrown back, and how hard he comes in again
    const d = 12 * k.hump(t, 0.07, 0.1, 0.11, 0.16) + 43 * k.back(k.seg(t, 0.165, 0.24), 1.3) * (1 - k.back(k.seg(t, 0.42, 0.52), 2.8));
    const hug = k.hump(t, 0.44, 0.49, 0.51, 0.58);
    // (every other picture will do for the cuddle, and halves its weight)
    const slow = Math.floor(t * 24) / 24;
    const rub = k.hump(slow, 0.54, 0.6, 0.76, 0.84) * k.wave(slow, 5) * 0.08;
    const [x, y, s] = [358 + d, 126 + d * 0.08, 1.16];
    const tilt = -0.2 + d * 0.0075 + rub;
    k.backdrop(0.4, { light: "#14451f", x: 300, y: 140, rain: 0.35 });
    const heart = () => k.heart(0, 0, 113);
    // the second beat goes out into the room, well clear of the red (green and red make brown)
    const out = k.seg(t, 0.19, 0.34);
    if (out > 0 && out < 1) k.at(180, 118, { scale: 1.36 + k.out(out), alpha: (1 - out) ** 1.2 }, () => k.neon(C.lime, 6 * (1 - out) + 1, heart, { core: false, glow: 10 }));
    // his coat bends with him
    const coat = () => {
      const [n, l, r] = [x + 4, 258 + d * 0.4, 458 + d * 0.3];
      c.moveTo(l, 320);
      c.bezierCurveTo(l + 2, 238, n - 60, 190, n, 188);
      c.bezierCurveTo(n + 60, 190, r - 2, 242, r, 320);
    };
    k.fill("#0d2a16", coat);
    k.neon(C.lime, 4, coat);
    // the wide light of the words goes under the heart and only a little of it over: lime light on red is brown
    const words = (glow) => k.at(240, 256, { scale: 1 + swell * 0.35 }, () => k.word("LOVE IT", 0, 0, 92, { edge: 15, glow }));
    words(20);
    k.at(180 - hug * 13, 118, { scale: 1 + swell, sx: 1 - hug * 0.13, sy: 1 + hug * 0.06, rot: -hug * 0.05 }, () => {
      // dark round the red, or it turns brown on the green
      for (let i = 0; i < 3; i++) k.fill("#1d060c", heart, { glow: 30, light: C.ink });
      c.save();
      c.beginPath();
      heart();
      c.clip();
      for (let i = 0; i < 18; i++) {
        const nx = ((i % 6) - 2.5) * 32;
        const ny = Math.floor(i / 6) * 47 - 37;
        const sign = "336913937633369137"[i];
        const digit = (fill, alpha) => k.mono(sign, nx, ny, 53, { fill, glow: 0, weight: 700, alpha });
        digit(C.red, 0.78 + 0.22 * k.rand(i * 5 + 1));
        // light runs through them, from the middle out, at every beat
        for (const at of [0.07, 0.165]) {
          const p = k.seg(t, at, at + 0.16);
          if (p > 0 && p < 1) digit(C.white, k.clamp(1.3 - Math.abs(p * 1.7 - 0.15 - Math.hypot(nx, ny) / 125) * 3.2));
        }
      }
      c.restore();
      k.neon(C.red, 8, heart, { glow: 12 });
    });
    // a sleeve, and the mitten at the end of it; dark round it, for it lies on the red
    const arm = (from, bend, to, rot, flip) => {
      const sleeve = () => { c.moveTo(...from); c.quadraticCurveTo(...bend, ...to); };
      k.line(C.ink, 46, sleeve);
      k.neon(C.lime, 34, sleeve, { core: false, glow: 8 });
      k.line("#0f3019", 27, sleeve);
      return () => {
        k.fill(C.ink, () => k.oval(...to, 29), { glow: 9 });
        k.hand(...to, { rot, flip, size: 1.4 });
      };
    };
    const hold = d * 0.34 - hug * 14;
    arm([x - 30, 116], [280 + d * 0.8, 36], [222 + hold, 52 + hug * 5], -2 - d * 0.004, false)();
    const shock = t > 0.165 && t < 0.27;
    const smitten = t >= 0.27 && t < 0.46;
    // his cheek on the heart: dark between them too
    k.at(x, y, { scale: s, rot: tilt }, () => k.line(C.ink, 17, () => { c.moveTo(-26, -63); c.bezierCurveTo(-66, -42, -74, 8, -56, 37); }));
    k.decoder(x, y, s, { body: false, eyes: smitten ? "flat" : shock ? "wide" : "happy", eye: smitten ? "rgba(0,0,0,0)" : C.lime, look: [smitten ? 0 : -0.5, 0], mouth: smitten ? "" : shock ? "o" : "smile", tilt, squash: hug * -0.05 - d * 0.001 });
    if (smitten) k.at(x, y, { scale: s, rot: tilt }, () => {
      const pop = k.back(k.seg(t, 0.27, 0.32), 3) * (1 + 0.14 * k.wave(t, 12));
      k.fill(C.red, () => { k.heart(-22, 0, 17 * pop); k.heart(18, 0, 17 * pop); }, { glow: 9 });
      k.fill(C.lime, () => { c.moveTo(-18, 20); c.lineTo(14, 20); c.ellipse(-2, 20, 16, 14, 0, 0, Math.PI); }, { glow: 12 });
    });
    const near = arm([322 + d * 0.8, 226], [262 + d * 0.6, 214], [204 + hold, 168], -1.35 - d * 0.002, true);
    // no seam where the sleeve leaves the coat
    k.fill("#0d2a16", () => k.oval(326 + d * 0.8, 230, 21));
    near();
    // squeezed out of it on the other side, and up they go
    for (const [at, to, low, size] of [[0.47, 30, 0, 25], [0.55, 57, 44, 18]]) {
      const p = ((t - at + 1) % 1) / 0.66;
      if (p < 1) k.at(k.mix(112, to, k.out(k.clamp(p * 4))) + Math.sin(p * 13) * 7, 142 + low - k.back(k.clamp(p * 5)) * 26 - p * 100, { scale: k.back(k.clamp(p * 8), 3) * (1 - k.in(k.seg(p, 0.86, 1))), rot: Math.cos(p * 13) * 0.24 }, () => k.fill(C.red, () => k.heart(0, 0, size), { glow: 9 }));
    }
    words(11);
  },
});
