/* The eye blinks, looks left, looks right. Then it finds you. */
scene("i-see-you", {
  says: "I see you",
  seconds: 2.6,
  still: 0.7,
  draw(k, t) {
    const { C, c, TAU } = k;
    const dart = (from) => k.back(k.seg(t, from, from + 0.05), 1.6);
    const look = -dart(0.13) + 2 * dart(0.3) - dart(0.47);
    const found = k.back(k.seg(t, 0.55, 0.61), 2.6) * (1 - k.io(k.seg(t, 0.88, 0.97)));
    const wide = k.hump(t, 0.48, 0.51, 0.54, 0.57);
    const more = k.hump(t, 0.74, 0.79, 0.88, 0.94);
    const shut = k.hump(t, 0.03, 0.05, 0.06, 0.1) + k.hump(t, 0.455, 0.475, 0.48, 0.51);
    const [dx, dy] = k.shake(k.seg(t, 0.57, 0.7), 10);

    // the small things all round it change on every second frame, which nobody sees and which weighs less
    const beat = Math.floor(t * 26 + 0.01) / 26;
    c.translate(dx, dy);
    k.backdrop(beat, { y: 140, rain: 0.3, light: "#144a22" });
    // light goes in big steps: the packing leaves the remains of a slow fade behind as dirty squares
    if (t > 0.57 && t < 0.72) k.rays(0.2, 240, 140, t < 0.66 ? { alpha: 0.3 } : { alpha: 0.22, reach: 240 });
    k.ring(k.seg(t, 0.57, 0.78), 240, 140, { reach: 300, width: 11 });

    k.at(240 + look * 8, 134 - wide * 6, { rot: look * 0.05, scale: 1 + found * 0.14 + wide * 0.03, sy: 1 + wide * 0.04 }, () => {
      // light all round it, but not where the words are
      k.neon(C.pale, 5, () => {
        for (let i = 0; i < 15; i++) {
          // right over the tip there is no room for one
          if (i === 7) continue;
          const a = (-198 + (i * 216) / 14) * (TAU / 360);
          const from = 72 / (0.763 * Math.abs(Math.cos(a)) - 0.646 * Math.sin(a)) + 20;
          const to = from + 20 + 10 * k.wave(beat, 3, i / 5) + k.clamp(found, 0, 1.3) * 16;
          c.moveTo(Math.cos(a) * from, Math.sin(a) * from);
          c.lineTo(Math.cos(a) * to, Math.sin(a) * to);
        }
      }, { glow: 10 });
      const stone = c.createLinearGradient(0, -110, 0, 90);
      stone.addColorStop(0, "#1f5a30");
      stone.addColorStop(1, "#07180d");
      const side = () => {
        c.moveTo(0, 84);
        c.arcTo(166, 84, 0, -112, 22);
        c.arcTo(0, -112, -166, 84, 22);
        c.arcTo(-166, 84, 0, 84, 22);
        c.closePath();
      };
      k.fill(stone, side);
      k.neon(C.lime, 5.5, side);

      // the eye: an upper lid, a lower one, and what is between them
      const up = Math.max(0.03, (1 + wide * 0.2 - found * 0.56 - more * 0.16) * (1 - shut)) * 58;
      const low = Math.max(0.03, (1 + wide * 0.15 - found * 0.42 - more * 0.16) * (1 - shut)) * 52;
      c.translate(0, 18);
      c.scale(1 + found * 0.13, 1 + found * 0.13);
      const upper = () => { c.moveTo(-84, 0); c.bezierCurveTo(-46, -up * 1.3, 46, -up * 1.3, 84, 0); };
      const lids = () => { upper(); c.bezierCurveTo(46, low * 1.25, -46, low * 1.25, -84, 0); };
      k.fill(C.pale, lids, { glow: 16, light: C.lime });
      c.save();
      c.beginPath();
      lids();
      c.clip();
      const size = 1 + wide * 0.1;
      k.at(look * 36, 0, { scale: size, sx: 1 - Math.abs(look) * 0.12 }, () => {
        const iris = c.createRadialGradient(0, 0, 10, 0, 0, 37);
        iris.addColorStop(0, "#a2ff57");
        iris.addColorStop(0.7, "#2fbf4d");
        iris.addColorStop(1, "#0b3a1a");
        k.fill(iris, () => k.oval(0, 0, 37));
        k.line("rgba(4,16,8,.45)", 2, () => { for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; c.moveTo(Math.cos(a) * 20, Math.sin(a) * 20); c.lineTo(Math.cos(a) * 31, Math.sin(a) * 31); } });
        k.fill("#020502", () => k.oval(0, 0, 17 - wide * 6 - found * 3));
        k.fill(C.white, () => { k.oval(-11, -12, 6.5); k.oval(10, 11, 3); });
      });
      // the shade the lid throws
      k.line("rgba(4,20,9,.4)", 14, upper);
      c.restore();
      k.neon(C.lime, 5, lids, { glow: 8 });
      // and a brow, that says the rest
      k.neon(C.lime, 6, () => { c.moveTo(-32 - found * 14, -up * 0.98 - 12); c.quadraticCurveTo(0, -up * 0.98 - 28 + found * 17, 32 + found * 14, -up * 0.98 - 12); }, { glow: 8 });
    });

    // the corners go dark before the words do
    k.at(-dx, -dy, {}, () => k.finish());
    k.finish = () => {};

    // a word for each look
    const gone = k.seg(t, 0.89, 0.97);
    const words = [["I", 0.15], ["SEE", 0.32], ["YOU", 0.57]];
    const gap = 20;
    let x = 240 - (words.reduce((sum, [word]) => sum + k.wide(word, 76), 0) + gap * 2) / 2;
    words.forEach(([word, at], i) => {
      const w = k.wide(word, 76);
      const pop = k.back(k.seg(t, at, at + 0.07), i === 2 ? 3 : 2.6);
      if (t > at && gone < 1) k.at(x + w / 2, 262 + gone ** 2 * 80, { scale: pop }, () => k.word(word, 0, 0, 76, { edge: 13, glow: 20, fill: i === 2 ? C.gold : C.white }));
      x += w + gap;
    });
  },
});
