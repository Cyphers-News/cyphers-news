/* The word hums along, all innocence, with a halo. NOT A lands on it and the halo flies. The question mark just saves itself, gets the halo on its head, and that is too much. Its dot stays as a full stop. */
scene("not-a-coincidence", {
  says: "Not a coincidence",
  seconds: 2.8,
  still: 0.72,
  draw(k, t) {
    const { C, c } = k;
    const hit = 0.25;
    const caught = 0.46;
    const stop = 0.63;
    const after = t >= hit && t < 0.9;
    const [dx, dy] = k.shake(k.seg(t, hit, hit + 0.14), 15);
    const [ex, ey] = k.shake(k.seg(t, stop, stop + 0.08), 5);
    c.translate(dx + ex, dy + ey);
    k.backdrop(0.4, { light: "#103a1b", y: 190, rain: 0.45 });

    // how far the word is pushed down, and how flat it is
    const press = after ? k.spring(k.seg(t, hit, hit + 0.22)) : 1 - k.back(k.seg(t < hit ? t + 1 : t, 0.91, 1.04));
    // and once more, for whoever was not listening
    const again = 0.79;
    const jolt = !after ? 0 : t < again ? 1 - k.spring(k.seg(t, hit, hit + 0.17)) : 0.45 * (1 - k.spring(k.seg(t, again, again + 0.07)));
    const duck = t < hit ? k.io(k.seg(t, 0.16, 0.22)) : 0;
    const calm = t < hit ? 1 - duck : k.seg(t, 0.95, 1);
    const base = k.mix(214, 256, press);
    const tall = 1 - 0.14 * duck - 0.5 * jolt;
    const size = 85;
    const word = "COINCIDENCE";
    [...word].forEach((letter, i) =>
      k.at(31 + k.wide(word.slice(0, i), size), base - 9 * calm * Math.max(0, k.wave(t, 5, -i * 0.1)), { sy: tall }, () => k.word(letter, 0, -size * 0.35, size, { align: "left", fill: after ? C.white : C.pale, glow: 13 })));

    // what lands on it all
    const rest = base - size * 0.7 * tall - 17;
    const crouch = k.io(k.seg(t, 0.86, 0.9));
    const foot = t < hit ? k.mix(-20, rest, k.in(k.seg(t, 0.18, hit))) : k.mix(rest + 6 * crouch, -40, k.in(k.seg(t, 0.9, 0.98)));

    const fast = t < hit || t > 0.91 ? 0.16 : -0.1 * crouch;
    const nod = 7 * Math.sin(Math.PI * k.seg(t, stop, stop + 0.07)) + 20 * Math.sin(Math.PI * k.seg(t, 0.735, again));
    if (t > 0.17 && t < 0.98) k.at(207, foot - nod, { rot: -0.02 + 0.08 * jolt, sx: 1 + jolt * 0.12 - fast * 0.4, sy: 1 - jolt * 0.24 + fast }, () => {
      for (let i = 9; i > 0; i--) k.word("NOT A", 0, -68 + i, 194, { fill: "#8c1830", glow: 0, edge: i === 9 ? 14 : 0 });
      k.word("NOT A", 0, -68, 194, { fill: t >= hit && t < hit + 0.03 ? C.white : C.red, light: C.red, glow: 9 });
    });
    for (const side of [-1, 1]) k.burst(k.seg(t, hit, hit + 0.22), 212 + side * 176, rest + 8, { n: 11, reach: 110, aim: -Math.PI / 2 + side * 1.1, spread: 1.4, colors: [C.steel, C.pale], size: 5, fall: 110, seed: side + 4 });

    // half -1 is the back of the ring, 1 is the front
    const halo = (r, flat, half, calm) => {
      const ring = () => c.ellipse(0, 0, r, r * flat, 0, half < 0 ? Math.PI : 0, half > 0 ? Math.PI : k.TAU);
      // a dark edge in place of the glow while it may lie over red: gold light on red turns orange
      if (!calm) k.line(C.ink, 15 + r * 0.08, ring, { cap: "butt" });
      k.neon(C.gold, 5 + r * 0.08, ring, { glow: calm ? 13 : 0, core: false });
      k.line("#fffbd0", 4, ring);
    };

    // the question mark in two parts: the hook, on its foot, and the dot
    const q = 132;
    const x = 422;
    const part = (from, to) => {
      c.beginPath();
      c.rect(-60, from * q, 120, (to - from) * q);
      c.clip();
      k.word("?", 0, -q * 0.35, q, { fill: C.lime, glow: 12, spacing: 0 });
    };
    const tip = k.seg(t, hit, 0.43);
    const over = k.in(k.seg(t, 0.505, stop));
    // it nearly goes, it saves itself, and then it goes
    const lean = after ? 0.72 * k.hump(tip, 0, 0.2, 0.3, 0.62) - 0.1 * Math.sin(Math.PI * k.seg(tip, 0.55, 0.9)) + 2.9 * over : 0.17 * calm * k.wave(t, 5);
    const drop = after ? 260 * over - 34 * Math.sin(Math.PI * k.clamp(tip * 3)) : t > 0.9 ? -330 * (1 - k.in(k.seg(t, 0.9, 0.99))) : 0;
    const land = t < 0.1 ? 0.3 * (1 - k.spring(k.seg(t, 0, 0.1))) : t > caught ? 0.3 * (1 - k.spring(k.seg(t, caught, caught + 0.08))) : 0;
    const worn = t >= caught && t < 0.9;
    if (t < stop || t > 0.9) k.at(x + 26 * over, base - q * 0.17 + drop, { rot: lean, sy: 1 + 0.12 * duck - land, sx: 1 + land * 0.5 }, () => {
      if (worn) k.at(0, -q * 0.5, { rot: 0.14 }, () => halo(42, 0.3, -1));
      k.at(0, q * 0.17, {}, () => part(-0.8, -0.14));
      if (worn) k.at(0, -q * 0.5, { rot: 0.14 }, () => halo(42, 0.3, 1));
    });
    const boing = after && t > stop ? 1.5 * (1 - k.spring(k.seg(t, stop, stop + 0.15))) : 0;
    k.at(x, base - 8 - 20 * Math.sin(Math.PI * k.seg(t, hit, hit + 0.12)) - 12 * Math.sin(Math.PI * k.seg(t, again, again + 0.07)), { scale: 1 + boing }, () => k.at(0, 8, {}, () => part(-0.15, 0.1)));
    k.burst(k.seg(t, stop, stop + 0.17), x, base - 8, { n: 12, reach: 56, size: 3, fall: 10 });

    // the halo floats, is hit, and comes down on the wrong head
    const fly = t > 0.9 ? 0 : k.seg(t, 0.236, caught);
    if (!worn) k.at(k.mix(205, x + 2, fly), k.mix(92, base - q * 0.67, fly) - 820 * fly * (1 - fly) + 4 * calm * k.wave(t, 5) - (fly ? 0 : 170 * (1 - k.back(k.seg(t < 0.5 ? t + 1 : t, 0.965, 1.05), 1.5))), { rot: -0.05 + (k.TAU + 0.19) * fly }, () => halo(k.mix(74, 42, fly), 0.27 + 0.6 * Math.sin(fly * k.TAU) ** 2, 0, !fly));
  },
});
