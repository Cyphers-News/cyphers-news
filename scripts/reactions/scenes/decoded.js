/* Signs that will not sit still, and then, one after another, they do. */
scene("decoded", {
  says: "Decoded",
  seconds: 2.8,
  still: 0.72,
  draw(k, t) {
    const { C } = k;
    const word = "DECODED";
    const signs = "ｱ7ｶ#ｻ3ﾀ9ﾅ&ﾊ6ﾏ1ﾔ8";
    const done = k.seg(t, 0.56, 0.66);
    k.backdrop(t, { rain: 0.85 * (1 - k.hump(t, 0.5, 0.6, 0.9, 0.99) * 0.7), light: "#14481f", y: 150 });
    if (done > 0) k.rays(t, 240, 140, { alpha: 0.24 * k.hump(t, 0.56, 0.62, 0.86, 0.97) });
    k.ring(k.seg(t, 0.56, 0.9), 240, 140, { reach: 270, width: 12 });
    const size = 134;
    const gap = 57;
    const gone = k.seg(t, 0.93, 1);
    [...word].forEach((letter, i) => {
      const lock = 0.13 + i * 0.062;
      const on = t >= lock && gone === 0;
      const x = 240 + (i - 3) * gap;
      const hit = 1 - k.seg(t, lock, lock + 0.09);
      const pulse = on ? 1 + hit * 0.34 + Math.sin(Math.PI * k.seg(t, 0.56, 0.7)) * 0.1 : 1;
      k.at(x, 140, { scale: pulse }, () => {
        if (on) k.word(letter, 0, 0, size, { fill: hit > 0.35 ? C.white : done > 0 ? C.white : C.lime, glow: done > 0 ? 26 : 16 });
        else k.word(signs[Math.floor(t * 42 + i * 5.3) % signs.length], 0, 0, size * 0.62, { font: "Mono, 'Hiragino Sans'", weight: 500, fill: "#4fae4a", glow: 6, alpha: 0.85 });
      });
      if (on) k.burst(k.seg(t, lock, lock + 0.2), x, 140, { n: 6, reach: 60, size: 2.6, seed: i + 1, fall: 20 });
    });
    // a bar that fills as they lock, as a decoder's would
    const p = k.clamp((t - 0.13) / (6 * 0.062 + 0.02));
    const show = 1 - gone;
    k.at(240, 226, { alpha: show }, () => {
      k.line("rgba(162,255,87,.28)", 8, () => k.poly([[-180, 0], [180, 0]], false));
      if (t > 0.13) k.neon(C.lime, 8, () => k.poly([[-180, 0], [-180 + 360 * p, 0]], false));
      k.mono(`${String(Math.round(p * 100)).padStart(3, " ")}%`, 0, 32, 22, { fill: C.pale });
    });
  },
});
