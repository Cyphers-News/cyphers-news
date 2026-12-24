/* Everything goes up in green flames, the tip of his hood too. He lets it burn a while, pinches it out like a candle, and looks at us again. */
scene("fire", {
  says: "Fire",
  seconds: 2.6,
  still: 0.3,
  draw(k, t) {
    const { C, c } = k;
    const jump = k.hump(t, 0.08, 0.13, 0.13, 0.24);
    // the flames lick at every other picture, as drawn ones do
    const slow = Math.floor(t * 26) / 26;
    // low, lower still, and then up past the mark
    const up = k.back(k.seg(t, 0.08, 0.18), 2.4) * (1 - k.io(k.seg(slow, 0.64, 0.88)));
    const flare = 0.5 - 0.16 * k.hump(t < 0.07 ? slow : t, 0, 0.06, 0.07, 0.11) + 0.6 * up;
    // one tongue: a wave runs up it and whips the tip
    const tongue = (x, y, high, wide, from) => {
      const h = high * (1 + 0.16 * k.wave(slow, 4, from * 1.7));
      const left = [];
      const right = [];
      for (let i = 0; i <= 8; i++) {
        const p = i / 8;
        const sway = Math.sin(k.TAU * (p * 0.95 - 4 * slow + from)) * Math.min(wide * 0.5, h * 0.22) * p ** 1.3;
        const half = wide * 0.5 * (1 - p) ** 0.8 * (0.8 + 0.7 * Math.sin(Math.PI * p ** 0.7));
        left.push([x + sway - half, y - p * h]);
        right.unshift([x + sway + half, y - p * h]);
      }
      const all = [...left, ...right];
      c.moveTo(...all[0]);
      for (let i = 1; i < all.length - 1; i++) c.quadraticCurveTo(...all[i], (all[i][0] + all[i + 1][0]) / 2, (all[i][1] + all[i + 1][1]) / 2);
      c.lineTo(...all[all.length - 1]);
      c.closePath();
    };
    // (lower in the middle, where he is)
    const row = (n, high, wide, seed, middle = 1) => {
      for (let i = 0; i < n; i++) {
        const x = 240 + ((i + 0.5) / n - 0.5) * 510;
        tongue(x, 322, high * (0.75 + 0.45 * k.rand(seed + i)) * (Math.abs(x - 240) < 70 ? middle : 1), wide, k.rand(seed * 3 + i));
      }
    };
    k.backdrop(0, { light: "#164a20", y: 200, rain: 0 });
    k.neon("#6fdc4c", 4, () => row(5, 270 * flare, 150, 2), { core: false, glow: 12 });
    k.fill("#0f3f1c", () => row(5, 270 * flare, 150, 2));
    k.fill("#1f7430", () => row(6, 200 * flare, 104, 21));

    // his hood burns like a candle
    const lit = k.back(k.seg(t, 0.17, 0.23), 3) * (1 - k.seg(t, 0.585, 0.605));
    const reach = k.out(k.seg(t, 0.5, 0.575)) * (1 - k.io(k.seg(t, 0.65, 0.73)));
    const see = k.hump(t, 0.43, 0.47, 0.62, 0.66);
    const lean = see * -0.06;
    const [x, y, s] = [240, 124 - jump * 7, 0.94];
    k.decoder(x, y, s, { eyes: "half", look: [see * 0.7, see * -1.2], tilt: lean, squash: jump * -0.09, blink: Math.max(k.hump(t, 0.3, 0.33, 0.36, 0.4), k.hump(t, 0.74, 0.78, 0.8, 0.85)) });
    k.at(x, y, { scale: s, rot: lean }, () => {
      if (lit > 0) {
        k.fill(C.lime, () => tongue(27, -74, 52 * lit, 26 * Math.min(1.3, lit), 0.3), { glow: 10 });
        k.fill(C.white, () => tongue(27, -76, 27 * lit, 13, 0.3));
      }
    });
    k.fill("#4db43a", () => row(6, 150 * flare, 94, 40, 0.6));
    // what is left of the candle: three puffs
    for (const [i, side] of [[0, 1], [1, -1], [2, 1]]) {
      const p = k.seg(t, 0.595 + i * 0.03, 0.78 + i * 0.03);
      if (p > 0 && p < 1) k.fill(C.pale, () => k.oval(266 + side * Math.sin(p * 4) * 10, 44 - k.out(p) * 34, 12 * Math.sin(Math.PI * p ** 0.6)), { glow: 6 });
    }
    if (reach > 0) {
      const pinch = k.hump(t, 0.565, 0.585, 0.6, 0.62);
      // the hand swings round the letters, not through them
      const [hx, hy] = [k.mix(376, 285 - pinch * 7, reach) + Math.sin(Math.PI * reach) * 38, k.mix(250, 52 - pinch * 5, reach)];
      const sleeve = () => { c.moveTo(330, 250); c.quadraticCurveTo(k.mix(380, 372, reach), k.mix(270, 128, reach), hx + 12, hy + 14); };
      k.line(C.ink, 46, sleeve);
      k.neon(C.lime, 34, sleeve, { core: false, glow: 8 });
      k.line("#0f3019", 27, sleeve);
      k.hand(hx, hy, { rot: -0.75 + pinch * 0.12, size: 1.4 });
    }
    k.at(240, 278, { sy: 1 + jump * 0.13, sx: 1 - jump * 0.04 }, () => k.word("FIRE", 0, -58, 164, { edge: 16, glow: 14 }));
    // and some of it in front of the letters, where they leave it room
    const near = (size) => () => [[14, 74], [70, 92], [123, 64], [186, 70], [235, 46], [284, 70], [354, 66], [410, 94], [466, 76]].forEach(([x, high], i) => tongue(x, 316, high * flare * size, 62 * size, k.rand(i + 60)));
    k.fill(C.lime, near(1), { glow: 8 });
    k.fill(C.pale, near(0.55));
  },
});
