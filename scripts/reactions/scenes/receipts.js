/* He only has the one small receipt. Then he gives it a tug, and there is so much more of it that it takes him along. All of it is 33. */
scene("receipts", {
  says: "Receipts",
  seconds: 2.8,
  still: 0.74,
  draw(k, t) {
    const { C, c } = k;
    const sums = ["9+24", "27+6", "99÷3", "30+3", "41-8", "25+8", "40-7", "11×3", "66÷2", "36-3"];
    const l = -104;
    const r = 104;
    const row = 46;
    // how much paper is out: one slip, a tug down, all of it, and back in like a tape measure
    const pulled = (t) => k.hump(t, 0.03, 0.08, 0.09, 0.12);
    const tug = pulled(t);
    const slips = (t) => t < 0.85 ? 152 - 28 * pulled(t) + 150 * k.in(k.seg(t, 0.1, 0.16)) + 682 * (1 - (1 - k.seg(t, 0.145, 0.3)) ** 2.2) : 152 + 832 * (1 - k.in(k.seg(t, 0.85, 0.935))) + 26 * Math.sin(Math.PI * k.seg(t, 0.935, 0.982));
    const out = slips(t);
    // how far it goes in one frame: too fast to read is too fast to draw sharp
    const speed = Math.abs(slips(t) - slips(Math.max(0, t - 1 / 56)));
    const fast = k.hump(t, 0.11, 0.15, 0.26, 0.3);
    const there = k.seg(t, 0.15, 0.25);
    const sway = t < 0.85 ? Math.sin(there * k.TAU * 2) * (1 - there) ** 2 : 0;
    const top = 300 - Math.min(out, 284) - 16 * sway;
    const curl = 25 * k.out(k.clamp((out - 284) / 560));
    const roll = curl > 5 ? curl : 0;
    // the rain holds still here: enough is moving
    k.backdrop(0.4, { y: 150, rain: 0.35 });

    // it takes him up, he hangs on, it stops, he looks at us, and down he comes
    const land = 0.375;
    const yank = k.back(k.seg(t, 0.143, 0.2), 2.2) * (1 - k.seg(t, 0.33, land) ** 2);
    const thud = t < land ? 0 : (1 - k.seg(t, land, land + 0.06)) ** 2 * Math.cos(k.seg(t, land, land + 0.06) * 6);
    const pull = k.hump(t, 0.86, 0.91, 0.93, 0.965);

    k.at(340, 300, { skew: -0.09 * sway, sx: 1 - 0.06 * fast }, () => {
      c.translate(0, -300);
      const paper = c.createLinearGradient(l, 0, r, 0);
      paper.addColorStop(0, "#a9cf95");
      paper.addColorStop(0.1, C.white);
      paper.addColorStop(0.8, C.pale);
      paper.addColorStop(1, "#8fb87d");
      const strip = () => {
        c.moveTo(l, 340);
        for (let i = 0; i <= 14; i++) c.lineTo(k.mix(l, r, i / 14), top + (roll ? 8 : i % 2 ? 9 : 0));
        c.lineTo(r, 340);
      };
      k.fill(paper, strip, { glow: 12, light: C.lime });
      c.save();
      c.beginPath();
      strip();
      c.clip();
      const from = Math.max(0, Math.ceil((out - 272) / row));
      for (let i = from - 1; i < from + 4; i++) {
        const y = 336 - out + i * row;
        if (i < 0 || y > 214) continue;
        // one after another they turn out to be the same
        const a = 0.46 + (i - from) * 0.055;
        const tick = i >= from && t > a && t < 0.85 ? 1 : 0;
        if (speed > 30) {
          for (const off of [-0.36, -0.12, 0.12, 0.36]) k.mono(sums[i % sums.length] + "=33", -73, y + off * Math.min(speed, 52), 36, { fill: "#0b2612", glow: 0, weight: 700, align: "left", alpha: 0.2 });
          continue;
        }
        k.mono(sums[i % sums.length] + "=", -73, y, 36, { fill: "#0b2612", glow: 0, weight: 700, align: "left" });
        k.at(64, y, { scale: 1 + 0.3 * tick * Math.sin(Math.PI * k.seg(t, a - 0.02, a + 0.05)) }, () => {
          if (tick) k.fill("#0b2612", () => k.box(-30, -21, 60, 42, 9));
          k.mono("33", 0, 0, 39, { fill: tick ? C.lime : "#0b2612", glow: tick * 6, weight: 700 });
        });
      }
      c.restore();
      if (!roll) return;
      // the end of it, rolling itself up
      k.fill("rgba(7,21,11,.45)", () => k.box(l, top + roll * 1.4, r - l, roll + 6));
      const round = c.createLinearGradient(0, top, 0, top + roll * 2);
      [[0, "#7ea770"], [0.28, C.white], [0.62, C.pale], [1, "#5f8a56"]].forEach(([at, color]) => round.addColorStop(at, color));
      k.fill(round, () => { c.moveTo(r + 5, top); c.lineTo(l - 5, top); c.ellipse(l - 5, top + roll, roll * 0.36, roll, 0, -Math.PI / 2, Math.PI / 2, true); c.lineTo(r + 5, top + roll * 2); }, { glow: 8, light: C.lime });
      k.at(r + 5, top + roll, { sx: 0.4 }, () => {
        k.fill("#c4e8ab", () => k.oval(0, 0, roll));
        k.line("#16401f", 3.4, () => { for (let a = 0; a < 15; a += 0.3) c.lineTo(Math.cos(a + out / 40) * roll * (0.9 - a * 0.055), Math.sin(a + out / 40) * roll * (0.9 - a * 0.055)); });
      });
    });

    // and he is very sure of it
    const sure = t >= 0.43 && t < 0.86;
    const oh = t > 0.28 && t < land;
    const nod = [0.46, 0.515, 0.57].reduce((n, a) => n + (t > a && t < a + 0.03 ? 1 : 0), 0);
    const us = k.io(k.seg(t, 0.64, 0.68)) * (1 - k.seg(t, 0.84, 0.86));
    const s = 1.2;
    const [x, y] = [112 + yank * 6, 162 + tug * 16 + pull * 14 - yank * 50 + nod * 6 + thud * 26];
    const tilt = 0.04 + tug * 0.1 - 0.16 * yank + 0.07 * us;
    const squash = tug * 0.1 + pull * 0.08 + nod * 0.03 - yank * 0.08 + thud * 0.24;
    const hem = () => c.ellipse(0, 117, 74, 12, 0, 0, Math.PI);
    k.at(x, y, { scale: s, rot: tilt, sx: 1 + squash * 0.5, sy: 1 - squash }, () => { k.fill("#071a0d", hem); k.neon(C.lime, 3.4, hem); });
    k.decoder(x, y, s, {
      eyes: sure ? "half" : fast > 0.1 || oh ? "wide" : "open", blink: k.hump(t, land - 0.005, land, 0.41, 0.44) + k.hump(t, 0.84, 0.86, 0.92, 0.95),
      look: sure ? [0.9 - us, 0.1 - 0.1 * us] : oh ? [0, 0.2] : fast > 0.1 ? [0.8, -1] : [0.7, 0.2], mouth: sure ? (us > 0.5 ? "grin" : "smile") : fast > 0.1 && !oh ? "o" : "flat",
      tilt, squash,
    });
    // the arm, and the fist that does not let go
    const [hx, hy] = [238 + sway * 6, 192 + tug * 18 + pull * 16 - yank * 104];
    const sleeve = () => { c.moveTo(x + 38, y + 122); c.quadraticCurveTo(k.mix(214, 200, yank), k.mix(250, 214, yank), hx - 5, hy + 12); };
    k.neon(C.lime, 38, sleeve, { glow: 8, core: false });
    k.line("#0f3019", 30, sleeve);
    k.at(hx, hy, { scale: 1.3, rot: 0.1 - yank * 0.3 }, () => {
      const fist = () => k.box(-20, -19, 40, 37, 13);
      k.fill("#1b5429", fist);
      k.neon(C.lime, 3, fist, { glow: 9 });
      k.line(C.lime, 2.6, () => { for (const fy of [-7, 2, 10]) { c.moveTo(4, fy); c.lineTo(16, fy); } });
    });
    k.word("RECEIPTS", 240, 255 - 15 * Math.sin(Math.PI * k.seg(t, land, land + 0.055)), 108, { edge: 14, glow: 16 });
  },
});
