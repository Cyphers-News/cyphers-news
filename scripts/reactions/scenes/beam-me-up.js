/* He thumbs a lift, and a saucer stops for him. Up he goes, waving, and off. Next one, please. */
scene("beam-me-up", {
  says: "Beam me up",
  seconds: 2.9,
  still: 0.43,
  draw(k, t) {
    const { C, c } = k;
    const X = 338;
    // while he floats he moves on every second frame: half the weight, and nobody sees it
    const beat = t > 0.33 && t < 0.55 ? Math.floor(t * 29 + 0.01) / 29 : t;
    const come = k.seg(t, 0.03, 0.15);
    const leave = k.seg(t, 0.87, 0.96);
    const open = k.back(k.seg(t, 0.17, 0.22), 2.6) * (1 - k.io(k.seg(t, 0.66, 0.71)));
    const suck = k.in(k.seg(t, 0.55, 0.665));
    const gulp = t > 0.655 ? 1 - k.spring(k.seg(t, 0.655, 0.78)) : 0;
    const near = k.back(k.seg(t, 0.7, 0.78));
    const wave = k.wave(beat, 9);

    k.backdrop(0.4, { x: X, y: 130, rain: 0.35 });
    if (open > 0.03) {
      // the beam, and the rings that go up it
      const top = 28 * open;
      const foot = 122 * open;
      const g = c.createLinearGradient(0, 66, 0, 300);
      g.addColorStop(0, "rgba(220,255,192,.8)");
      g.addColorStop(0.45, "rgba(162,255,87,.36)");
      g.addColorStop(1, "rgba(162,255,87,.16)");
      k.fill(g, () => k.poly([[X - top, 66], [X + top, 66], [X + foot, 310], [X - foot, 310]]));
      for (let i = 0; i < 3; i++) {
        const up = (beat * 5 + i / 3) % 1;
        const w = k.mix(foot, top, up);
        k.at(X, k.mix(310, 76, up), { alpha: Math.sin(Math.PI * up) * 0.6 }, () => k.line(C.pale, 3.4, () => k.oval(0, 0, w, w * 0.17)));
      }
    }

    // the one who goes, and at the end the next one
    const rise = k.seg(t, 0.22, 0.34);
    const next = k.seg(t, 0.9, 0.99);
    const waits = rise === 0 || next > 0;
    if (waits || suck < 1) {
      const s = waits ? 0.92 : k.mix(k.mix(0.92, 0.78, k.io(rise)), 0.1, suck);
      const x = X + (waits ? 0 : k.wave(beat, 4) * 6 * (1 - suck));
      const crouch = k.hump(t, 0.18, 0.205, 0.215, 0.24) * 0.2;
      const y = (waits ? (next > 0 ? k.mix(400, 212, k.back(next)) : 212) : k.mix(k.mix(212, 152, k.back(rise, 2.6)) + k.wave(beat, 5) * 3, 72, suck)) + crouch * 100;
      const tilt = waits ? 0 : k.wave(beat, 4, 0.1) * 0.13 * (1 - suck);
      const squash = waits ? (next > 0 ? (k.spring(next) - 1) * 0.12 : crouch) : crouch - suck * 0.4 - Math.sin(Math.PI * rise) * 0.16;
      const awe = t > 0.12 && t < 0.22;
      // where his hands are: a thumb out for whoever passes, both up, and then he waves with one
      const joy = k.back(k.seg(t, 0.15, 0.19)) * (next > 0 ? 0 : 1);
      const lift = Math.abs(k.wave(t, 5)) * 9;
      const left = joy > 0 ? [k.mix(-90, -84, joy), k.mix(32, waits ? 4 : 44, joy)] : [-90, 32 - lift];
      const right = [86 + (waits ? 0 : wave * 13), waits ? 4 : -34];
      k.at(x, y, { scale: s, rot: tilt, sx: 1 + squash * 0.5, sy: 1 - squash }, () => {
        for (const [side, [hx, hy]] of [[-1, left], [1, right]]) {
          if (side > 0 && joy <= 0) continue;
          const sleeve = () => { c.moveTo(side * 44, 78); c.quadraticCurveTo(side * 84, 78, hx, hy + 10); };
          k.neon(C.lime, 29, sleeve, { core: false, glow: 7 });
          k.line("#0f3019", 22, sleeve);
        }
        // his coat, all in one piece, with a hem that flaps: there are no legs under it. On the ground nobody is to see that
        const hem = waits ? 160 : 118;
        const coat = () => {
          c.moveTo(-74, hem);
          c.lineTo(-74, 118);
          c.bezierCurveTo(-74, 66, -52, 44, 0, 44);
          c.bezierCurveTo(52, 44, 74, 66, 74, 118);
          c.lineTo(74, hem);
          for (let i = 0; i < 4; i++) c.quadraticCurveTo(55.5 - i * 37, hem + 20 + k.wave(beat, 6, i * 0.3) * 8, 37 - i * 37, hem);
          c.closePath();
        };
        k.neon(C.lime, 3.4, coat);
        k.fill("#0c2814", coat);
        k.neon(C.lime, 3.4, coat, { glow: 0 });
        k.line("rgba(162,255,87,.5)", 2.4, () => { for (const side of [-1, 1]) { c.moveTo(side * 9, 60); c.lineTo(side * 12, 86); } });
      });
      k.decoder(x, y, s, {
        body: false,
        eyes: !waits ? "happy" : awe ? "wide" : "open",
        look: waits ? [next > 0 ? -0.7 : come * 0.7 - 0.7, -0.9] : [0, 0],
        mouth: !waits ? "grin" : awe ? "o" : "smile",
        tilt,
        squash,
        hands: joy > 0 ? [{ x: left[0], y: left[1], rot: waits ? -0.2 : -1, size: 1.15 }, { x: right[0], y: right[1], rot: 0.15 + wave * 0.5, flip: true, size: 1.15 }] : [],
      });
      if (joy <= 0)
        k.at(x, y, { scale: s * 1.25, sx: 1 + squash * 0.5, sy: 1 - squash }, () => {
          const fist = () => {
            c.moveTo(-86, 22 - lift * 0.8);
            c.arcTo(-86, -2 - lift, -78, -2 - lift, 6);
            c.arcTo(-70, -2 - lift, -70, 16 - lift, 6);
            c.lineTo(-70, 14 - lift);
            c.arcTo(-56, 14 - lift, -56, 40 - lift, 8);
            c.arcTo(-56, 40 - lift, -90, 40 - lift, 8);
            c.arcTo(-90, 40 - lift, -90, 14 - lift, 10);
            c.closePath();
          };
          k.fill("#14401f", fist);
          k.neon(C.lime, 3, fist, { glow: 9 });
        });
    }

    // the saucer. With him in it, it dips to you before it goes
    const ship = {
      x: X - (1 - k.back(come, 1.2)) * 480 + leave ** 2 * 330 - Math.sin(Math.PI * leave) * 20,
      y: 54 + k.wave(beat, 3) * 2 - gulp * 12 + near * 50 - leave ** 2 * 120,
      rot: (1 - come) * 0.25 - Math.sin(Math.PI * k.seg(t, 0.1, 0.23)) * 0.17 + near * (1 - leave) * k.wave(t, 9) * 0.03 - leave * 0.35,
    };
    if (come > 0 && leave < 1)
      k.at(ship.x, ship.y, { rot: ship.rot, scale: 0.88 + near * 0.36, sx: 1 + gulp * 0.16 + leave * 0.2, sy: 1 - gulp * 0.24 - leave * 0.1 }, () => {
        const high = -70 - near * 24;
        const dome = () => { c.moveTo(-46, -4); c.bezierCurveTo(-46, high, 46, high, 46, -4); };
        const glass = c.createLinearGradient(-30, -58, 20, 0);
        glass.addColorStop(0, "#5a97a6");
        glass.addColorStop(0.7, "#12302c");
        k.fill(glass, dome);
        if (near > 0) {
          c.save();
          c.beginPath();
          dome();
          c.clip();
          k.decoder(0, 14 - near * 57, 0.54, { eyes: "happy", mouth: "grin", tilt: k.wave(t, 9) * 0.1, body: false });
          c.restore();
        }
        k.neon(C.ice, 3.6, dome);
        const hull = c.createLinearGradient(0, -20, 0, 22);
        hull.addColorStop(0, "#a9bdb0");
        hull.addColorStop(0.5, "#3f5f4d");
        hull.addColorStop(1, "#0d2416");
        k.fill(hull, () => k.oval(0, 0, 100, 22), { glow: 14, light: C.ice });
        k.neon(C.ice, 3.6, () => k.oval(0, 0, 100, 22));
        k.fill(open > 0 ? C.pale : "#0d2416", () => k.oval(0, 16, 29, 5), { glow: open > 0 ? 18 : 0 });
        for (let i = -2; i < 3; i++) k.fill((i + 9 + Math.floor(t * 20)) % 3 ? "#5f8f3f" : C.gold, () => k.oval(i * 36, 3 - Math.abs(i) * 2.4, 7, 5), { glow: 8, light: C.lime });
      });

    // the corners go dark before the words do. UP goes up with him
    k.finish();
    k.finish = () => {};
    const hop = k.back(k.seg(t, 0.22, 0.3), 2) * (1 - k.bounce(k.seg(t, 0.66, 0.8)));
    const o = { align: "left", edge: 13, glow: 20 };
    k.word("BEAM", 20, 120, 100, o);
    k.word("ME", 20, 214, 92, o);
    k.word("UP", 20 + k.wide("ME ", 92), 214 - hop * 15, 92, o);
  },
});
