/* He rides the stamp down with the face of somebody who does this all day. Slam. Off he hops with it, and looks in from above whether it is straight. */
scene("facts", {
  says: "Facts",
  seconds: 2.8,
  still: 0.7,
  draw(k, t) {
    const { C, c } = k;
    const hit = 0.16;
    const leap = 0.3;
    const [dx, dy] = k.shake(k.seg(t, hit, hit + 0.09), 19);
    c.translate(dx, dy);
    // the rain holds still here: enough is moving
    k.backdrop(0.4, { rain: 0.35, y: 150 });

    // the air going by, as long as he falls
    const falls = t < hit ? 1 : k.seg(t, 0.9, 0.95);
    if (falls > 0) for (let i = 0; i < 10; i++) {
      const p = (t * 8 + k.rand(i)) % 1;
      const x = i % 2 ? 6 + k.rand(i + 3) * 90 : 384 + k.rand(i + 3) * 90;
      const y = 330 - p * 480;
      k.line(i % 3 ? C.lime : C.pale, (2 + 3 * k.rand(i + 9)) * falls, () => k.poly([[x, y], [x, y + 60 + 50 * k.rand(i + 6)]], false));
    }

    // the page comes up at him, and at the end he is off to the next one
    const far = t < hit ? 340 * (1 - k.seg(t, 0.08, hit)) : 360 * k.in(k.seg(t, 0.86, 0.95));
    const paper = "#07130b";
    k.at(240, 152 + far, { rot: 0.02 }, () => {
      const page = () => k.box(-210, -134, 420, 330, 10);
      k.fill(paper, page);
      k.neon(C.lime, 2.6, page, { core: false, glow: 9 });
      k.line("rgba(162,255,87,.26)", 8, () => [-108, 120, 150, 60, 134].forEach((to, i) => k.poly([[-172, i * 37 - 100], [to, i * 37 - 100]], false)));
    });

    // everything on it is measured from the middle of the stamp's lower edge
    const crouch = k.io(k.seg(t, leap - 0.05, leap - 0.01)) * (1 - k.seg(t, leap, leap + 0.03));
    const gone = k.seg(t, leap, leap + 0.075) ** 2 * 400;
    // it trembles in the air, every other frame
    const two = Math.floor(t * 28) / 28;
    const hover = -16 + k.wave(two, 4) * 4;
    const lift = t < hit ? hover : t < 0.8 ? -gone : k.mix(-420, hover, k.back(k.seg(t, 0.88, 0.935), 1.1));
    const ground = [240, 271];

    if (t > leap && far < 360) k.at(ground[0], ground[1] + far, { rot: -0.1 }, () => {
      c.beginPath();
      c.rect(-300, t < leap + 0.08 ? lift : -300, 600, 700);
      c.clip();
      k.at(0, -83, { scale: t < leap + 0.06 ? 1 : 1 + 0.08 * (1 - k.back(k.seg(t, leap + 0.07, leap + 0.093), 2.6)) }, () => {
        k.fill(paper, () => k.box(-202, -99, 404, 198, 26));
        k.neon(C.red, 9, () => k.box(-186, -83, 372, 166, 16), { core: false, glow: 9 });
        k.line(C.red, 3.6, () => k.box(-173, -70, 346, 140, 9));
        k.word("FACTS", 0, 1, 160, { fill: C.red, light: C.red, glow: 9 });
        // where the ink did not take
        for (let i = 0; i < 32; i++) k.fill(paper, () => k.oval((k.rand(i) - 0.5) * 372, (k.rand(i + 70) - 0.5) * 166, 0.8 + k.rand(i + 140) * 2.6, 0.8 + k.rand(i + 210) * 1.8, k.rand(i) * 3));
      });
    });

    // what it raises: ink, and puffs that swell, fly off to both sides and are gone
    for (const side of [-1, 1]) k.burst(k.seg(t, hit, hit + 0.2), 240 + side * 170, 256 - side * 18, { n: 6, reach: 170, aim: -Math.PI / 2 + side * 0.8, spread: 1.3, colors: [C.red], size: 5.5, fall: 190, seed: side + 3 });
    if (t > hit && t < hit + 0.18) for (const [color, big, off] of [["#4d6b58", 1, 0], [C.steel, 0.76, -4]])
      k.fill(color, () => {
        for (let i = 0; i < 20; i++) {
          const p = k.clamp(((t - hit) / 0.18) * (1 + k.rand(i + 20) * 0.7));
          const side = i % 2 ? 1 : -1;
          const out = 0.3 + 0.7 * k.rand(i);
          const go = k.out(p) * out;
          k.oval(240 + side * (105 + out * 90 + go * 70) + off, 266 - side * (8 + out * 12) - go * k.rand(i + 5) * 74 + off, (13 + out * 24) * Math.sin(Math.PI * p ** 0.5) * big);
        }
      });

    // the stamp, and him on it: an elbow on the knob, a hand on his hip
    const p = k.seg(t, hit, hit + 0.13);
    const squash = t < hit || t > 0.8 ? -0.04 : 0.3 * (1 - p) ** 2 * Math.cos(p * 9) + crouch * 0.16 - (gone > 0 ? 0.12 : 0);
    if (t < leap + 0.08 || t > 0.88) k.at(ground[0] + lift * 0.1, ground[1] + lift, { rot: -0.1 + (falls && k.wave(two, 4, 0.3) * 0.035), sx: 1 + squash * 0.3, sy: 1 - squash }, () => {
      const part = (from, to, x0, y0, x1, y1, fn) => {
        const g = c.createLinearGradient(x0, y0, x1, y1);
        g.addColorStop(0, from);
        g.addColorStop(1, to);
        k.fill(g, fn);
        k.neon(C.lime, 3.6, fn, { glow: 9 });
      };
      const limb = (width, fn) => {
        k.neon(C.lime, width + 6, fn, { glow: 8, core: false });
        k.line("#0f3019", width, fn);
      };
      // when it comes back over the red word: dark round it, for lime light on red turns orange
      if (t > 0.8) k.line(C.ink, 26, () => k.box(-205, -48, 410, 36, 9));
      // a turned handle: foot, collar, knob
      part("#e4f5da", "#4d7360", -70, -120, 80, -40, () => {
        c.moveTo(-138, -46);
        c.bezierCurveTo(-58, -50, -24, -62, -22, -100);
        c.lineTo(22, -100);
        c.bezierCurveTo(24, -62, 58, -50, 138, -46);
        c.closePath();
      });
      part(C.white, "#6f9a80", -40, -160, 40, -96, () => k.oval(0, -132, 60, 29));
      part("#4d7360", "#1d3a28", -30, 0, 30, 0, () => k.box(-31, -106, 62, 13, 6));
      // the blow throws him up a little; he does not take his hand away for it
      const hop = Math.sin(Math.PI * k.seg(t, hit + 0.03, hit + 0.12));
      const thud = t < hit + 0.12 ? 0 : 0.14 * (1 - k.seg(t, hit + 0.12, hit + 0.17));
      const s = 0.82;
      const lean = -0.1 + (falls && k.wave(two, 8) * 0.025);
      k.at(112, -58 - hop * 34, { rot: lean, sx: 1 + thud * 0.4, sy: 1 - thud }, () => {
        for (const side of [-1, 1]) k.at(side * 26, 0, { rot: hop * side * 0.3 }, () => part("#1f5a30", "#0f3019", 0, -10, 0, 10, () => k.box(-20 + (side > 0) * 4, -10, 36, 20, 9)));
        const y = -8 - 118 * s;
        const hem = () => c.ellipse(0, y + 117 * s, 74 * s, 9, 0, 0, Math.PI);
        k.fill("#071a0d", hem);
        k.neon(C.lime, 3, hem);
        k.decoder(0, y, s, { eyes: "half", blink: t > hit && t < hit + 0.05 ? 1 : 0, look: [-0.05, 0.1], mouth: "flat" });
        limb(20, () => { c.moveTo(36, y + 60); c.quadraticCurveTo(98, y + 70, 52, y + 92); });
        const palm = -113 + hop * 34;
        limb(20, () => { c.moveTo(-38, y + 64); c.quadraticCurveTo(-72, y + 52 + hop * 24, -88, palm + 4); });
        k.hand(-103, palm, { rot: -1.75, size: 1.15 });
      });
      part("#3f7a53", "#0d1f14", 0, -50, 0, -10, () => k.box(-205, -48, 410, 36, 9));
      k.fill(C.red, () => k.box(-194, -8.6, 388, 12, 3));
    });

    // is it straight? It is
    const peek = k.back(k.seg(t, 0.46, 0.53), 1.7) * (1 - k.in(k.seg(t, 0.82, 0.87)));
    const nod = Math.sin(Math.PI * k.seg(t, 0.66, 0.71)) + Math.sin(Math.PI * k.seg(t, 0.73, 0.78));
    const us = k.io(k.seg(t, 0.6, 0.64));
    if (peek <= 0) return;
    const [x, y, tilt] = [186, -92 + peek * 132 - nod * 9, Math.PI + 0.2 - us * 0.3];
    k.at(x, y, { rot: tilt, scale: 0.86 }, () => k.fill(C.ink, () => { c.ellipse(0, -4, 80, 72, 0, 0, k.TAU); c.moveTo(-40, -60); c.lineTo(38, -108); c.lineTo(66, -44); }));
    k.decoder(x, y, 0.86, { body: false, tilt, eyes: us > 0.5 ? "half" : "open", blink: k.hump(t, 0.595, 0.61, 0.62, 0.64), look: [-0.5 + k.io(k.seg(t, 0.53, 0.58)) - us * 0.5, -0.75 + us * 0.75], mouth: us > 0.5 ? "smile" : "flat", squash: nod * -0.04 });
  },
});
