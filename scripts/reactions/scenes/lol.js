/* The hood is the O of LOL: it slaps one L, rolls over laughing, lands so that both hop, and slaps the other. */
scene("lol", {
  says: "Lol",
  seconds: 2.3,
  still: 0.78,
  draw(k, t) {
    const { C, c } = k;
    const floor = 278;
    const since = (at) => (t - at + 1) % 1;
    /** A ball that is knocked at p = 0: how high it is, and how flat. */
    const ball = (p, high) => {
      const up = (a, b, h) => 4 * h * k.seg(p, a, b) * (1 - k.seg(p, a, b));
      const flat = (a, b, by) => Math.sin(Math.PI * k.seg(p, a, b)) * by;
      return [up(0.06, 0.5, high) + up(0.6, 0.84, high * 0.24), flat(0, 0.12, 0.3) - flat(0.1, 0.3, 0.1) + flat(0.48, 0.62, 0.2) + flat(0.82, 0.92, 0.07)];
    };
    const ha = Math.abs(k.wave(t, 6));
    const over = k.seg(t, 0.385, 0.58);
    const roll = over * over * (3 - 2 * over);
    const [leap, flat] = ball(since(0.36) / 0.4, 50);
    // from the one it is about to slap to the other
    const lean = k.mix(-1, 1, k.io(k.seg(t, 0.36, 0.62))) - 2 * k.io(k.seg(t, 0.8, 0.98));
    // the rain holds still here: enough is moving
    k.backdrop(0.4, { y: 170, rain: 0.35, light: "#14481f" });
    k.line("rgba(162,255,87,.3)", 3, () => k.poly([[20, floor + 5], [460, floor + 5]], false));
    const s = 1.36;
    const x = 240 + lean * 20;
    const y = floor - 57 * s - leap - ha * 8;
    const o = { tilt: lean * 0.22 + roll * k.TAU, squash: 0.06 - ha * 0.09 + flat };
    const face = (fn) => k.at(x, y, { scale: s, rot: o.tilt, sx: 1 + o.squash * 0.5, sy: 1 - o.squash }, fn);
    k.decoder(x, y, s, { eyes: "flat", eye: "rgba(0,0,0,0)", body: false, ...o });
    face(() => {
      for (const side of [-1, 1]) k.neon(C.lime, 5.8, () => k.poly([[side * 29, -23], [side * 11, -12], [side * 29, -2]], false));
      const deep = 27 + ha * 11;
      k.fill(C.lime, () => { c.moveTo(-23, 7); c.lineTo(23, 7); c.bezierCurveTo(25, 7 + deep, -25, 7 + deep, -23, 7); }, { glow: 14 });
      k.fill("#4cae3c", () => k.oval(0, 2 + deep * 0.75, 11, 5 + ha * 2));
    });
    // and it cries
    for (let i = 0; i < 6; i++) {
      const p = (t * 5 + (i >> 1) / 3 + (i % 2) * 0.16) % 1;
      const side = i % 2 ? 1 : -1;
      const out = side * (52 + p * 70);
      const cos = Math.cos(o.tilt);
      const sin = Math.sin(o.tilt);
      k.at(x + out * cos + 26 * sin, y + out * sin - 26 * cos - 70 * p + 140 * p * p, { alpha: (1 - p) * 1.6, rot: side * (1.1 - p * 1.6), scale: 1.5 }, () => k.fill(C.ice, () => { c.moveTo(0, -10); c.bezierCurveTo(3, -3, 7, 0, 6, 4); c.bezierCurveTo(4, 9, -4, 9, -6, 4); c.bezierCurveTo(-7, 0, -3, -3, 0, -10); }, { glow: 8 }));
    }
    // the letters stand in front of it, so that they are always whole
    const hop = Math.sin(Math.PI * k.seg(t, 0.56, 0.65)) * 13;
    for (const [side, at] of [[-1, 0.07], [1, 0.69]]) {
      const p = since(at) / 0.4;
      const [up, squash] = ball(p, 44);
      const lx = 240 + side * 168;
      k.at(lx, floor - up - hop, { rot: side * (Math.sin(k.TAU * k.seg(p, 0.05, 0.5)) * 0.09 + hop * 0.004), sx: 1 + squash * 0.7, sy: 1 - squash }, () => k.word("L", 0, -104, 296, { fill: C.lime, glow: 18, edge: 12 }));
      const pow = 60 * Math.sin(Math.PI * k.seg(p, -0.06, 0.24));
      if (pow > 0) k.fill(C.gold, () => k.star(lx - side * 32, floor - 46, pow, 0.2, 9, 0.56), { glow: 12, light: C.lime });
    }
    // a hand goes up, comes down on the letter, and goes back to its cheek
    face(() => {
      for (const [side, at] of [[-1, 0.07], [1, 0.69]]) {
        const p = since(at - 0.12);
        const lift = k.io(k.seg(p, 0, 0.08)) * (1 - k.seg(p, 0.1, 0.13));
        const slap = k.seg(p, 0.1, 0.13) * (1 - k.io(k.seg(p, 0.19, 0.3)));
        const down = k.clamp(side * lean) * (1 - over * (1 - over) * 4);
        const [hx, hy] = [side * (60 + lift * 7 + slap * 17), 18 - down * 14 - lift * 52 + slap * 26];
        const a = -Math.PI / 2 + side * (0.25 + lift * 0.4 + slap * 1.5);
        const by = (turn, r) => [hx + Math.cos(a + turn) * r, hy + Math.sin(a + turn) * r];
        const parts = [[25, [by(0, -9), by(0, 9)]], [11, [by(0, -6), by(side * -1.25, 19)]]];
        for (const [more, color, glow] of [[6, C.lime, 9], [3.6, C.pale, 0], [2, C.lime, 0], [0, "#1b5429", 0]])
          for (const [w, points] of parts) glow ? k.neon(color, w + more, () => k.poly(points, false), { glow, core: false }) : k.line(color, w + more, () => k.poly(points, false));
      }
    });
  },
});
