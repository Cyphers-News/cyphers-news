/* The signals get in, until a tinfoil hat drops on the hood. Then they bounce. */
scene("tinfoil", {
  says: "I knew it",
  seconds: 2.6,
  still: 0.482,
  draw(k, t) {
    const { C, c } = k;
    const on = t >= 0.28 && t < 0.88;
    const gone = k.seg(t, 0.88, 0.98);
    // while he enjoys it he moves on every second frame: half the weight, and nobody sees it
    const beat = t > 0.4 && t < 0.83 ? Math.floor(t * 26 + 0.01) / 26 : t;
    const ring = 1 - k.spring(k.seg(beat, 0.28, 0.62));
    // when each one hits, and from which side: the first two before there is a hat
    const hits = [[0.03, -1], [0.13, 1], [0.45, -1], [0.56, 1], [0.675, -1], [0.79, 1]];
    let knock = 0;
    let glance = 0;
    for (const [at, side] of hits) {
      if (beat >= at) knock -= side * (1 - k.spring(k.seg(beat, at, at + (at > 0.28 ? 0.24 : 0.12)))) * (at > 0.28 ? 0.09 : 0.13);
      glance += side * k.hump(beat, at - 0.06, at - 0.02, at + 0.02, at + 0.06) * 0.6;
    }
    const low = k.hump(t, 0.28, 0.285, 0.88, 0.95);
    const squash = (t >= 0.28 ? 0.32 * ring : 0) + k.hump(t, 0.83, 0.875, 0.88, 0.9) * 0.18 - k.hump(t, 0.17, 0.2, 0.25, 0.28) * 0.06;
    const pose = { scale: 1.12, rot: knock, sx: 1 + squash * 0.5, sy: 1 - squash };
    const x = 240 + knock * 90;
    const y = 171 + low * 17 + squash * 75;

    k.backdrop(0.4, { y: 130, rain: 0.35 });
    // light goes in big steps: the packing leaves the remains of a slow fade behind as dirty squares
    if (on && t < 0.5) k.rays(0.2, 240, 130, t < 0.42 ? { alpha: 0.24 } : { alpha: 0.2, reach: 240 });
    k.ring(k.seg(t, 0.28, 0.5), 240, 130, { reach: 270, width: 10, color: C.ice });

    const hurt = (t < 0.17 && hits.some(([at]) => t >= at && t < at + 0.06)) || (t >= 0.28 && t < 0.32);
    const up = t > 0.17 && t < 0.97;
    const look = on ? [glance, 0] : up ? [0.1, -0.9] : [hurt ? 0 : t < 0.03 || t > 0.5 ? -0.8 : 0.8, -0.2];
    k.decoder(x, y, 1.12, { eyes: hurt ? "shut" : up ? "wide" : "half", look, mouth: on ? "grin" : up ? "o" : "wobble", tilt: knock, squash });

    // the hat: a sheet of foil, crumpled into a cone. Folds run from the tip to the brim, each with its own share of the light
    const cols = 10;
    const levels = [[-32, 84], [-54, 59], [-80, 50], [-112, 27], [-136, 15], [-150, 3]];
    const top = levels.length - 1;
    const spot = (i, j) => {
      const [y, half] = levels[j];
      const n = 9 + i * 13 + j * 71;
      const u = (i / cols) * 2 - 1;
      const loose = j === top ? 0 : 1;
      const bent = ((-32 - y) / 124) ** 2.2 * 26;
      return [u * half + bent + loose * (k.rand(n) - 0.5) * (i % cols ? 17 : 11) * (half / 60), y + loose * (k.rand(n + 5) - 0.5) * (j ? 20 : 10) + (1 - u * u) * (j < 2 ? 9 : 5)];
    };
    const along = (j) => Array.from({ length: cols + 1 }, (_, i) => spot(i, j));
    const foil = (stir) => {
      const metal = (x) => {
        const tones = [[52, 76, 66], [122, 147, 136], [198, 217, 208], [255, 255, 255]];
        const p = k.clamp(x) * 3;
        const from = Math.min(2, Math.floor(p));
        return `rgb(${[0, 1, 2].map((q) => Math.round(k.mix(tones[from][q], tones[from + 1][q], p - from))).join()})`;
      };
      const rest = levels.map((_, j) => j).slice(1);
      k.fill(C.steel, () => k.poly([...along(0), ...rest.map((j) => spot(cols, j)), ...rest.reverse().map((j) => spot(0, j))]), { glow: 20, light: C.ice });
      for (let j = 0; j < top; j++)
        for (let i = 0; i < cols; i++) {
          // it crinkles when something hits it: every third fold takes the light another way
          const n = 9 + i * 7 + j * 31 + ((i + j) % 3 ? 0 : stir * 17);
          const light = 0.52 - 0.3 * Math.sin(((i + 0.5) / cols) * 3.8 - 2.1) + (j ? 0 : 0.14);
          const [p, q, r, o] = [spot(i, j), spot(i + 1, j), spot(i + 1, j + 1), spot(i, j + 1)];
          const halves = k.rand(n + 2) > 0.5 ? [[p, q, r], [p, r, o]] : [[p, q, o], [q, r, o]];
          halves.forEach((half, m) => k.fill(metal(light + (k.rand(n + m) - 0.5) * 0.8 + (k.rand(n + m) > 0.85 ? 0.5 : 0)), () => k.poly(half)));
        }
      // the sharpest folds: a bright line with a dark one beside it
      for (let i = 1; i < cols; i++)
        for (let j = 0; j < top; j++) {
          if (k.rand(9 + i * 17 + j * 5) < 0.45) continue;
          const [[px, py], [qx, qy]] = [spot(i, j), spot(i, j + 1)];
          k.line("rgba(20,48,34,.45)", 1.6, () => k.poly([[px + 1.8, py], [qx + 1.8, qy]], false));
          k.line(C.white, 1.5, () => k.poly([[px, py], [qx, qy]], false));
        }
      // the brim is turned up
      k.line("rgba(10,34,22,.5)", 3, () => k.poly(along(1), false));
      k.line(C.white, 2, () => k.poly(along(1).map(([x, y]) => [x, y + 2.6]), false));
    };
    // it hangs over him a moment, falls, and at the end it is off again
    const lift = on ? 0 : t < 0.28 ? k.mix(-230, -114, k.back(k.seg(t, 0.15, 0.21))) * (1 - k.seg(t, 0.23, 0.285) ** 2) : -(gone ** 1.5) * 300;
    k.at(x, y, pose, () => {
      // his hands guard his head; then they hope
      const guard = t < 0.5 ? 1 - k.back(k.seg(t, 0.155, 0.21)) : k.io(k.seg(t, 0.95, 0.995));
      if (!on) for (const side of [-1, 1]) k.hand(side * k.mix(25, hurt ? 57 : 68, guard), k.mix(64, hurt ? -2 : 6, guard), { rot: side * k.mix(-0.15, 0.4, guard), flip: side > 0 === guard > 0.5 });
      if (t > 0.15 && gone < 1)
        k.at(0, lift - 40, { rot: gone * 1.2 + (on ? 0 : k.wave(t, 12) * 0.05), sy: on ? 1 - ring * 0.3 : 1.1 }, () => {
          c.translate(0, 40);
          foil(on ? Math.floor(ring * 6) + hits.filter(([at]) => beat >= at && beat < at + 0.045).length : 0);
        });
      if (on)
        for (const side of [-1, 1]) {
          k.hand(side * 74, -20 + ring * 8, { rot: side * -0.35, flip: side < 0 });
          if (!hurt) k.fill(C.white, () => k.oval(side * 18 - 6 + glance * 13, -9, 3.6, 4.6));
        }
    });

    // a signal: a bit of wave that runs in on one line and, off the foil, out on another
    for (const [at, side] of hits) {
      const foil = at > 0.28;
      const head = (((((t - at) % 1) + 1.5) % 1) - 0.5) * 2500;
      const hit = [240 + side * (foil ? 42 : 66), foil ? 92 : 128];
      const bit = [];
      for (let i = 0; i <= 32; i++) {
        const s = head - i * 3.2;
        if (s > 0 && !foil) continue;
        const [dx, dy] = s < 0 ? [-side * 0.96, 0.28] : [side * 0.78, -0.62];
        const w = Math.sin(i * 0.6) * 12 * Math.sin((Math.PI * i) / 32);
        bit.push([hit[0] + dx * s - dy * w, hit[1] + dy * s + dx * w]);
      }
      if (head > -330 && head < 460 && bit.length > 1) k.neon(C.ice, 6, () => k.poly(bit, false), { glow: 10 });
      if (foil && t >= at - 0.01) k.glint(hit[0], hit[1], 38 * Math.sin(Math.PI * k.seg(t, at - 0.03, at + 0.075)));
    }
    // the words land after the hat, and fall when it is off
    const drop = k.seg(t, 0.89, 0.97);
    if (t > 0.32 && drop < 1) k.at(240, 262 + drop * drop * 80, { scale: k.back(k.seg(t, 0.32, 0.4)) }, () => k.word("I KNEW IT", 0, 0, 74, { edge: 13, glow: 20 }));
  },
});
