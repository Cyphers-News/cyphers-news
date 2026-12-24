/* A bow, a hand on the heart, and over the other hand a gold star. It is for you: catch. */
scene("thanks", {
  says: "Thanks",
  seconds: 2.6,
  still: 0.6,
  draw(k, t) {
    const { C, c } = k;
    // what goes on slowly moves on every second frame: half the weight, and nobody sees it
    const beat = Math.floor(t * 26 + 0.01) / 26;
    // back a little, deep down, and up again; and at the end his weight goes into the throw
    const wind = k.hump(t, 0.05, 0.09, 0.1, 0.15) + k.hump(t, 0.83, 0.87, 0.88, 0.905) * 0.9;
    const down = t < 0.34 ? k.back(k.seg(t, 0.11, 0.22), 1.5) : 1 - k.back(k.seg(t, 0.34, 0.54), 3.2);
    const lean = down * 0.44 - wind * 0.1 + k.hump(t, 0.88, 0.91, 0.93, 0.98) * 0.12;
    const squash = down * 0.13 - wind * 0.06;
    const s = 1.18;
    const x = 110 + Math.sin(lean) * 140;
    const y = 302 - Math.cos(lean) * 140 + down * 14;

    // the open hand: at his side, out for the bow, up with the star on it, back, and it throws
    const way = [[0, 236, 184, 1.2], [0.05, 236, 184, 1.2], [0.09, 230, 189, 1.1], [0.2, 298, 177, 1.65], [0.36, 298, 177, 1.65], [0.44, 302, 168, 1.45], [0.82, 302, 168, 1.45], [0.87, 282, 192, 1.2], [0.905, 316, 146, 1.9], [0.98, 236, 184, 1.2], [1, 236, 184, 1.2]];
    const leg = Math.max(0, way.findIndex(([at]) => at > t) - 1);
    const [hx, hy, turn] = [1, 2, 3].map((n) => k.mix(way[leg][n], way[leg + 1][n], k.io(k.seg(t, way[leg][0], way[leg + 1][0]))));

    // the star: out of the hand, a turn in the air, a while to shine, and off to you
    const born = k.seg(t, 0.39, 0.5);
    const off = k.seg(t, 0.875, 0.965);
    const up = k.back(born, 2.4);
    const star = {
      x: off > 0 ? k.mix(318, 246, off) : hx + k.mix(4, 28, k.out(born)),
      y: off > 0 ? 96 - 190 * off + 610 * off ** 2 : hy - 22 - 66 * up + k.wave(beat, 3) * 3,
      r: 62 * up * (1 + off ** 2 * 2.6),
      rot: (1 - k.out(born)) * -5 + k.wave(beat, 3, 0.2) * 0.08 + off * 2.2,
    };

    k.backdrop(0.4, { x: 300, y: 120, rain: 0.35 });
    // the rays stand still: turning, they would weigh as much as all the rest. And they go in big steps:
    // the packing leaves the remains of a slow fade behind as dirty squares
    if (t > 0.45 && t < 0.79) k.rays(0.2, 330, 84, t < 0.73 ? { alpha: 0.28 } : { alpha: 0.2, reach: 240 });

    // the sleeve of that hand, from behind his shoulder
    const shoulder = [x + s * (52 * Math.cos(lean) - 86 * Math.sin(lean)), y + s * (52 * Math.sin(lean) + 86 * Math.cos(lean))];
    const wrist = [hx - Math.sin(turn) * 18, hy + Math.cos(turn) * 18];
    const sleeve = () => { c.moveTo(...shoulder); c.quadraticCurveTo(k.mix(shoulder[0], wrist[0], 0.55), Math.max(shoulder[1], wrist[1]) + 4, ...wrist); };
    k.neon(C.lime, 36, sleeve, { core: false, glow: 8 });
    k.line("#0f3019", 28, sleeve);
    // the coat goes on down, or the bow would show where it ends
    k.at(x, y, { scale: s, rot: lean, sx: 1 + squash * 0.5, sy: 1 - squash }, () => {
      const cloth = c.createLinearGradient(-50, -80, 60, 90);
      cloth.addColorStop(0.5, "#0f3019");
      cloth.addColorStop(1, "#071a0d");
      k.fill(cloth, () => k.box(-74, 110, 148, 130));
      k.neon(C.lime, 3.4, () => { k.poly([[-74, 116], [-74, 240]], false); k.poly([[74, 116], [74, 240]], false); });
    });
    const follows = (t > 0.4 && t < 0.55) || (t > 0.82 && t < 0.97);
    k.decoder(x, y, s, {
      eyes: (t > 0.12 && t < 0.39) || (t > 0.55 && t < 0.82) ? "happy" : "open",
      look: follows ? [k.mix(0.8, 0.5, off), k.mix(-0.5, 0.7, off)] : [0.15 + down * 0.2, k.clamp(down) * 0.8],
      mouth: t > 0.4 && t < 0.97 ? "grin" : "smile",
      tilt: lean,
      squash,
    });
    k.at(x, y, { scale: s, rot: lean, sx: 1 + squash * 0.5, sy: 1 - squash }, () => {
      k.neon(C.lime, 3, () => { c.moveTo(-66, 84); c.quadraticCurveTo(-48, 108, -18, 97); }, { glow: 8 });
      k.hand(2, 88, { rot: 1.5, size: 1.15 });
    });
    k.hand(hx, hy, { rot: turn, size: 1.35 });

    // the corners go dark before the words do. They feel it too
    k.finish();
    k.finish = () => {};
    const pop = t < 0.47 ? k.io(k.seg(t, 0.42, 0.47)) : 1 - k.back(k.seg(t, 0.47, 0.56), 3);
    k.at(354, 247, { scale: 1 + pop * 0.13 }, () => k.word("THANKS", 0, 0, 78, { edge: 13, glow: 20 }));

    // something begins to shine in the hand
    const shine = k.back(k.seg(t, 0.24, 0.31)) * (1 - k.seg(t, 0.385, 0.42));
    k.at(hx + 4, hy - 26, { rot: t * 6 }, () => k.glint(0, 0, shine * (44 + k.wave(t, 14) * 7), 1, C.gold));
    if (born > 0 && off < 1)
      k.at(star.x, star.y, { rot: star.rot }, () => {
        k.fill("#ffe640", () => k.star(0, 0, star.r), { glow: 26, light: C.lime });
        // one side of every point has more of the light
        k.fill("#fffbc4", () => {
          for (let i = 0; i < 5; i++) {
            const a = (i / 5) * k.TAU;
            const b = a - k.TAU / 10;
            k.poly([[0, 0], [Math.sin(b) * star.r * 0.46, -Math.cos(b) * star.r * 0.46], [Math.sin(a) * star.r, -Math.cos(a) * star.r]]);
          }
        });
        k.line(C.gold, 4, () => k.star(0, 0, star.r));
      });
    [[266, 36, 0.52], [408, 58, 0.6], [394, 146, 0.68]].forEach(([gx, gy, at]) => k.glint(gx, gy, 28 * Math.sin(Math.PI * k.seg(beat, at, at + 0.15))));
  },
});
