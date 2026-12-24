/* Fast asleep in a thin moon that rocks him. He snores Zs and works them out in his dreams (26), and waves good night without waking up. */
scene("gn", {
  says: "GN",
  seconds: 3,
  still: 0.44,
  draw(k, t) {
    const { C, c } = k;
    // what is slow is drawn every other time only: nobody sees it, and it halves the weight
    const slow = Math.floor(t * 30) / 30;
    const breath = (1 - Math.cos(k.TAU * slow)) / 2;
    k.backdrop(0, { light: "#0f3a26", x: 320, y: 150, rain: 0 });
    [[462, 34, 13], [204, 272, 10], [26, 92, 12], [18, 270, 11], [452, 270, 11]].forEach(([x, y, r], i) => k.glint(x, y, r * (1 + 0.45 * k.wave(slow, 1, i * 0.23)), 0.9, i % 2 ? C.ice : C.pale));
    k.at(312, 152, { rot: k.wave(slow, 1, 0.1) * 0.07 }, () => {
      const lean = 0.3 - breath * 0.07;
      const him = (fn) => k.at(46, 8, { rot: lean, scale: 0.88, sx: breath * 0.035 - 1, sy: 1 + breath * 0.07 }, fn);
      c.save();
      c.beginPath();
      k.oval(0, 0, 126);
      c.clip();
      // the rest of his coat, down behind the moon
      him(() => {
        k.fill("#071a0d", () => k.box(-73, 110, 146, 60));
        k.neon(C.lime, 3.4, () => k.poly([[74, 117], [75, 170]], false));
      });
      k.at(46, 8, { sx: -1 }, () => k.decoder(0, 0, 0.88, { eyes: "sad", mouth: "o", open: 0.45 + breath * 0.8, tilt: -lean, squash: breath * -0.07, look: [0.1, 0.25] }));
      // a hood is half a nightcap already
      him(() => k.fill(C.white, () => k.oval(27, -90, 11), { glow: 8, light: C.lime }));
      c.restore();
      // the moon: one circle with another taken out of it
      const [R, r, far, way] = [130, 122, 31, Math.PI + 0.5];
      const a = Math.acos((far * far + R * R - r * r) / (2 * far * R));
      const [ox, oy] = [far * Math.cos(way), far * Math.sin(way)];
      const from = (b) => Math.atan2(R * Math.sin(b) - oy, R * Math.cos(b) - ox);
      k.fill("#e9ffd2", () => {
        c.arc(0, 0, R, way + a, way - a + k.TAU);
        c.arc(ox, oy, r, from(way - a), from(way + a), true);
        c.closePath();
      }, { glow: 22, light: C.lime });
      // an arm over the edge; it comes up, waves, and drops
      const lift = k.back(k.seg(slow, 0.3, 0.4), 1.4) * (1 - k.bounce(k.seg(slow, 0.62, 0.74)));
      const sway = lift > 0.8 ? k.wave(k.seg(slow, 0.38, 0.62), 2) : 0;
      const [hx, hy] = [k.mix(116, 126, lift) + sway * 11, k.mix(78, 2, lift)];
      const sleeve = () => { c.moveTo(36, 73); c.quadraticCurveTo(k.mix(84, 104, lift), k.mix(52, 84, lift), hx - 4 * lift, hy + 12 * lift); };
      // it grows out of the coat: at the shoulder there is no edge yet
      const fade = (...stops) => {
        const g = c.createLinearGradient(26, 77, 74, 61);
        for (const [at, color] of stops) g.addColorStop(at, color);
        return g;
      };
      c.save();
      c.shadowColor = C.lime;
      k.neon(fade([0.3, "rgba(162,255,87,0)"], [0.85, C.lime]), 31, sleeve, { core: false, glow: 6 });
      c.restore();
      k.line(fade([0, "rgba(9,30,15,0)"], [0.3, "#091e0f"], [1, "#0f3019"]), 25, sleeve);
      k.hand(hx, hy, { rot: k.mix(2.1, 0.12, lift) + sway * 0.5, size: 1.2, flip: true });
    });
    // even the letters sleep: one leans on the other, and both breathe
    for (const [letter, x, rot, from] of [["G", 72, -0.02, 0], ["N", 145, -0.085, 0.12]]) {
      const b = (1 - Math.cos(k.TAU * (slow - from))) / 2;
      k.at(x, 266, { rot: rot - b * 0.015, sy: 0.95 + b * 0.09, sx: 1.02 - b * 0.03 }, () => k.word(letter, 0, -58, 168, { fill: C.ice, light: C.ice, glow: 16 }));
    }
    // Z is 26, asleep or not
    for (let i = 0; i < 3; i++) {
      const p = (t + i / 3) % 1;
      const turn = k.seg(p, 0.5, 0.6);
      const z = turn < 0.5;
      k.at(300 - p * 214 + Math.sin(p * 9) * 6, 116 - p * 72 - Math.sin(p * Math.PI) * 14, { sx: Math.max(0.05, Math.abs(Math.cos(Math.PI * turn))), rot: Math.sin(p * 9) * 0.12, scale: k.back(k.clamp(p * 9)) * (1 - k.in(k.seg(p, 0.8, 0.9))) }, () => k.word(z ? "Z" : "26", 0, 0, 40 + p * 54, { fill: z ? C.white : C.lime, glow: 10, light: z ? C.ice : C.lime }));
    }
  },
});
