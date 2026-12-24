/* It comes nearer to read it. Then it has read it: thrown back, arms up, and the picture goes in on the face, twice, with a word each time; at the second the hands are on its cheeks. */
scene("no-way", {
  says: "No way",
  seconds: 2.6,
  still: 0.6,
  draw(k, t) {
    const { C, c } = k;
    const home = k.io(k.seg(t, 0.88, 0.985));
    const lean = k.io(k.seg(t, 0, 0.12)) * (1 - k.out(k.seg(t, 0.19, 0.23)));
    const jolt = k.spring(k.seg(t, 0.19, 0.31)) * (1 - home);
    const step = (at) => k.back(k.seg(t, at, at + 0.07), 3);
    const first = step(0.32);
    const second = step(0.46);
    const zoom = 1 + (first * 0.42 + second * 0.78) * (1 - home);
    const [ax, ay] = k.shake(k.seg(t, 0.32, 0.385), 12);
    const [bx, by] = k.shake(k.seg(t, 0.46, 0.54), 16);
    const x = 240;
    const y = 164 + lean * 22 + jolt * 6 - Math.sin(Math.PI * k.seg(t, 0.19, 0.29)) * 16;
    c.save();
    c.translate(240 + ax + bx, k.mix(y, 107, k.clamp(zoom - 1)) + ay + by);
    c.scale(zoom, zoom);
    c.translate(-x, -y);
    const awake = t >= 0.19 && t < 0.935;
    k.backdrop(t, { y, light: awake ? "#1f6a2b" : "#123f1f", rain: awake ? 0 : 0.45 });
    // the rays stand still: they only come nearer, with the rest
    if (awake) k.rays(0.2, x, y, { alpha: 0.26 * (1 - home) });
    const s = 1.16 + lean * 0.46 - jolt * 0.06;
    const o = { tilt: lean * -0.1 + jolt * 0.05, squash: lean * 0.05 - (jolt - (awake ? 1 : 0)) * 0.12 };
    // more of the body than the kit draws, for when it is thrown up
    k.at(x, y, { scale: s, rot: o.tilt }, () => {
      k.fill("#0a2512", () => k.box(-74, 100, 148, 90));
      k.neon(C.lime, 3.4, () => { k.poly([[-74, 112], [-74, 190]], false); k.poly([[74, 112], [74, 190]], false); });
    });
    if (!awake) k.decoder(x, y, s, { eyes: "half", blink: k.hump(t, 0.135, 0.15, 0.165, 0.185) + 1 - k.seg(t, 0.935, 0.955) - (t < 0.5 ? 1 : 0), look: [k.wave(t, 5) * 0.6 * lean, lean * 0.3], mouth: "flat", ...o });
    else {
      k.decoder(x, y, s, { eyes: "flat", eye: "rgba(0,0,0,0)", ...o });
      k.at(x, y, { scale: s, rot: o.tilt, sx: 1 + o.squash * 0.5, sy: 1 - o.squash }, () => {
        // one eye a little larger than the other, and both of them larger with each step
        const big = 0.9 + jolt * 0.1 + first * 0.1 + second * 0.1;
        const twitch = k.hump(t, 0.66, 0.68, 0.68, 0.7) + k.hump(t, 0.74, 0.76, 0.76, 0.78);
        const shut = k.seg(t, 0.91, 0.932);
        for (const side of [-1, 1]) {
          const high = (21 + side * 1.5) * big * (1 - (side < 0 ? twitch * 0.4 : 0)) * (1 - shut * 0.92);
          const eye = () => k.oval(side * 21, -7, (17.5 + side) * big, high);
          k.fill(C.lime, eye, { glow: 16 });
          k.line("#0a2410", 2.6, eye);
          if (shut < 0.5) k.fill("#041008", () => k.oval(side * 20 + k.wave(t, 13) * 1.2, -7 + k.wave(t, 11, 0.2) * 1.2, 5.5 - second * 1.2));
        }
        k.fill(C.lime, () => k.oval(0, 29, 6 + second * 2, 7 + first * 2 + second * 3), { glow: 10 });
      });
    }
    // the arms: on its knees, thrown up, on its cheeks
    const slap = second * (1 - home);
    k.at(x, y, { scale: s, rot: o.tilt }, () => {
      for (const side of [-1, 1]) {
        const to = (a, b, d) => k.mix(k.mix(a, b, jolt), d, slap);
        const hx = side * to(58, 92, 63);
        const hy = to(92, 2, 26) + lean * 26;
        const elbow = [side * to(92, 104, 100), to(170, 86, 118)];
        const a = -Math.PI / 2 + side * to(-0.5, 0.12, -0.24);
        const at = (turn, r) => [hx + Math.cos(a + turn) * r, hy + Math.sin(a + turn) * r];
        const parts = [[25, [[side * 74, 150], elbow, at(Math.PI, 16)]], [28, [at(Math.PI, 8), at(0, 12)]], [11, [at(0, -4), at(side * -1.2, 21)]]];
        for (const [more, color, glow] of [[6.6, C.lime, 9], [4, C.pale, 0], [2.2, C.lime, 0], [0, "#1b5429", 0]])
          for (const [w, points] of parts) glow ? k.neon(color, w + more, () => k.poly(points, false), { glow, core: false }) : k.line(color, w + more, () => k.poly(points, false));
        k.line(C.lime, 2.4, () => k.poly([at(2.4, 19), at(-2.4, 19)], false));
      }
    });
    c.restore();
    for (const [word, wx, at] of [["NO", 158, 0.32], ["WAY", 296, 0.46]]) {
      if (t < at) continue;
      const land = k.back(k.seg(t, at, at + 0.07), 2.4);
      k.at(wx, 255 + home * 130, { scale: 1.9 - land * 0.9, rot: (1 - land) * -0.2 + home * 0.4, alpha: k.seg(t, at - 0.02, at + 0.02) }, () => k.word(word, 0, 0, 98, { edge: 14, glow: 20 }));
    }
  },
});
