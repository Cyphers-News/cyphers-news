/* Somebody looks over his own stone, pops out of it, shrugs, waves, and is pulled back in; the arm goes last. */
scene("rip", {
  says: "RIP",
  seconds: 3,
  still: 0.47,
  draw(k, t) {
    const { C, c } = k;
    k.backdrop(0.4, { light: "#103a2a", x: 280, y: 120, rain: 0.3 });
    // a moon, and you can see it through him
    k.fill("#2b7a4b", () => k.oval(304, 98, 90), { glow: 24, light: "#1c5a38" });
    k.fill("#1b5634", () => { k.oval(268, 150, 17, 13); k.oval(352, 72, 19, 17); k.oval(296, 36, 12, 10); k.oval(356, 136, 11, 9); });

    const peek = k.back(k.seg(t, 0.04, 0.1), 2.2);
    const duck = k.hump(t, 0.19, 0.23, 0.235, 0.25);
    const rise = k.back(k.seg(t, 0.245, 0.33), 1.2);
    const sink = k.in(k.seg(t, 0.85, 0.92));
    const y = 292 - peek * 122 + duck * 16 - rise * 71 + sink * 200 + k.wave(t, 3) * 3 * k.seg(t, 0.33, 0.4);
    const long = Math.sin(Math.PI * k.seg(t, 0.24, 0.34)) * 0.12 + sink * 0.3 - duck * 0.06;
    const shrug = k.back(k.seg(t, 0.37, 0.42), 2.4) * (1 - k.io(k.seg(t, 0.53, 0.58)));
    const bye = k.io(k.seg(t, 0.58, 0.63));
    const look = t < 0.24 ? k.hump(t, 0.1, 0.12, 0.135, 0.15) * -1 + k.hump(t, 0.145, 0.165, 0.18, 0.2) : 0;
    const tilt = shrug * 0.17 - bye * 0.07 + look * 0.06;
    const s = 0.9;
    k.at(240, y, { rot: tilt, scale: s, sx: 1 - long * 0.6, sy: 1 + long }, () => {
      const sheet = "rgba(143,233,255,.2)";
      // an arm: a sleeve, and a mitten which turns at the wrist
      const arm = (side, hx, hy, rot, flip) => {
        const [sx, sy] = [side * 53, 58];
        const a = Math.atan2(hy - sy, hx - sx);
        const [nx, ny] = [Math.sin(a) * 12, -Math.cos(a) * 12];
        const edges = () => { c.moveTo(sx + nx, sy + ny); c.lineTo(hx + nx, hy + ny); c.moveTo(sx - nx, sy - ny); c.lineTo(hx - nx, hy - ny); };
        k.fill(sheet, () => k.poly([[sx + nx, sy + ny], [hx + nx, hy + ny], [hx - nx, hy - ny], [sx - nx, sy - ny]]));
        k.neon(C.ice, 3.6, edges, { glow: 8 });
        k.at(hx, hy, { rot, scale: 1.3, sx: flip ? -1 : 1 }, () => {
          const mitten = () => { c.moveTo(-9, 2); c.bezierCurveTo(-17, -6, -24, -14, -20, -19); c.bezierCurveTo(-16, -23, -11, -17, -9, -15); c.bezierCurveTo(-12, -30, -7, -35, 2, -35); c.bezierCurveTo(14, -35, 16, -22, 13, -10); c.bezierCurveTo(12, -4, 10, 0, 9, 2); };
          k.fill("#1d5f55", mitten);
          k.neon(C.ice, 3, mitten, { glow: 8 });
        });
      };
      const up = Math.sin(k.TAU * 7 * t);
      // the waving hand stays up when the rest of him has gone
      const late = (152 + k.in(k.seg(t, 0.955, 0.985)) * 90 - y) / s / (1 + long);
      const hy = k.mix(k.mix(92, 16, shrug), 0, bye);
      if (rise > 0.3) arm(-1, -74 - shrug * 24, 92 - shrug * 46, k.mix(-2.6, -1.25, shrug), true);
      if (rise > 0.3) arm(1, k.mix(74 + shrug * 24, 94, bye) + bye * up * 12 - sink * 50, sink > 0 ? Math.min(hy, late) : hy, k.mix(k.mix(2.6, 0.9, shrug), 0.25, bye) + bye * up * 0.34, bye < 0.5);
      // one sheet: the hood, and what hangs from it
      const hem = (i) => Math.sin(k.TAU * (t * 3 + i * 0.3)) * 5;
      const body = () => {
        c.moveTo(-54, 40);
        c.bezierCurveTo(-74, 8, -66, -46, -20, -66);
        c.bezierCurveTo(-4, -73, 14, -84, 27, -90);
        c.bezierCurveTo(27, -78, 34, -66, 44, -52);
        c.bezierCurveTo(70, -20, 68, 16, 54, 40);
        c.bezierCurveTo(50, 54, 54, 70, 50 + hem(0), 90);
        c.quadraticCurveTo(34, 66, 18 + hem(1), 90);
        c.quadraticCurveTo(2, 66, -16 + hem(2), 90);
        c.quadraticCurveTo(-32, 66, -50 + hem(3), 90);
        c.bezierCurveTo(-54, 70, -50, 54, -54, 40);
        c.closePath();
      };
      k.fill(sheet, body);
      k.neon(C.ice, 4, body, { glow: 14 });
      k.fill("rgba(2,12,10,.8)", () => k.oval(0, 2, 45, 43));
      for (const side of [-1, 1]) k.at(side * 18 + look * 13 + shrug * 5, -1, {}, () => {
        if (bye > 0.3) k.neon(C.ice, 5, () => c.arc(0, 6, 10, Math.PI * 1.08, Math.PI * 1.92));
        else if (shrug > 0.3) k.fill(C.ice, () => { c.moveTo(-11, -2); c.lineTo(11, -2); c.ellipse(0, -2, 11, 10, 0, 0, Math.PI); }, { glow: 12 });
        else { k.fill(C.ice, () => k.oval(0, 0, 9.5, 13.5), { glow: 14 }); k.fill(C.white, () => k.oval(-2.6, -4.6, 2.4, 3.2)); }
      });
      if (rise > 0.5) k.neon(C.ice, 3.8, () => (shrug > 0.3 && bye < 0.3 ? k.poly([[-6, 26], [15, 26]], false) : c.arc(0, 18, 11, Math.PI * 0.15, Math.PI * 0.85)));
    });
    // what he throws up flies off to both sides, and leaves his face alone
    for (const side of [-1, 1]) k.burst(k.seg(t, 0.25, 0.4), 240 + side * 92, 210, { n: 7, reach: 120, spread: 1.1, aim: -Math.PI / 2 + side * 0.85, fall: 80, size: 5, seed: 5 + side, colors: [C.ice, C.white, C.mint] });
    // the stone; it shakes when somebody comes through it
    const knock = Math.sin(k.TAU * 10 * t) * 0.05 * k.hump(t, 0, 0.015, 0.03, 0.06) + k.shake(k.seg(t, 0.25, 0.36), 0.04)[0] + k.shake(k.seg(t, 0.9, 0.97), 0.03)[0];
    k.at(240, 300, { rot: knock }, () => {
      const stone = () => {
        c.moveTo(-100, 10);
        c.lineTo(-100, -62);
        c.ellipse(0, -62, 100, 54, 0, Math.PI, 0);
        c.lineTo(100, 10);
      };
      k.fill("#0c2415", stone);
      k.neon(C.lime, 5.5, stone);
      k.word("RIP", 0, -50, 112, { glow: 16 });
    });
    k.neon(C.lime, 3.6, () => {
      for (const [x, lean] of [[78, -8], [95, 1], [112, 9], [370, -9], [387, -1], [405, 8]]) {
        c.moveTo(x, 304);
        c.quadraticCurveTo(x, 286, x + lean, 266);
      }
    }, { core: false, glow: 6 });
  },
});
