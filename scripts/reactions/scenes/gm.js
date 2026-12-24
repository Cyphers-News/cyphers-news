/* No coffee, no morning: half asleep he takes one sip, and up come the sun, two letters in it, and both his arms. */
scene("gm", {
  says: "GM",
  seconds: 2.8,
  still: 0.6,
  draw(k, t) {
    const { C, c } = k;
    const sip = k.hump(t, 0.06, 0.13, 0.22, 0.27);
    const up = k.back(k.seg(t, 0.28, 0.37), 1.5) * (1 - k.io(k.seg(t, 0.82, 0.94)));
    const rise = k.back(k.seg(t, 0.29, 0.41), 1.7) * (1 - k.io(k.seg(t, 0.83, 0.96)));
    // he nods off at the end of the loop and wakes at the start of it
    const nod = Math.sin(Math.PI * k.seg((t + 0.1) % 1, 0, 0.17));
    const [sunX, sunY] = [342, 318 - rise * 182];
    k.backdrop(0, { light: "#12381d", x: sunX, y: 230, rain: 0 });
    if (rise > 0) k.at(sunX, sunY, { alpha: rise }, () => {
      const day = c.createRadialGradient(0, 0, 60, 0, 0, 330);
      day.addColorStop(0, "rgba(44,130,56,.75)");
      day.addColorStop(1, "rgba(44,130,56,0)");
      c.fillStyle = day;
      c.fillRect(-500, -400, 1000, 800);
    });
    // the last stars go out
    for (const [x, y, r] of [[236, 60, 15], [330, 112, 11], [420, 54, 17]]) k.glint(x, y, r * (1 - k.clamp(rise * 1.6)), 0.9, C.pale);
    k.ring(k.seg(t, 0.36, 0.56), sunX, sunY, { reach: 270, width: 10 });
    // the sun: two rings, and rays that swap, long and short, as on a neon sign
    k.at(sunX, sunY, {}, () => {
      const grow = k.back(k.seg(t, 0.36, 0.45), 3) * (1 - k.seg(t, 0.8, 0.86));
      const swap = Math.floor(t * 14) % 2;
      if (grow > 0) k.neon(C.lime, 7, () => {
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * k.TAU;
          const far = 114 + (i % 2 === swap ? 24 : 9) * grow;
          c.moveTo(Math.cos(a) * 114, Math.sin(a) * 114);
          c.lineTo(Math.cos(a) * far, Math.sin(a) * far);
        }
      }, { glow: 9 });
      k.neon(C.lime, 5, () => k.oval(0, 0, 98), { core: false, glow: 10 });
      k.fill("#17502a", () => k.oval(0, 0, 80));
      k.neon(C.lime, 8, () => k.oval(0, 0, 80), { glow: 14 });
      k.word("GM", 0, 2, 148, { fill: C.gold, edge: 12, glow: 18 });
    });
    const hill = (y, high, from, color) => {
      const path = () => {
        c.moveTo(-10, y - high * Math.sin(from));
        for (let x = 0; x <= 500; x += 20) c.lineTo(x, y - high * Math.sin(x * 0.012 + from) - high * 0.4 * Math.sin(x * 0.027 + from * 2));
      };
      k.fill(color, () => { path(); c.lineTo(500, 330); c.lineTo(-10, 330); });
      k.neon(C.lime, 3.4, path, { core: false, glow: 8 });
    };
    hill(246, 13, 1.2, "#0b2612");

    const y = 156 + nod * 8 - sip * 4 - up * 16;
    const tilt = nod * 0.09 - sip * 0.17 + up * 0.04;
    const coat = () => { c.moveTo(30, 320); c.bezierCurveTo(32, 240, 52, y + 52, 108, y + 50); c.bezierCurveTo(164, y + 52, 184, 240, 186, 320); };
    k.fill("#0d2a16", coat);
    k.neon(C.lime, 4, coat);
    /** From where it hangs, by way of his mouth, to over his head. */
    const from = (low, mouth, high) => low.map((v, i) => v + (mouth[i] - v) * sip + (high[i] - v) * up);
    const sleeve = (shoulder, bend, hand) => {
      const path = () => { c.moveTo(...shoulder); c.quadraticCurveTo(...bend, ...hand); };
      k.neon(C.lime, 34, path, { core: false, glow: 8 });
      k.line("#0d2a16", 27, path);
      // no seam where it leaves the coat
      k.fill("#0d2a16", () => k.oval(k.mix(shoulder[0], 108, 0.2), shoulder[1] + 9, 20));
    };
    const wave = up > 0.8 ? Math.sin(k.TAU * k.seg(t, 0.44, 0.78) * 4) : 0;
    const free = from([42, 336, -2.7], [42, 336, -2.7], [35, 84, -0.12]);
    const mug = from([188, 222, 0.04], [140, 188 + Math.abs(k.wave(t, 14)) * 3, -0.66], [200, 80, 0.12]);
    free[0] += wave * 9;
    sleeve([66, 238], from([36, 262], [36, 262], [4, 196]), [free[0] + 2, free[1] + 14]);
    sleeve([150, 238], from([148, 280], [196, 262], [212, 196]), [mug[0] - 26, mug[1] + 20]);
    const awake = t > 0.26 && t < 0.89;
    k.decoder(108, y, 1.04, {
      body: false,
      eyes: sip > 0.5 ? "shut" : t > 0.24 && t < 0.31 ? "wide" : awake ? "happy" : "half",
      mouth: sip > 0.3 ? "" : t < 0.24 || !awake ? "flat" : t < 0.31 ? "" : "grin",
      blink: nod * 0.75,
      tilt,
      squash: nod * 0.05 - up * 0.05,
    });
    k.hand(free[0], free[1], { rot: free[2] + wave * 0.4, flip: true, size: 1.35 });
    k.at(mug[0], mug[1], { rot: mug[2] }, () => {
      if (sip < 0.5) for (const side of [-1, 1]) k.line("rgba(245,252,239,.85)", 5, () => {
        for (let j = 0; j <= 8; j++) {
          const p = j / 8;
          const at = [side * 9 + Math.sin(k.TAU * (p * 0.8 - 2 * t) + side) * 6 * p, -34 - p * 34 * (1 - sip * 2)];
          j ? c.lineTo(...at) : c.moveTo(...at);
        }
      });
      k.neon(C.pale, 7, () => k.oval(30, 1, 12, 13), { core: false, glow: 8 });
      k.fill("#14401f", () => k.box(-27, -26, 54, 52, 8), { glow: 10, light: C.ink });
      k.neon(C.pale, 4.6, () => k.box(-27, -26, 54, 52, 8), { glow: 8 });
      k.hand(-13, 9, { rot: 1.12, size: 1.35 });
    });
    k.glint(mug[0] + 22, mug[1] - 26, 34 * Math.sin(Math.PI * k.seg(t, 0.4, 0.52)));
    hill(306, 12, 3.9, "#071a0d");
  },
});
