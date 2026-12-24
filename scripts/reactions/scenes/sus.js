/* Night, and a wall with two mittens and the tip of a hood on it. Two narrow eyes come up, look hard at one letter and at another, which do not like it, and down again. */
scene("sus", {
  says: "Sus",
  seconds: 3,
  still: 0.43,
  draw(k, t) {
    const { C, c } = k;
    const edge = 146;
    // the look goes first, and the head after it
    const way = (from) => -k.io(k.seg(t, from, from + 0.13)) + 2 * k.io(k.seg(t, from + 0.22, from + 0.41)) - k.io(k.seg(t, from + 0.51, from + 0.62));
    const look = way(0.25);
    const go = way(0.285);
    const x = 240 + go * 92;
    const slow = (x) => (1 - Math.cos(Math.PI * x)) / 2;
    const up = slow(k.seg(t, 0.03, 0.22)) * (1 - slow(k.seg(t, 0.82, 0.95)));
    // it thinks that it is hidden; its tip is not
    const y = 238 - up * 113;
    const squint = k.hump(t, 0.4, 0.44, 0.47, 0.5) + k.hump(t, 0.67, 0.71, 0.75, 0.79);
    const s = 1.3;
    const tilt = (look - go) * 0.14;
    k.backdrop(t, { light: "#0f3018", x, y: 130, reach: 200, rain: 0.22 });
    k.decoder(x, y, s, { eyes: "flat", eye: "rgba(0,0,0,0)", rim: "#58b844", tilt, body: false });
    k.at(x, y, { scale: s, rot: tilt }, () => {
      for (const side of [-1, 1]) k.at(side * 21 + look * 6, -6, { sy: 1 - squint * 0.42 }, () => {
        const lid = () => { c.moveTo(-18, side < 0 ? -10 : -1.5); c.lineTo(18, side < 0 ? -1.5 : -10); c.bezierCurveTo(18, 16, -18, 16, -18, side < 0 ? -10 : -1.5); };
        k.fill(C.lime, lid, { glow: 20 });
        c.save();
        c.beginPath();
        lid();
        c.clip();
        k.fill("#041008", () => k.oval(look * 10, 1, 5.4, 11));
        c.restore();
      });
    });
    // all the light there is on the wall comes from the eyes
    const shine = k.clamp((up - 0.68) / 0.3);
    const light = (cx, cy, reach) => {
      const g = c.createRadialGradient(cx, cy, 10, cx, cy, reach);
      g.addColorStop(0, C.pale);
      g.addColorStop(0.3, C.lime);
      g.addColorStop(0.62, "rgba(130,225,80,.5)");
      g.addColorStop(1, "rgba(80,170,70,0)");
      return g;
    };
    const ledge = () => k.poly([[-10, edge], [490, edge]], false);
    k.fill(C.ink, () => k.box(-20, edge, 520, 200));
    k.line("#2a7a3a", 3, ledge);
    k.at(0, 0, { alpha: shine }, () => k.line(light(x + look * 34, edge, 190), 3, ledge));
    [["S", 120], ["U", 240], ["S", 360]].forEach(([letter, lx]) => {
      // looked at, it makes itself small
      const at = x + look * 34;
      const seen = shine * k.io(k.clamp(1.25 - Math.abs(at - lx) / 74)) * (lx === 240 ? 0.35 : 1);
      const low = seen * (0.06 + squint * 0.17);
      k.at(lx + seen * k.wave(t, 27) * 1.1, 293, { sx: 1.3 * (1 + low * 0.5), sy: 1 - low }, () => {
        k.word(letter, 0, -67, 190, { fill: "#27632f", glow: 0, edge: 5, edgeColor: "#4a9d40", spacing: 0 });
        k.word(letter, 0, -67, 190, { fill: light((at - lx) / 1.3, -150, 225), glow: 0, alpha: shine, spacing: 0 });
      });
    });
    // the mittens take the weight before it comes up, and never let go
    const pull = k.hump(t, 0, 0.05, 0.08, 0.2) + k.hump(t, 0.84, 0.9, 0.92, 1) * 0.6;
    for (const side of [-1, 1]) k.at(240 + way(0.285 + side * 0.012) * 92 + side * 84, edge - 4, { sy: 1 - pull * 0.22, sx: 1 + pull * 0.14 }, () => k.hand(0, 12, { rot: Math.PI - side * 0.12, flip: side > 0, size: 1.25, rim: "#7ddb58" }));
  },
});
