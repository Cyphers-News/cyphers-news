/* An arrow, the very middle, and somebody leans in, jerks a thumb at it and lifts his eyebrows. Who said so? He said so. */
scene("called-it", {
  says: "Called it",
  seconds: 2.7,
  still: 0.565,
  draw(k, t) {
    const { C, c } = k;
    const hit = 0.15;
    const wobble = (from, to, turns, by) => {
      const p = k.seg(t, from, to);
      return Math.sin(p * k.TAU * turns) * (1 - p) ** 2 * by;
    };
    const [dx, dy] = k.shake(k.seg(t, hit, hit + 0.12), 13);
    c.translate(dx, dy);
    k.backdrop(0.4, { y: 120, rain: 0.4 });
    const p = k.seg(t, hit, hit + 0.15);
    if (p > 0 && p < 0.7) k.rays(0, 240, 118, { alpha: 0.36 * (1 - p / 0.7) });

    // the target, on its legs, and what is stuck in it; at the end it turns its other side to us
    const shove = k.back(k.seg(t, 0.32, 0.4), 2.6) * (1 - k.io(k.seg(t, 0.86, 0.95)));
    const turn = Math.cos(Math.PI * k.back(k.seg(t < 0.2 ? t + 1 : t, 0.88, 1.05), 2.4));
    const arrow = () => {
      const long = 142;
      const feathers = () => [1, -1].forEach((s) => k.poly([[-long + 46, 0], [-long + 14, s * 21], [-long - 20, s * 21], [-long + 2, 0]]));
      k.line(C.ink, 17, () => k.poly([[-4, 0], [-long, 0]], false));
      k.line(C.ink, 9, feathers);
      k.fill(C.ice, feathers);
      k.line(C.white, 8, () => k.poly([[0, 0], [-long, 0]], false));
    };
    const aim = 0.53;
    k.at(240 - 92 * shove, 330, { rot: wobble(hit, hit + 0.145, 2, 0.18) + wobble(0.33, 0.42, 1, -0.12) }, () => {
      k.line(C.steel, 9, () => k.poly([[-62, 0], [-18, -190], [18, -190], [62, 0]], false));
      k.at(0, -212, { sx: Math.abs(turn), sy: 1 - Math.abs(wobble(hit, hit + 0.145, 1.5, 0.18)) }, () => {
        [[101, C.pale], [79, "#0c2a15"], [57, C.lime], [35, "#0c2a15"], [16, C.gold]].forEach(([r, color], i) => k.fill(color, () => k.oval(0, 0, r), i ? {} : { glow: 14, light: C.lime }));
        if (t < hit || (t > 0.8 && turn < 0)) return;
        k.line(C.ink, 3.4, () => [[-0.4, 40], [1.1, 30], [2.2, 44], [3.6, 33], [5, 38]].forEach(([a, r]) => k.poly([[0, 0], [Math.cos(a + 0.25) * r * 0.5, Math.sin(a + 0.25) * r * 0.5], [Math.cos(a) * r, Math.sin(a) * r]], false)));
        k.at(0, 0, { rot: aim + wobble(hit, hit + 0.145, 3.5, 0.3) }, arrow);
      });
    });
    // there, it says, and there it goes
    if (t < hit) k.glint(240, 118, 46 * Math.sin(Math.PI * k.seg(t, 0.03, 0.13)));
    if (t > hit - 0.1 && t < hit) k.at(240, 118, { rot: aim }, () => {
      const far = -640 * (1 - k.seg(t, hit - 0.1, hit));
      for (const y of [-26, 0, 26]) k.line("rgba(143,233,255,.45)", 5, () => k.poly([[far - 190, y], [far - 330 - y * 2, y]], false));
      k.at(far, 0, {}, () => { arrow(); k.fill(C.white, () => k.poly([[12, 0], [-22, -15], [-14, 0], [-22, 15]]), { glow: 8, light: C.ice }); });
    });
    k.ring(p, 240, 118, { reach: 240, width: 10 });
    k.burst(p, 240, 118, { n: 20, reach: 200, size: 5, colors: [C.gold, C.pale, C.lime] });

    // and the one who knew: a look at it, a look at us, and twice the eyebrows with the thumb
    const come = k.back(k.seg(t, 0.26, 0.365), 1.6) * (1 - k.in(k.seg(t, 0.85, 0.95)));
    const us = k.io(k.seg(t, 0.47, 0.51));
    const first = Math.sin(Math.PI * k.seg(t, 0.53, 0.6));
    const jerk = first + Math.sin(Math.PI * k.seg(t, 0.63, 0.7));
    const s = 1.3;
    const x = 620 - 262 * come + first * 6;
    const y = 134 + first * 6;
    const tilt = -0.5 + 0.42 * k.clamp(come, 0, 1.2) - first * 0.06;
    if (come > 0) {
      k.at(x, y, { scale: s, rot: tilt }, () => {
        k.fill("#071a0d", () => k.box(-74, 110, 148, 90));
        k.neon(C.lime, 3.4, () => { for (const side of [-74, 74]) { c.moveTo(side, 116); c.lineTo(side, 200); } });
      });
      k.decoder(x, y, s, { eyes: "flat", eye: "rgba(0,0,0,0)", tilt });
      k.at(x, y, { scale: s, rot: tilt }, () => {
        const look = [k.mix(-8, 0, us), k.mix(2, 4, us)];
        for (const side of [-1, 1]) {
          const blink = k.hump(t, 0.455, 0.47, 0.48, 0.5);
          k.at(side * 19 + look[0] * 0.6, 1, { sy: 1 - 0.9 * blink }, () => {
            // an eye with the lid half down
            const lid = side < 0 ? -1 : -4;
            const eye = () => { const a = Math.asin(lid / 15); c.ellipse(0, 0, 15, 15, 0, a, Math.PI - a); c.closePath(); };
            k.fill(C.lime, eye, { glow: 15 });
            c.save();
            c.beginPath();
            eye();
            c.clip();
            k.fill("#041008", () => k.oval(look[0] * 0.8, look[1], 6, 6.6));
            c.restore();
          });
          const up = (side < 0 ? 0 : 5) + jerk * 10;
          k.neon(C.lime, 5, () => { c.moveTo(side * 19 + look[0] * 0.6 - 13, -11 - up + (side < 0 ? -1 : 2)); c.quadraticCurveTo(side * 19 + look[0] * 0.6, -16 - up * 1.5, side * 19 + look[0] * 0.6 + 13, -11 - up + (side < 0 ? 2 : -1)); });
        }
        // the grin goes up at one end
        k.fill(C.lime, () => { c.moveTo(-15 + look[0] * 0.4, 22); c.quadraticCurveTo(4, 27, 20 + look[0] * 0.4, 14); c.bezierCurveTo(20, 34, -6, 42, -15 + look[0] * 0.4, 22); }, { glow: 12 });
        k.glint(11, 23, 27 * k.hump(t, 0.735, 0.77, 0.79, 0.835));
      });
      const rise = k.back(k.seg(t, 0.36, 0.43), 2.2) * (1 - k.in(k.seg(t, 0.84, 0.91)));
      const [hx, hy] = [272 - jerk * 24, 340 - 156 * rise - jerk * 4];
      const sleeve = () => { c.moveTo(x - 30, 262); c.quadraticCurveTo(hx + 34, hy + 52, hx + 6, hy + 10); };
      if (rise > 0) {
        k.neon(C.lime, 38, sleeve, { glow: 8, core: false });
        k.line("#0f3019", 30, sleeve);
        k.at(hx, hy, { scale: 1.5, rot: 0.12 + jerk * 0.2 }, () => {
          const thumb = () => c.roundRect(-44, -17, 42, 20, 10);
          const fist = () => k.box(-17, -20, 40, 39, 14);
          for (const shape of [thumb, fist]) { k.fill("#1b5429", shape); k.neon(C.lime, 2.8, shape, { glow: 9 }); }
          k.line(C.lime, 2.4, () => { for (const fy of [-7, 2, 11]) { c.moveTo(5, fy); c.lineTo(18, fy); } });
        });
      }
    }
    const up = k.back(k.seg(t, 0.33, 0.405)) * (1 - k.in(k.seg(t, 0.87, 0.95)));
    if (up > 0) k.word("CALLED IT", 240, 350 - 93 * up, 90, { edge: 13, glow: 16 });
  },
});
