/* Someone types. Behind the words one eye opens, and reads. Then both are wide. */
scene("wake-up", {
  says: "Wake up",
  seconds: 2.8,
  still: 0.65,
  draw(k, t) {
    const { C, c } = k;
    const awake = t >= 0.55 && t < 0.905;
    // asleep he moves on every second frame: a calm sleep, and half the weight
    const beat = awake ? t : Math.floor(t * 28 + 0.01) / 28;
    const keys = [6, 8, 10, 12, 12, 16, 18].map((n) => n / 56 - 0.001);
    const typed = "WAKE UP".slice(0, t < 0.8 ? keys.filter((at) => t >= at).length : Math.ceil(7 * (1 - k.seg(beat, 0.88, 0.96))));
    // how far he is gone: all the way, not at all, and then his lids get heavy
    const doze = t < 0.55 ? 1 : k.seg(t, 0.79, 0.93);
    const hang = t < 0.55 ? 1 : k.io(k.seg(beat, 0.8, 0.96));
    // the light goes on all at once, and out again slowly
    const lit = t < 0.55 ? 0 : 1 - k.seg(beat, 0.8, 0.95);
    const blend = (a, b, by = lit) => `rgb(${[1, 3, 5].map((i) => Math.round(k.mix(parseInt(a.slice(i, i + 2), 16), parseInt(b.slice(i, i + 2), 16), by))).join()})`;
    const start = t >= 0.55 ? 1 - k.spring(k.seg(t, 0.55, 0.77)) : 0;
    // every key gives him a nudge, to one side and to the other
    let nudge = 0;
    keys.forEach((at, i) => (nudge += t >= at && t < at + 0.036 ? (i % 2 ? 1 : -1) : 0));

    // behind him it goes in big steps: the packing leaves the remains of a slow fade behind as dirty squares
    k.backdrop(beat, { y: 120, rain: 0.3, light: blend("#0c2b16", "#1b5c29", Math.round(lit)) });
    if (t > 0.56 && t < 0.71) k.rays(0.2, 240, 118, t < 0.65 ? { alpha: 0.28 } : { alpha: 0.2, reach: 240 });
    k.ring(k.seg(t, 0.55, 0.75), 240, 118, { reach: 320, width: 12 });

    // he hangs to one side, and breathes
    const breath = k.wave(beat, 2) * hang;
    const x = 240 - hang * 12;
    const y = 118 + hang * 24 + breath * 3 + Math.abs(nudge) * 6 - start * 24;
    const tilt = hang * -0.17 + nudge * 0.045;
    const squash = hang * 0.05 + breath * 0.02 - start * 0.15;
    const up = awake ? k.back(k.seg(t, 0.56, 0.62)) * (1 - k.io(k.seg(t, 0.8, 0.86))) : 0;
    const rim = blend("#4a9a3c", C.lime);
    // more of the coat than the kit draws: he leans, and it must not end above the edge
    const pose = { scale: 1.55, rot: tilt, sx: 1 + squash * 0.5, sy: 1 - squash };
    k.at(x, y, pose, () => k.fill("#091f10", () => k.box(-74, 100, 148, 60)));
    k.decoder(x, y, 1.55, { eyes: "small", eye: "rgba(0,0,0,0)", tilt, squash, rim, hands: up > 0.25 ? [-1, 1].map((side) => ({ x: side * (46 + up * 16), y: 90 - up * 56, rot: side * 0.3, flip: side > 0 })) : [] });
    k.at(x, y, pose, () => {
      k.neon(rim, 3.4, () => { for (const side of [-1, 1]) k.poly([[side * 73.6, 102], [side * 74, 112], [side * 74, 160]], false); });
      const reads = k.seg(t, 0.41, 0.51) * 9 - 4.5;
      // he cannot believe it
      const blink = k.hump(t, 0.655, 0.675, 0.68, 0.7) + k.hump(t, 0.715, 0.735, 0.74, 0.76);
      for (const side of [-1, 1]) {
        // the one on the right is the first to open
        const lid = awake ? 1 - doze * 1.05 : t < 0.55 && side > 0 ? k.back(k.seg(t, 0.34, 0.38)) * 0.66 : 0;
        const [rx, ry] = awake ? [14.5, 17] : [11, 13];
        k.at(side * 18.5, -1, { sy: 1 - blink * 0.88 }, () => {
          if (lid < 0.12) return k.neon(C.lime, 4.6, () => c.arc(0, -3, 10, Math.PI * 0.1, Math.PI * 0.9), { glow: 8 });
          const from = Math.asin(k.clamp(1 - 2 * lid, -1, 1));
          k.fill(C.lime, () => c.ellipse(0, 0, rx, ry, 0, from, Math.PI - from), { glow: 14 });
          k.fill("#041008", () => k.oval(awake ? k.wave(t, 6) * 0.6 : reads, awake ? doze * 9 : 5, 4.6));
        });
      }
      if (awake) k.fill(C.lime, () => k.oval(0, 27, 8 - doze * 3, 9.5 - doze * 5), { glow: 10 });
      else k.neon(C.lime, 3.6, () => k.poly([[-6, 23], [6, 23]], false), { glow: 6 });
    });

    // z z z
    for (let i = 0; i < 3; i++) {
      const p = (beat * 4 + i / 3) % 1;
      const alpha = Math.sin(Math.PI * p) * (t < 0.55 ? 1 - k.seg(t, 0.35, 0.4) : k.seg(t, 0.92, 0.98));
      if (alpha > 0) k.at(330 + p * 76, 78 - p * 58, { rot: 0.2 * Math.sin(p * 7), alpha }, () => k.word("Z", 0, 0, 28 + p * 42, { fill: C.pale, glow: 10 }));
    }

    // the corners go dark before the words do. They feel it too
    k.finish();
    k.finish = () => {};
    // the line on the screen
    const size = 86;
    const left = -(k.wide("> WAKE UP", size) + 40) / 2;
    const at = left + k.wide("> ", size);
    k.at(240, 256, { scale: 1 + start * (start > 0 ? 0.16 : 0.05) }, () => {
      k.word(">", left, 0, size, { align: "left", edge: 13, glow: 10, fill: "#4fae4a" });
      k.word(typed, at, 0, size, { align: "left", edge: 13, glow: 14 + lit * 10, fill: blend(C.lime, C.white) });
      const off = t < 0.33 || t > 0.87 ? t > 0.03 && t < 0.07 : Math.floor(t * 12) % 2;
      if (!off) k.fill(C.lime, () => k.box(at + (typed ? k.wide(typed, size) + 5 : 0), -30, 34, 60, 3), { glow: 14 });
    });
  },
});
