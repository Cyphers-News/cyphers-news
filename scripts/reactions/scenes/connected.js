/* Five cards on a board and a string that shoots from pin to pin; he leans along with it, quicker and quicker, and at the fifth he has it. He has all of it. */
scene("connected", {
  says: "It's all connected",
  seconds: 2.8,
  still: 0.64,
  draw(k, t) {
    const { C, c } = k;
    // the pins in the order the string takes them, and the card that hangs on each
    const pins = [[240, 48], [346, 196], [84, 96], [396, 96], [134, 196]];
    const cards = [["33", 240, 24, 0.04], ["74", 388, 208, -0.07], ["93", 47, 84, -0.09], ["22", 433, 84, 0.08], ["55", 92, 208, 0.06]];
    const starts = 0.09;
    const each = 0.07;
    const got = starts + each * 5;
    const ends = 0.87;
    const [dx, dy] = k.shake(k.seg(t, got, got + 0.055), 12);
    c.translate(dx, dy);
    k.backdrop(0.4, { y: 140, rain: 0.3 });
    k.line("#2c4a36", 9, () => k.box(8, 6, 464, 330, 6));
    const p = k.seg(t, got, got + 0.11);
    // for a moment the star is in front of everything, and shines
    const flare = t >= got - 0.012 && t < got + 0.05;
    if (flare) k.rays(0, 240, 140, { alpha: 0.32 });

    cards.forEach(([n, x, y, rot], i) => {
      const j = k.seg(t, starts + each * (i || 5), starts + each * (i || 5) + 0.08);
      const jump = j > 0 && j < 1 ? 1 - k.spring(j) : 0;
      k.at(x, y, { rot: rot + jump * 0.3, scale: 1 + jump * 0.22 }, () => {
        k.fill("rgba(0,0,0,.5)", () => k.box(-32, -25, 74, 58, 4));
        k.fill(C.pale, () => k.box(-37, -29, 74, 58, 4));
        k.mono(n, 0, 0, 44, { fill: "#0b2612", glow: 0, weight: 700 });
      });
    });

    const lines = (fn) => pins.forEach((a, i) => {
      const b = pins[(i + 1) % 5];
      const at = (q) => [k.mix(a[0], b[0], q), k.mix(a[1], b[1], q)];
      const head = k.seg(t, starts + each * i, starts + each * (i + 1) - 0.01);
      const tail = k.in(k.seg(t, ends + i * 0.01, ends + 0.06 + i * 0.01));
      if (head > 0 && tail < 1) fn(at(tail), at(head), head);
    });
    const strings = (more) => {
      k.neon(C.lime, 6 + more, () => lines((a, b) => k.poly([a, b], false)), { glow: 12, core: false });
      k.line(more ? "#fffbd0" : C.gold, 3.6 + more, () => lines((a, b) => k.poly([a, b], false)));
    };
    strings(0);
    lines((a, b, head) => { if (head < 1) k.glint(b[0], b[1], 28); });
    for (const [x, y] of pins) k.fill(C.gold, () => k.oval(x, y, 7.5), { glow: 8, light: C.lime });
    k.ring(p, 240, 140, { reach: 270, width: 10 });
    k.burst(p, 240, 140, { n: 14, reach: 250, size: 5.4, fall: 40 });

    // him in front of it: he leans after the string, and then the penny drops
    const wild = k.back(k.seg(t, got, got + 0.06), 2.6) * (1 - k.io(k.seg(t, ends, 0.96)));
    const now = Math.floor((t - starts) / each);
    const beat = t > got && t < ends ? Math.floor((t - got) / 0.066) % 2 : 0;
    const leans = [0, 0.09, -0.12, 0.13, -0.15, 0];
    const lean = now >= 0 && now < 5 ? k.mix(leans[now], leans[now + 1], k.back(k.seg(t, starts + now * each, starts + now * each + 0.045), 1.8)) : 0;
    const crouch = k.hump(t, got - 0.055, got - 0.015, got, got + 0.02);
    const [x, y, s] = [240 + lean * 90, 181 - wild * 15 + crouch * 14, 1.03];
    const tilt = lean + wild * (beat ? 0.05 : -0.05);
    const arm = (side) => [x + side * (k.mix(45, 113, wild) + beat * 3), k.mix(229 + crouch * 14 + side * lean * 60, 130, wild) - beat * 6];
    for (const side of [-1, 1]) {
      const [hx, hy] = arm(side);
      const sleeve = () => { c.moveTo(x + side * 30, y + 68); c.quadraticCurveTo(x + side * k.mix(78, 92, wild), k.mix(280, 214, wild), hx - side * 4, hy + 14); };
      k.neon(C.lime, 36, sleeve, { glow: 8, core: false });
      k.line("#0f3019", 29, sleeve);
    }
    const mad = wild > 0.5;
    // the coat goes on below the picture
    k.at(x, y, { scale: s, rot: tilt }, () => {
      k.fill("#071a0d", () => k.box(-74, 108, 148, 60));
      k.neon(C.lime, 3.4, () => { for (const side of [-74, 74]) { c.moveTo(side, 114); c.lineTo(side, 170); } });
    });
    k.decoder(x, y, s, { eyes: "wide", eye: mad ? "#07180c" : C.lime, look: [[0.8, 0.5], [-1, -0.6], [1, -0.6], [-0.8, 0.5], [0, -1]][now] ?? [0, 0], tilt, squash: 0.16 * crouch - 0.05 * wild, mouth: mad ? "" : "o", open: 0.6 });
    if (mad) k.at(x, y, { scale: s, rot: tilt }, () => {
      // one eye larger than the other, and neither looking at you
      for (const [ex, r, px, py] of [[-19, 20, beat ? 4 : -3, -4], [21, 14, -3, beat ? 3 : -4]]) {
        k.fill(C.lime, () => k.oval(ex, -6, r), { glow: 16 });
        k.fill("#041008", () => k.oval(ex + px, -6 + py, 4.6));
      }
      k.fill(C.lime, () => { c.moveTo(-20, 18); c.quadraticCurveTo(0, 24, 20, 18); c.bezierCurveTo(16, 46, -16, 46, -20, 18); }, { glow: 12 });
    });
    for (const side of [-1, 1]) k.hand(...arm(side), { rot: side * k.mix(-0.3, 0.02, wild) - side * beat * 0.15, flip: side < 0, size: 1.35 });
    if (flare) strings(5);
    const up = k.back(k.seg(t, got + 0.01, got + 0.07)) * (1 - k.in(k.seg(t, ends, 0.96)));
    if (up > 0) k.word("IT'S ALL CONNECTED", 240, 345 - 77 * up, 63, { edge: 13, glow: 16 });
  },
});
