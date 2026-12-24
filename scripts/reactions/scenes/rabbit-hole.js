/* In he goes, head over heels, until it is dark. Two eyes open. Then out like a cork, dizzy, and once more. */
scene("rabbit-hole", {
  says: "Down the hole",
  seconds: 2.6,
  still: 0.162,
  draw(k, t) {
    const { C, c, TAU } = k;
    const X = 240;
    const Y = 122;
    const fall = k.seg(t, 0.14, 0.42);
    const out = k.seg(t, 0.62, 0.76);
    // what is calm moves on every second frame: half the weight, and nobody sees it
    const beat = Math.floor(t * 26 + 0.01) / 26;

    // how far the walls have come past him: faster and faster on the way down, and all the way back when he shoots out
    const slow = out > 0 && out < 1 ? t : beat;
    const down = k.seg(slow, 0.12, 0.5);
    const turn = (2.2 * k.io(down) ** 0.8 + 0.1 * k.seg(slow, 0.44, 0.62)) * (1 - k.back(k.seg(slow, 0.62, 0.78), 1.3)) + k.wave(slow, 1, 0.25) * 0.03;
    const bend = 0.45;
    const third = TAU / 3;
    const wall = (r, arm, from) => {
      const a = third * (turn + arm) + from - Math.log(r) / bend;
      const deep = 16 * Math.exp(-r / 90);
      return [X + deep * Math.cos(turn * 2) + Math.cos(a) * r, Y + deep * Math.sin(turn * 2) + Math.sin(a) * r, a];
    };
    const band = (to) => {
      const far = Array.from({ length: 61 }, (_, i) => 12 * Math.exp(i * 0.058));
      for (let arm = 0; arm < 3; arm++) k.poly([...far.map((r) => wall(r, arm, 0)), ...far.map((r) => wall(r, arm, to)).reverse()]);
    };
    c.fillStyle = "#06180b";
    c.fillRect(-60, -60, k.W + 120, k.H + 120);
    k.fill("#17491f", () => band(1.1));
    k.fill("#7bd64a", () => band(0.1));
    // numbers on the walls, that come up past you
    for (let i = 0; i < 20; i++) {
      const r = Math.exp(0.7 + i * 0.27 + turn * third * bend);
      if (r < 18 || r > 330) continue;
      const [x, y, a] = wall(r, i % 3, 0.6);
      k.at(x, y, { rot: a + 1.9 }, () => k.mono("369174"[i % 6], 0, 0, r * 0.42, { fill: C.lime, glow: 0, alpha: k.clamp((r - 18) / 60) * 0.8 }));
    }
    // the dark at the bottom of it
    const g = c.createRadialGradient(X, Y, 16, X, Y, 200);
    g.addColorStop(0, "#010301");
    g.addColorStop(1, "rgba(1,3,1,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, k.W, k.H);

    // the one who falls: a hop, the way down, and out like a cork
    const hop = Math.sin(Math.PI * k.seg(t, 0.08, 0.19));
    const squash = k.hump(t, 0.045, 0.075, 0.08, 0.1) * 0.16 - hop * 0.08;
    const falling = fall > 0 && out === 0;
    const dizzy = out > 0.3 || t < 0.05;
    const sway = (out > 0 ? 1 : 1 - k.io(k.seg(t, 0.02, 0.08))) * k.wave(out === 1 || t < 0.08 ? beat : t, 4) * 0.12;
    let [x, y, s, rot] = [X + sway * 60, 136 - hop * 22 + Math.max(0, squash) * 110, 1.12, sway];
    if (falling) {
      s /= 1 + 7 * fall ** 2;
      rot = TAU * 2 * fall ** 1.1;
      const aside = 50 * Math.sin(Math.PI * fall ** 0.7) * s;
      x += Math.sin(rot) * aside;
      y = k.mix(y, Y, k.out(fall)) - Math.cos(rot) * aside * 0.6;
    } else if (out > 0) {
      s *= Math.max(0.08, k.back(out, 3.6));
      rot -= (1 - k.out(out)) * TAU * 0.75;
      y = k.mix(Y, y, out);
    }
    if (fall < 1 || out > 0) {
      const up = falling ? 1 : Math.max(hop, out > 0 ? 1 - k.seg(out, 0.7, 1) : 0);
      const wild = falling ? k.wave(t, 10) : 0;
      const alpha = falling ? 1 - k.seg(fall, 0.8, 1) : 1;
      k.at(x, y, { scale: s, rot, alpha, sx: 1 + squash * 0.5, sy: 1 - squash }, () => {
        const coat = () => {
          c.moveTo(-74, 118);
          c.bezierCurveTo(-74, 66, -52, 44, 0, 44);
          c.bezierCurveTo(52, 44, 74, 66, 74, 118);
          for (let i = 0; i < 4; i++) c.quadraticCurveTo(55.5 - i * 37, 138 + k.wave(t, 8, i * 0.3) * 8 * up, 37 - i * 37, 118);
          c.closePath();
        };
        k.neon(C.lime, 3.4, coat);
        k.fill("#0c2814", coat);
        k.neon(C.lime, 3.4, coat, { glow: 0 });
        k.line("rgba(162,255,87,.5)", 2.4, () => { for (const side of [-1, 1]) { c.moveTo(side * 9, 60); c.lineTo(side * 12, 86); } });
      });
      const hands = [-1, 1].map((side) => ({ x: side * (66 + up * 8), y: 28 - up * 56 + side * wild * 12, rot: side * (0.5 - wild * 0.4), flip: side > 0 }));
      k.decoder(x, y, s, { body: false, eyes: dizzy ? "small" : t < 0.07 ? "shut" : "wide", eye: dizzy ? "rgba(0,0,0,0)" : C.lime, look: [0, t < 0.14 ? 0.9 : 0], mouth: "o", tilt: rot, squash, alpha, hands });
      if (dizzy)
        k.at(x, y, { scale: s, rot }, () => {
          const spin = TAU * 4 * beat;
          for (const side of [-1, 1]) k.neon(C.lime, 3.8, () => k.poly(Array.from({ length: 29 }, (_, i) => [side * 19 + Math.cos(i * 0.5 + spin) * i * 0.52, -4 + Math.sin(i * 0.5 + spin) * i * 0.52]), false), { glow: 8 });
          k.fill(C.lime, () => c.ellipse(0, 19, 14, 11, 0, 0, Math.PI), { glow: 10 });
        });
    }
    // it is dark. Then two eyes, that look round, and blink
    const awake = out > 0 ? 0 : k.back(k.seg(t, 0.455, 0.49), 2.4);
    const blink = k.hump(t, 0.58, 0.595, 0.6, 0.615);
    const peer = 9 * (k.io(k.seg(t, 0.535, 0.56)) * 2 - 1) * k.hump(t, 0.485, 0.505, 0.565, 0.59);
    if (awake > 0) for (const side of [-1, 1]) k.at(X + side * 16 + peer, Y, { sy: Math.max(0.1, awake * (1 - blink)) }, () => k.fill(C.lime, () => k.oval(0, 0, 8.5, 11), { glow: 14 }));

    // the corners go dark before the words do
    k.finish();
    k.finish = () => {};
    const jolt = t > 0.66 ? 1 - k.spring(k.seg(t, 0.66, 0.86)) : 0;
    k.at(240, 261, { scale: 1 + jolt * 0.12 }, () => k.word("DOWN THE HOLE", 0, 0, 72, { edge: 13, glow: 20 }));
  },
});
