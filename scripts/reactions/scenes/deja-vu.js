/* A black cat walks along a wall: déjà vu. The picture slips. A black cat walks along a wall: déjà vu. Only the second time he knows it. */
scene("deja-vu", {
  says: "Deja vu",
  seconds: 2.6,
  still: 0.75,
  draw(k, t) {
    const { C, c } = k;
    const black = "#040a05";
    const floor = 214;

    // the cat, on its way to the right, its paws on 0. Every part is laid twice: for the light round it, then for the black of it
    const cat = (x, y, p) => {
      const paw = (from) => {
        const a = (p * 2.5 + from) % 1;
        const up = k.seg(a, 0.6, 1);
        return [a < 0.6 ? 27 - 90 * a : -27 + 54 * k.io(up), -15 * Math.sin(Math.PI * up)];
      };
      const leg = (hip, from, hind) => {
        const [px, py] = paw(from);
        const knee = hip + px * 0.5 + (hind ? py * 0.4 - 8 : 3 - py * 0.6);
        return [12, () => k.poly([[hip, -46], [knee, -24 + py * 0.5], [hip + px, py - 6], [hip + px + 8, py - 6]], false)];
      };
      const lay = (parts, light, glow) => {
        for (const [w, path] of parts) k.neon(light, w + 7, path, { glow, core: false });
        for (const [w, path] of parts) {
          if (w) k.line(black, w, path);
          else k.fill(black, path);
        }
      };
      const swing = Math.sin(p * 2.5 * k.TAU) * 9;
      k.at(x, y, { scale: 0.95 }, () => {
        lay([leg(-46, 0.5, true), leg(42, 0.75, false)], "#3f8f3a", 4);
        c.translate(0, Math.sin(p * 5 * k.TAU) * 1.6);
        lay([
          [10, () => { c.moveTo(-60, -60); c.bezierCurveTo(-98, -58, -106, -88, -90 + swing * 0.4, -106); c.bezierCurveTo(-84 + swing * 0.6, -116, -74 + swing, -120, -68 + swing, -112); }],
          leg(-50, 0, true),
          leg(38, 0.25, false),
          [0, () => { c.moveTo(-66, -56); c.bezierCurveTo(-64, -80, -26, -76, 8, -75); c.bezierCurveTo(30, -74, 48, -80, 56, -66); c.bezierCurveTo(62, -50, 54, -34, 38, -34); c.bezierCurveTo(12, -34, -18, -42, -32, -32); c.bezierCurveTo(-52, -20, -70, -34, -66, -56); }],
          [26, () => k.poly([[44, -62], [66, -80]], false)],
          [0, () => k.oval(72, -88, 23, 19.5)],
          [0, () => k.poly([[52, -94], [51, -122], [70, -105]])],
          [0, () => k.poly([[75, -105], [94, -122], [93, -94]])],
        ], C.lime, 10);
        // it blinks, at the same place both times
        for (const eye of [63, 82]) k.at(eye, -89, { sy: Math.max(0.12, 1 - k.hump(p, 0.44, 0.47, 0.5, 0.53)) }, () => {
          k.fill(C.gold, () => k.oval(0, 0, 6, 7), { glow: 8, light: C.lime });
          k.fill(black, () => k.oval(0, 0, 1.8, 6));
        });
        k.fill(C.lime, () => k.poly([[69, -79], [76, -79], [72.5, -75.5]]));
      });
    };

    // the corners go dark before the word does, and they slip with the rest
    const corners = k.finish;
    k.finish = () => {};
    // the whole picture at one moment of the first time round, or of the second
    const show = (at) => {
      const again = at >= 0.5;
      const p = (at * 2) % 1;
      const x = k.mix(66, 382, p);
      k.backdrop(0.4, { y: 100, rain: 0.3 });
      // someone looks on. The second time he knows it, and leans over to you
      const know = again ? k.seg(p, 0.2, 0.3) : 0;
      const you = again ? k.io(k.seg(p, 0.5, 0.58)) : 0;
      k.decoder(240, 60 - k.back(know, 3) * 8 + k.back(you) * 6, 1.42 + k.back(you) * 0.08, {
        rim: "#3d8a3a",
        eyes: know > 0 ? "wide" : "open",
        look: [k.clamp((x - 180) / 140, -1, 1) * (1 - you), 0.35 * (1 - you)],
        blink: again ? k.hump(p, 0.53, 0.56, 0.57, 0.61) + k.hump(p, 0.68, 0.71, 0.72, 0.76) : k.hump(p, 0.62, 0.66, 0.67, 0.72),
        tilt: you * -0.06,
      });
      // the wall
      k.fill("#081a0e", () => k.box(-60, floor, 600, 120));
      k.line("rgba(79,168,67,.26)", 2, () => {
        for (let row = 0; row < 3; row++) {
          k.poly([[-60, floor + 32 + row * 30], [540, floor + 32 + row * 30]], false);
          for (let i = 0; i < 7; i++) k.poly([[i * 84 - (row % 2) * 42, floor + 4 + row * 30], [i * 84 - (row % 2) * 42, floor + 32 + row * 30]], false);
        }
      });
      k.line("#4fa843", 5, () => k.poly([[-60, floor + 1], [540, floor + 1]], false));
      cat(x, floor - 2, p);
      corners();
      if (p > 0.06) k.at(240, 262, { scale: k.back(k.seg(p, 0.06, 0.18), 2.6) }, () => k.word("DÉJÀ VU", 0, 0, 86, { edge: 14, glow: 20 }));
    };

    // it slips where the second time begins, and again where the first one does: three pictures, each held for two frames
    const frames = 52;
    const now = (t + 4 / frames) % 1;
    const near = Math.round((((now + 0.25) % 0.5) - 0.25) * frames);
    if (near < -3 || near > 2) return show(now);
    const step = Math.floor((near + 3) / 2);
    const held = now - ((near + 3) % 2) / frames;
    const slip = [[14, -22, 10], [46, -70, 58], [-24, 34, -30]][step];
    [[-10, 96], [96, 172], [172, 310]].forEach(([top, bottom], i) => {
      for (const wrap of [0, -Math.sign(slip[i]) * k.W]) {
        c.save();
        c.beginPath();
        c.rect(0, top, k.W, bottom - top);
        c.clip();
        c.translate(slip[i] + wrap, 0);
        // the middle of it is there first
        show((held + (step === 1 && i === 1 ? 2 / frames : 0) + 1) % 1);
        c.restore();
      }
      k.line(C.ice, 2, () => k.poly([[0, bottom], [k.W, bottom]], false));
    });
  },
});
