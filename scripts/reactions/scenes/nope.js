/* It has seen it, looks at you, and pulls the strings: once, twice, and where there was a face there is a bow. Then one eye comes to see whether it is over. */
scene("nope", {
  says: "Nope",
  seconds: 2.9,
  still: 0.42,
  draw(k, t) {
    const { C, c } = k;
    /** From mark to mark: [[when, what, how], …]. */
    const along = (marks) => marks.reduce((v, [at, to, how = k.io], i) => (i && t >= marks[i - 1][0] ? k.mix(marks[i - 1][1], to, how(k.seg(t, marks[i - 1][0], at))) : v), marks[0][1]);
    const bump = (a, b) => Math.sin(Math.PI * k.seg(t, a, b));
    // the hole in the hood: 1 is all of it, 0 is shut
    const open = along([[0, 1], [0.17, 1], [0.205, 0.5, k.back], [0.265, 0.5], [0.295, 0, k.in], [0.64, 0], [0.685, 0.5, k.back], [0.835, 0.5], [0.905, 1, k.back], [1, 1]]);
    const pull = along([[0, 0], [0.1, 0], [0.17, -0.2], [0.205, 0.6, k.back], [0.235, 0.6], [0.265, 0.15], [0.295, 1, k.in], [0.33, 0.9], [0.62, 0.9], [0.685, 0.66, k.back], [0.835, 0.66], [0.905, 0], [1, 0]]);
    const jerk = bump(0.17, 0.25) * 0.55 + bump(0.28, 0.36);
    const tied = k.back(k.seg(t, 0.29, 0.36), 3) * (1 - k.io(k.seg(t, 0.84, 0.89)));
    // nobody in, and it still shakes its head
    const no = Math.sin(k.TAU * 2.5 * k.seg(t, 0.42, 0.61)) * bump(0.41, 0.63);
    const late = Math.sin(k.TAU * 2.5 * k.seg(t, 0.435, 0.625)) * bump(0.42, 0.66);
    const s = 1.3;
    const x = 240 + no * 15;
    const y = 124 + jerk * 11 - pull * 2 - bump(0.09, 0.19) * 5 - bump(0.84, 0.95) * 7;
    k.backdrop(t, { y: 130, rain: 0.4, light: "#14481f" });
    const drop = jerk * 9 - bump(0.09, 0.19) * 6 - bump(0.23, 0.29) * 5;
    const shoulders = () => { c.moveTo(136, 340); c.bezierCurveTo(134, 226 + drop, 176, 186 + drop, 240, 186 + drop); c.bezierCurveTo(304, 186 + drop, 346, 226 + drop, 344, 340); };
    k.fill("#0d2a16", shoulders);
    k.neon(C.lime, 4.2, shoulders);
    const hole = k.clamp(open);
    const cy = 2 + (1 - hole) * 6;
    const rx = 45 * open;
    const ry = 43 * open;
    const knot = cy + ry + 3 - 4 * tied * (1 - hole);
    k.at(x, y, { scale: s, rot: no * 0.2, sx: 1 + jerk * 0.06 - tied * 0.03, sy: 1 - jerk * 0.13 }, () => {
      const dark = c.createRadialGradient(0, 2, 6, 0, 2, 52);
      dark.addColorStop(0, "#0b2a14");
      dark.addColorStop(1, "#010301");
      k.fill(dark, () => k.oval(0, 2, 47, 45));
      if (t > 0.5 && t < 0.86) {
        // one eye at the hole: left, right, and it shuts before the hood opens
        const look = along([[0.5, 0], [0.7, 0], [0.72, -1], [0.76, -1], [0.785, 1], [0.82, 1], [0.835, 0]]);
        const lid = k.seg(t, 0.825, 0.85);
        if (open > 0.1) k.at(look * 2.5, cy, { sy: Math.max(0.14, 1 - lid) }, () => {
          k.fill(C.lime, () => k.oval(0, 0, 15, 17), { glow: 14 });
          if (lid < 0.5) k.fill("#041008", () => k.oval(look * 6, 0, 6.4, 7.6));
        });
      } else if (open > 0.1) {
        // it has seen something over there; then it looks at you, and the eyes go flat
        const flat = k.hump(t, 0.085, 0.11, 0.915, 0.94);
        const look = t > 0.5 ? -k.io(k.seg(t, 0.94, 0.97)) : k.io(k.seg(t, 0.045, 0.085)) - 1;
        const near = hole ** 0.8;
        for (const side of [-1, 1]) k.at(side * 18.5 * near + look * 11, cy - 3, { scale: k.mix(0.6, 1, near), sx: 1 + 0.16 * side * look }, () => {
          k.fill(C.lime, () => (flat > 0.6 ? k.box(-10.5, -3.4, 21, 6.8, 3.4) : k.oval(0, 0, k.mix(10, 10.5, flat), k.mix(14, 4, flat))), { glow: 15 });
          if (flat < 0.3) k.fill(C.white, () => k.oval(-2.6, -5, 2.3, 3.2));
        });
        k.neon(C.lime, 3.8, () => k.poly([[-9 * near + look * 9, cy + 23 * near], [9 * near + look * 9, cy + 23 * near]], false));
      }
      // the hood, with a hole in it that gets smaller
      const hood = () => { c.moveTo(-54, 40); c.bezierCurveTo(-74, 8, -66, -46, -20, -66); c.bezierCurveTo(-4, -73, 14, -84, 27, -90); c.bezierCurveTo(27, -78, 34, -66, 44, -52); c.bezierCurveTo(70, -20, 68, 16, 54, 40); c.bezierCurveTo(36, 62, -36, 62, -54, 40); c.closePath(); };
      const cloth = c.createLinearGradient(-50, -80, 60, 90);
      cloth.addColorStop(0, "#1f5a30");
      cloth.addColorStop(0.5, "#0f3019");
      cloth.addColorStop(1, "#071a0d");
      k.fill(cloth, () => { hood(); c.moveTo(rx, cy); c.ellipse(0, cy, Math.max(0, rx), Math.max(0, ry), 0, k.TAU, 0, true); });
      // folds that run to where it is drawn together
      const tight = k.clamp((0.9 - hole) / 0.9) ** 1.7;
      [[20, -62], [-12, -50], [-40, -30], [-52, 0], [-46, 28], [46, 28], [53, -2], [44, -34]].forEach(([ex, ey], i) => {
        const a = Math.atan2(ey - knot + ry, ex);
        const from = [Math.cos(a) * (rx + 3), cy + Math.sin(a) * (ry + 3)];
        const far = [k.mix(from[0], ex, 0.86), k.mix(from[1], ey, 0.86)];
        const side = ex > 0 ? 1 : -1;
        const mid = [(from[0] + far[0]) / 2, (from[1] + far[1]) / 2 - 6];
        k.fill(`rgba(1,7,3,${0.8 * tight})`, () => { c.moveTo(...from); c.quadraticCurveTo(...mid, ...far); c.quadraticCurveTo(mid[0] + side * 2, mid[1] + 11, from[0], from[1] + 9); });
        k.line(`rgba(162,255,87,${0.34 * tight})`, 2, () => { c.moveTo(...from); c.quadraticCurveTo(...mid, ...far); });
      });
      k.neon(C.lime, 3.8, hood);
      if (open > 0.03) k.neon(C.lime, k.mix(4, 2, hole), () => k.oval(0, cy, rx, ry), { glow: 9 * (1 - hole), core: hole < 0.9 });
      // the bow
      if (tied > 0.02) k.at(0, knot, { scale: tied * k.mix(1, 0.7, hole * 2), rot: (late - no) * 0.6 }, () => {
        for (const side of [-1, 1]) {
          const loop = () => { c.moveTo(0, 0); c.bezierCurveTo(side * 12, -10, side * 22, -25, side * 34, -21); c.bezierCurveTo(side * 41, -16, side * 41, 10, side * 35, 15); c.bezierCurveTo(side * 24, 19, side * 12, 7, 0, 0); };
          k.line("#0b2413", 6, loop);
          k.fill(C.pale, loop, { glow: 10, light: C.lime });
          k.line("#4cae3c", 2.6, () => { c.moveTo(side * 11, -2); c.quadraticCurveTo(side * 20, -7, side * 27, -9); c.moveTo(side * 12, 3); c.quadraticCurveTo(side * 19, 4, side * 26, 6); });
        }
        k.line("#3c9436", 4.5, () => k.box(-7.5, -8.5, 15, 17, 5.5));
        k.fill(C.white, () => k.box(-7.5, -8.5, 15, 17, 5.5));
      });
    });
    // the strings, and the arms that pull them
    /** Thick lines that run into each other, with one neon edge round them all: [[width, points], …]. */
    const limb = (parts) => {
      for (const [more, color, glow] of [[7.6, C.lime, 9], [4.6, C.pale, 0], [2.6, C.lime, 0], [0, "#14401f", 0]])
        for (const [w, points] of parts) glow ? k.neon(color, w + more, () => k.poly(points, false), { glow, core: false }) : k.line(color, w + more, () => k.poly(points, false));
    };
    for (const side of [-1, 1]) {
      const from = [x + side * k.mix(5, 14, hole) * s, y + (knot + k.mix(4, -4, k.clamp(hole * 2))) * s];
      const hx = 240 + side * (34 + pull * 76);
      const hy = 216 + pull * 14 - jerk * 5;
      k.line(C.pale, 4.6, () => { c.moveTo(...from); c.quadraticCurveTo((from[0] + hx) / 2 - side * 5, (from[1] + hy) / 2 + (1 - k.clamp(pull)) * 16, hx, hy); });
      const elbow = [240 + side * (112 + pull * 26), 312];
      const a = Math.atan2(hy - elbow[1], hx - elbow[0]);
      const by = (turn, r) => [hx + Math.cos(a + turn) * r, hy + Math.sin(a + turn) * r];
      const wrist = by(0, -14);
      limb([[30, [elbow, wrist]], [34, [by(0, -1), by(0, 5)]], [14, [by(0, 0), by(side * -0.85, 25)]]]);
      k.line(C.lime, 3, () => k.poly([[wrist[0] - Math.sin(a) * 15, wrist[1] + Math.cos(a) * 15], [wrist[0] + Math.sin(a) * 15, wrist[1] - Math.cos(a) * 15]], false));
    }
    const land = k.back(k.seg(t, 0.285, 0.345), 2.4);
    const gone = k.in(k.seg(t, 0.85, 0.94));
    if (t > 0.285 && gone < 1) k.at(240, 256 + gone * 90, { scale: 1.8 - land * 0.8, alpha: k.seg(t, 0.27, 0.305), rot: gone * 0.3 }, () => k.word("NOPE", 0, 0, 98, { edge: 14, glow: 20 }));
  },
});
