/* Two words from two sides, and the same number in both. */
scene("sync", {
  says: "Sync!",
  seconds: 2.4,
  still: 0.5,
  draw(k, t) {
    const { C, c } = k;
    const near = k.in(k.seg(t, 0.09, 0.24));
    const hit = k.seg(t, 0.24, 0.7);
    const off = k.io(k.seg(t, 0.85, 1));
    const [dx, dy] = k.shake(k.seg(t, 0.24, 0.52), 13);
    c.translate(dx, dy);
    k.backdrop(t, { light: hit > 0 && hit < 0.4 ? "#2f8a38" : "#123f1f", y: 116 });
    if (hit > 0) k.rays(t * 2, 240, 118, { alpha: 0.34 * (1 - k.seg(t, 0.3, 0.95)) });
    k.ring(hit, 240, 118, { reach: 290, width: 11 });
    k.ring(k.seg(t, 0.3, 0.78), 240, 118, { reach: 240, width: 9, color: C.ice });
    k.burst(hit, 240, 118, { n: 40, reach: 270, size: 4.4, fall: 60 });
    // half of each is in the picture from the start; they draw back a little before they go
    const apart = 206;
    const x = k.mix(apart + 20 * k.io(k.seg(t, 0, 0.09)), 72, near) + k.spring(k.seg(t, 0.24, 0.58)) * 12 + off * (apart - 84);
    const size = 168;
    for (const side of [-1, 1]) {
      // the way they came, while they are on it
      if (t < 0.24) for (let i = 1; i < 5; i++) k.word("33", 240 + side * (x + i * 26), 118, size, { fill: side < 0 ? C.lime : C.ice, glow: 0, alpha: 0.12 * (5 - i) * near });
      k.word("33", 240 + side * x, 118, size, { fill: hit > 0 && hit < 0.16 ? C.white : side < 0 ? C.lime : C.ice, light: side < 0 ? C.lime : C.ice, glow: 24 });
    }
    const pop = k.back(k.seg(t, 0.27, 0.41));
    if (t > 0.27 && off < 1) k.at(240, 246, { scale: pop * (1 - off), rot: k.wave(t, 2) * 0.015 }, () => k.word("SYNC!", 0, 0, 82, { edge: 13, glow: 22, fill: C.gold }));
  },
});
