/* A bored bust on its stone. A crown drops on it, bounces and slips over the eyes; no hands, so he hops it straight. And there: stars, and the light goes on in the stone. */
scene("legend", {
  says: "Legend",
  seconds: 3,
  still: 0.8,
  draw(k, t) {
    const { C, c } = k;
    const hit = 0.13;
    const slip = 0.22;
    const hop = 0.345;
    const shine = 0.43;
    const off = 0.87;
    const [dx, dy] = k.shake(k.seg(t, shine, shine + 0.07), 10);
    c.translate(dx, dy);
    k.backdrop(0.4, { y: 110, rain: 0.3 });
    const lit = t >= shine && t < off;
    if (lit) k.rays(0.5, 240, 108, { alpha: 0.34, n: 12 });
    k.ring(k.seg(t, shine, shine + 0.15), 240, 112, { reach: 290, width: 11 });

    // the stone, and what it says
    const floor = 220;
    const part = (from, to, y0, y1, fn, width = 3.4) => {
      const g = c.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, from);
      g.addColorStop(1, to);
      k.fill(g, fn);
      k.neon(C.lime, width, fn, { glow: 9 });
    };
    part("#123a20", "#06130a", 232, 300, () => k.box(92, floor + 12, 296, 90, 2));
    part("#2f7446", "#15431f", floor, floor + 13, () => k.box(72, floor, 336, 13, 4));
    [..."LEGEND"].forEach((letter, i) => {
      const at = shine + 0.01 + i * 0.011;
      const on = t > at && t < off + i * 0.008;
      const pop = on ? 1 + 0.25 * (1 - k.out(k.seg(t, at, at + 0.04))) : 1;
      k.at(240 + (i - 2.5) * 38, 264, { scale: pop }, () => k.word(letter, 0, 0, 82, on ? { fill: C.gold, light: C.lime, glow: 16, spacing: 0 } : { fill: "#0a2010", glow: 0, spacing: 0, edge: 5, edgeColor: "#2f7a30" }));
    });

    // where the crown is, measured from the middle of his face
    const bounce = Math.sin(Math.PI * k.seg(t, hit, slip));
    const down = k.in(k.seg(t, slip, slip + 0.035));
    const thrown = k.seg(t, hop, shine);
    const gone = k.in(k.seg(t, off, off + 0.07));
    const crown = t < hit ? k.mix(-200, -46, k.seg(t, 0.05, hit) ** 1.6) : -46 - 40 * bounce + 58 * down * (1 - thrown) - 62 * Math.sin(Math.PI * thrown) - 200 * gone;
    const turn = t < hit ? 0.3 : 0.3 * bounce * Math.cos(k.seg(t, hit, slip) * 5) - 0.12 * down * (1 - thrown) - 0.2 * Math.sin(Math.PI * thrown);

    const thud = (at, by, long = 0.07) => (t >= at ? by * (1 - k.seg(t, at, at + long)) ** 2 : 0);
    const air = Math.sin(Math.PI * k.seg(t, hop, 0.415));
    const squash = thud(hit, 0.24) + thud(slip, 0.12) + thud(slip + 0.035, 0.1, 0.05) + 0.24 * k.hump(t, 0.3, 0.33, 0.335, 0.355) - 0.16 * air + thud(0.415, 0.24, 0.09);
    const up = t > 0.03 && t < hit;
    const after = t > hop && t < shine;
    const star = t >= shine && t < off + 0.04;
    // he rocks on his foot, clack, clack, and leans into a wink
    const wink = k.back(k.seg(t, 0.62, 0.66), 1.6) * (1 - k.io(k.seg(t, 0.735, 0.77)));
    const lean = 0.1 * wink - 0.12 * Math.sin(k.TAU * k.seg(t, 0.5, 0.62));
    const edge = 38 * Math.sign(lean);
    k.at(240 + edge * 0.92, floor - 34 * air, { scale: 0.92, rot: lean, sx: 1 + squash * 0.5, sy: 1 - squash }, () => {
      c.translate(-edge, 0);
      const y = -120;
      part("#2f7446", "#123a20", -13, 0, () => k.box(-40, -13, 80, 13, 6));
      part("#1f5a30", "#0b2413", y + 50, -12, () => {
        c.moveTo(-30, y + 46);
        c.bezierCurveTo(-60, y + 50, -76, y + 66, -76, y + 86);
        c.bezierCurveTo(-58, y + 96, -32, y + 90, -24, y + 109);
        c.lineTo(24, y + 109);
        c.bezierCurveTo(32, y + 90, 58, y + 96, 76, y + 86);
        c.bezierCurveTo(76, y + 66, 60, y + 50, 30, y + 46);
        c.closePath();
      });
      k.line("rgba(162,255,87,.5)", 2.6, () => { for (const side of [-1, 1]) { c.moveTo(side * 9, y + 58); c.lineTo(side * 11, y + 80); } });
      k.decoder(0, y, 1, { body: false, eyes: up || after ? "wide" : "half", blink: t > hit - 0.01 && t < slip ? 1 : 0, look: up || after ? [0.1, -1] : [0, 0], mouth: star ? "" : up || after ? "o" : "flat", eye: star ? "rgba(0,0,0,0)" : C.lime });
      if (star) {
        const size = 17.5 * k.back(k.seg(t, shine - 0.02, shine + 0.035), 2.6) * (1 - 0.9 * k.seg(t, off, off + 0.04));
        k.fill(C.gold, () => k.star(-20.5, y - 1, size, -0.1), { glow: 13, light: C.lime });
        if (wink < 0.5) k.fill(C.gold, () => k.star(20.5, y - 1, size, 0.1), { glow: 13, light: C.lime });
        else k.neon(C.gold, 5.4, () => c.arc(20.5, y + 5, 12, Math.PI * 1.1, Math.PI * 1.9), { glow: 9 });
        k.fill(C.lime, () => { c.moveTo(-17, y + 19); c.lineTo(17, y + 19); c.ellipse(0, y + 19, 17, 14, 0, 0, Math.PI); }, { glow: 12 });
      }
      k.at(4, y + crown, { rot: turn, sx: 1 + 0.12 * down * (1 - thrown) }, () => {
        const a = 58;
        const shape = () => {
          k.poly([[-a, 0], [-1.2 * a, -40], [-0.8 * a, -18], [-0.62 * a, -50], [-0.28 * a, -20], [0, -56], [0.28 * a, -20], [0.62 * a, -50], [0.8 * a, -18], [1.2 * a, -40], [a, 0]], false);
          c.quadraticCurveTo(0, 20, -a, 0);
          c.closePath();
        };
        const gold = c.createLinearGradient(-a, -50, a, 20);
        gold.addColorStop(0, "#fffbd0");
        gold.addColorStop(0.45, C.gold);
        gold.addColorStop(1, "#b9e04a");
        k.line(C.ink, 9, shape);
        k.fill(gold, shape, { glow: 14, light: C.lime });
        k.line("#fffde0", 2.6, shape);
        for (const [px, py] of [[-1.2, -42], [-0.62, -52], [0, -58], [0.62, -52], [1.2, -42]]) k.fill(C.gold, () => k.oval(px * a, py, 7), { glow: 8, light: C.lime });
        for (const [jx, jy, color] of [[-34, 0, C.mint], [0, 4, C.ice], [34, 0, C.mint]]) {
          k.fill("#1c4a22", () => k.oval(jx, jy, 9.5, 8.5));
          k.fill(color, () => k.oval(jx, jy, 7, 6));
        }
        for (const [gx, gy, from] of [[38, -36, 0.655], [-36, -38, 0.77]]) k.glint(gx, gy, 42 * k.hump(t, from, from + 0.035, from + 0.05, from + 0.09));
      });
    });
    k.burst(k.seg(t, shine, shine + 0.18), 240, 112, { n: 22, reach: 270, size: 5.4, colors: [C.gold, C.pale, C.lime], fall: 80 });
  },
});
