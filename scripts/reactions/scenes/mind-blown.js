/* The hood pops, and what was in it comes out: numbers. */
scene("mind-blown", {
  says: "Mind blown",
  seconds: 2.6,
  still: 0.46,
  draw(k, t) {
    const { C, c } = k;
    const go = k.seg(t, 0.2, 0.86);
    const swell = k.hump(t, 0.02, 0.19, 0.2, 0.25);
    const [dx, dy] = k.shake(k.seg(t, 0.2, 0.52), 11);
    c.translate(dx, dy);
    k.backdrop(t, { light: go > 0 && go < 0.5 ? "#2c7a34" : "#123f1f", y: 120 });
    if (go > 0) k.rays(t * 2, 240, 118, { alpha: 0.32 * (1 - go) });
    k.ring(go * 1.5, 240, 112, { reach: 250, width: 10 });
    // out of the top of the hood
    for (let i = 0; i < 3; i++) k.burst(k.seg(t, 0.2 + i * 0.045, 0.8 + i * 0.06), 240, 104, { n: 13, glyphs: "3691337777", reach: 230 - i * 20, spread: 2.5, fall: 150, size: 6 - i * 0.6, seed: i + 2 });
    k.burst(go * 1.25, 240, 104, { n: 34, reach: 250, spread: 3.4, fall: 60, size: 4, seed: 9 });
    const up = k.out(k.seg(t, 0.2, 0.34)) * (1 - k.io(k.seg(t, 0.8, 0.96)));
    k.decoder(240, 178 + swell * 7, 1.02, { eyes: up > 0.1 ? "wide" : "open", look: [0, up > 0.1 ? -0.35 : 0], mouth: up > 0.1 ? "o" : "flat", squash: swell * 0.1 - up * 0.05, hands: [{ x: -60 - up * 10, y: 24 - up * 34, rot: -0.5 }, { x: 60 + up * 10, y: 24 - up * 34, rot: 0.5, flip: true }] });
    k.word("MIND BLOWN", 240, 262, 62, { edge: 12, glow: 20 });
  },
});
