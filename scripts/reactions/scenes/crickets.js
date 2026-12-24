/* Nobody answers. A ball of green thread rolls by, he watches it go, a cricket has something to say, and the two of them look at each other. */
scene("crickets", {
  says: "...",
  seconds: 3,
  still: 0.74,
  draw(k, t) {
    const { C, c } = k;
    const ground = 200;
    k.backdrop(0, { light: "#103f20", x: 240, y: 188, rain: 0, reach: 270 });
    // far away, a cactus, which has nothing to say either
    k.line("#1f6b34", 10, () => {
      k.poly([[62, ground], [62, ground - 66]], false);
      k.poly([[62, ground - 24], [43, ground - 24], [43, ground - 45]], false);
      k.poly([[62, ground - 36], [81, ground - 36], [81, ground - 55]], false);
    });
    const roll = k.seg(t, 0.08, 0.56);
    const bx = k.mix(560, -90, roll);
    // two chirps at a time
    const chirp = Math.max(...[0.01, 0.06, 0.66, 0.71].map((at) => k.hump(t, at, at + 0.012, at + 0.026, at + 0.045)));
    // he sees it come, sees it go, looks at us, then down at who is making that noise, and at us again
    const down = k.hump(t, 0.71, 0.745, 0.88, 0.92);
    const watch = (t < 0.56 ? k.clamp((bx - 240) / 130, -1, 1) * k.seg(t, 0.09, 0.13) : -1 + k.io(k.seg(t, 0.59, 0.63))) + down;
    const blink = Math.max(...[0.03, 0.65, 0.81, 0.945].map((at) => k.hump(t, at, at + 0.012, at + 0.02, at + 0.036)));
    // all of him, and there is not much of him
    k.at(240, ground - 83, { scale: 0.53 }, () => {
      for (const side of [-1, 1]) {
        k.neon(C.lime, 23, () => k.poly([[side * 25, 108], [side * 25, 142]], false), { core: false, glow: 6 });
        k.line("#0f3019", 13, () => k.poly([[side * 25, 108], [side * 25, 142]], false));
        k.fill("#14401f", () => k.box(side * 27 - 19, 138, 38, 19, 9));
        k.neon(C.lime, 5, () => k.box(side * 27 - 19, 138, 38, 19, 9));
        const sleeve = () => { c.moveTo(side * 46, 72); c.quadraticCurveTo(side * 88, 72, side * 86, 100); };
        k.neon(C.lime, 34, sleeve, { core: false, glow: 8 });
        k.line("#0f3019", 24, sleeve);
        k.hand(side * 86, 108, { rot: Math.PI, flip: side < 0, size: 1.25 });
      }
      const coat = () => { c.moveTo(-74, 118); c.bezierCurveTo(-74, 66, -52, 44, 0, 44); c.bezierCurveTo(52, 44, 74, 66, 74, 118); c.ellipse(0, 118, 74, 12, 0, 0, Math.PI); };
      k.fill("#0c2814", coat);
      k.neon(C.lime, 5, coat);
      k.decoder(0, down * 3, 1, { body: false, eyes: "wide", look: [watch, down * 0.9], blink, mouth: "flat", tilt: watch * 0.12 });
    });
    k.fill("#050d07", () => c.rect(-10, ground, 500, 110));
    k.neon(C.lime, 3, () => k.poly([[-10, ground], [490, ground]], false), { core: false, glow: 8 });
    // the ball of thread, in hops
    const by = ground - 27 - Math.abs(Math.sin(roll * Math.PI * 4)) ** 1.6 * 38;
    if (roll > 0 && roll < 1) {
      k.neon(C.mint, 3, () => { c.moveTo(bx + 14, by + 20); c.bezierCurveTo(bx + 34, by + 34, bx + 44, by + 6, bx + 66, by + 18 + Math.sin(roll * 40) * 7); }, { core: false, glow: 6 });
      k.at(bx, by, { rot: -roll * 17 }, () => {
        k.fill("#0b2a18", () => k.oval(0, 0, 26));
        k.neon(C.mint, 2.8, () => {
          for (let i = 0; i <= 110; i++) {
            const a = i * 0.27;
            const r = 30 * (0.62 + 0.38 * Math.sin(a * 2.37));
            i ? c.lineTo(Math.cos(a) * r, Math.sin(a) * r) : c.moveTo(0, 18);
          }
        }, { core: false, glow: 6 });
      });
    }
    k.word("CRICKETS", 190, 257, 88, { glow: 14 });
    const dots = [331, 360, 389];
    k.fill(C.white, () => { for (const x of dots) k.box(x - 7, 274, 14, 14, 2); }, { glow: 12, light: C.lime });
    // the cricket, on the three dots
    k.at(358, 252, { rot: -0.06 - down * 0.13, scale: 1.14 }, () => {
      const saw = chirp > 0.3 ? Math.sin(t * 700) * 5 : 0;
      k.neon(C.lime, 3, () => { k.poly([[8, 5], [13, 18]], false); k.poly([[18, 3], [27, 17]], false); k.poly([[-2, 5], [-3, 18]], false); }, { core: false, glow: 5 });
      k.fill("#2f8f3a", () => k.oval(0, 0, 25, 9, 0.06), { glow: 6, light: C.lime });
      k.line(C.lime, 2.6, () => { c.moveTo(-24, 0); c.quadraticCurveTo(-2, -14, 16, -5); });
      k.neon(C.lime, 4, () => k.poly([[-3, 0], [-23 + saw, -25], [-31 + saw, 18]], false), { core: false, glow: 6 });
      const feel = Math.sin(k.TAU * t * 2) * 3;
      k.neon(C.lime, 2.6, () => { c.moveTo(25, -12); c.quadraticCurveTo(30, -34 + feel, 50, -36 + feel); c.moveTo(27, -11); c.quadraticCurveTo(38, -24 - feel, 56, -18 - feel); }, { core: false, glow: 5 });
      k.fill(C.lime, () => k.oval(24, -4, 11), { glow: 8 });
      // it looks up at him, too
      k.fill(C.ink, () => k.oval(26 - down * 5, -6 - down * 4, 3.4));
      // its say: strokes, short and long
      if (chirp > 0.2) k.neon(C.gold, 5, () => {
        for (const [a, r] of [[-1.95, 28], [-1.5, 21], [-1.05, 25]]) {
          c.moveTo(-6 + Math.cos(a) * r, -10 + Math.sin(a) * r);
          c.lineTo(-6 + Math.cos(a) * (r + 6 + chirp * 13), -10 + Math.sin(a) * (r + 6 + chirp * 13));
        }
      }, { core: false, glow: 0 });
    });
  },
});
