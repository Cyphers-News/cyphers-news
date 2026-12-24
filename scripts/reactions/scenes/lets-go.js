/* Down, down, and up: a leap with the fist first, the letters hit one after another, and when he lands he shakes them off again. */
scene("lets-go", {
  says: "Let's go",
  seconds: 2.4,
  still: 0.02,
  draw(k, loop) {
    const { C, c } = k;
    // it opens on the whole picture: up in the air, with all the letters there
    const t = (loop + 0.54) % 1;
    const slow = Math.floor(t * 24) / 24;
    const crouch = k.io(k.seg(t, 0.01, 0.12)) * (1 - k.seg(t, 0.15, 0.17));
    const up = k.back(k.seg(t, 0.155, 0.26), 1.7) * (1 - k.in(k.seg(t, 0.72, 0.83)));
    const land = Math.sin(Math.PI * k.seg(t, 0.83, 0.95));
    // the last letter lands with a thud, and so does he
    const [dx, dy] = k.shake(k.seg(t, 0.505, 0.6), 7);
    const [ex, ey] = k.shake(k.seg(t, 0.83, 0.96), 12);
    c.translate(dx + ex, dy + ey);
    k.backdrop(0.4, { light: "#17502a", x: 330, y: 170, rain: 0.3 });
    // the air he goes through
    const fast = k.hump(t, 0.15, 0.18, 0.42, 0.6);
    if (fast > 0) for (let i = 0; i < 12; i++) {
      const p = (t * 9 + k.rand(i)) % 1;
      const x = 262 + i * 19;
      k.line(i % 3 ? C.lime : C.pale, (3 + 3 * k.rand(i + 9)) * fast, () => k.poly([[x, -110 + p * 420], [x, -110 + p * 420 + 50 + 60 * k.rand(i + 3)]], false));
    }
    // the ground falls away under him, and comes back
    const ground = 287 + k.clamp(up) * 70;
    const x = 298 + up * 57;
    k.neon(C.lime, 3.4, () => k.poly([[-20, ground], [500, ground]], false), { core: false, glow: 8 });
    for (const [at, n] of [[0.16, 12], [0.83, 16]]) if (t > at) k.burst(0.1 + 0.9 * k.seg(t, at, at + 0.2), x, ground, { n, reach: 150, spread: 2.9, fall: 30, size: 6.5, seed: n, colors: [C.lime, C.mint] });

    const squash = crouch * 0.3 - k.hump(t, 0.15, 0.175, 0.19, 0.3) * 0.1 + land * 0.3 - k.hump(t, 0.74, 0.8, 0.82, 0.835) * 0.1;
    const air = k.clamp(up);
    const s = 0.84;
    const y = 285 - up * 33 - 149 * s * (1 - squash) + k.wave(slow, 4) * 4 * k.hump(t, 0.26, 0.34, 0.66, 0.72);
    k.at(x, y, { scale: s, rot: up * 0.08 - crouch * 0.05, sx: 1 + squash * 0.5, sy: 1 - squash }, () => {
      const kick = k.hump(t, 0.2, 0.3, 0.7, 0.8);
      for (const side of [-1, 1]) k.at(side * 27, 108, { rot: side * -0.08 + kick * (side < 0 ? 0.95 : 0.2) }, () => {
        k.neon(C.lime, 21, () => k.poly([[0, 0], [0, 26]], false), { core: false, glow: 6 });
        k.line("#0f3019", 15, () => k.poly([[0, 0], [0, 26]], false));
        k.fill("#14401f", () => k.box(-14, 23, 35, 18, 9));
        k.neon(C.lime, 3.6, () => k.box(-14, 23, 35, 18, 9));
      });
      // both fists behind him, and then one goes up and the other to his side
      const fists = [
        [k.mix(-92, -88, air), k.mix(92, 34, air), k.mix(-86, -122, air), k.mix(58, 88, air)],
        [k.mix(92, 68, air), k.mix(92, -110, Math.min(up, 1.03)), k.mix(86, 94, air), k.mix(58, 0, air)],
      ];
      fists.forEach(([fx, fy, bx, by], i) => {
        const arm = () => { c.moveTo(i ? 46 : -46, 82); c.quadraticCurveTo(bx, by, fx, fy + (i ? 10 * air : 8)); };
        k.neon(C.lime, 33, arm, { core: false, glow: 8 });
        k.line("#0f3019", 25, arm);
      });
      const hem = () => c.ellipse(0, 116, 74, 13, 0, 0, Math.PI);
      k.fill("#071a0d", hem);
      k.neon(C.lime, 3.6, hem);
      const go = up > 0.4;
      k.decoder(0, 0, 1, { eyes: go ? "star" : "angry", look: [go ? 0 : -0.2, go ? -0.2 : 0.15], mouth: go ? "grin" : "flat" });
      fists.forEach(([fx, fy], i) => k.at(fx, fy, { scale: 1.15, rot: i ? 0 : -0.5 * air, sx: i ? 1 : -1 }, () => {
        const fist = () => k.box(-22, -21, 44, 38, 14);
        k.fill("#14401f", fist);
        k.neon(C.lime, 3.6, fist);
        k.line(C.lime, 3, () => { for (const kx of [-10, 1, 12]) { c.moveTo(kx, -18); c.lineTo(kx, -4); } });
      }));
    });
    // the letters, one hit each; the landing goes through them like a wave, the nearest first
    const word = [["L", 48, 100], ["E", 88, 100], ["T", 128, 100], ["'", 157, 100], ["S", 189, 100], ["G", 68, 212], ["O", 135, 212], ["!", 187, 212]];
    word.forEach(([letter, lx, ly], i) => {
      const at = 0.215 + i * 0.034;
      const on = k.seg(t, at, at + 0.065);
      if (!on) return;
      const big = i > 4;
      const off = k.seg(t, 0.826 + (234 - lx) * 0.0003, 0.965);
      const hit = 1 - k.out(on);
      k.at(lx - off * (20 + 40 * k.rand(i)), ly - Math.sin(Math.PI * Math.min(1, off * 1.3)) * 40 + off * off * 340, { scale: 1 + hit * (big ? 0.6 : 1.1), rot: off * (i % 2 ? 1 : -0.9) - hit * 0.12 }, () => k.word(letter, 0, 0, big ? 152 : 108, { fill: big ? C.gold : C.white, edge: 12, glow: 18 }));
    });
  },
});
