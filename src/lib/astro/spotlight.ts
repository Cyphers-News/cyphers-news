import { BODY_GLYPH, BODY_LABEL, type Body } from "./ephemeris";
import { SIGNS, TRANSIT_ORB, degreeInSign, orbAllowed, signOf, type Aspect, type Chart } from "./chart";
import { ASPECT_PLAIN, ASPECT_SAYS, HOUSE_AREA, HOUSE_TIP, ORD, PLANET_RUNS, PLANET_SHORT, SIGN_VIBE, SKY_STIRS, planetRead } from "./bestie";
import { ANGLE_COLOUR, BODY_COLOUR, GOLD, TONE_COLOUR, signColour } from "./colours";
import { findPatterns } from "./patterns";

/**
 * What the member is pointing at on the chart: a planet (in the chart, or in
 * today's sky for transits), the Ascendant or Midheaven, a sign, a house,
 * or an aspect line. The wheel, the placements and the aspects all share it,
 * so pointing at one lights the others.
 */
export type Focus =
  | { kind: "body"; body: Body; sky?: boolean }
  | { kind: "angle"; angle: "asc" | "mc" }
  | { kind: "sign"; sign: string }
  | { kind: "house"; n: number }
  | { kind: "aspect"; a: Body; b: Body; between?: boolean }
  | { kind: "pattern"; id: string; bodies: Body[] };

/**
 * How the member reached a focus: pointing at it (hover, keyboard) previews
 * it, picking it (a click or tap) pins it until something else is picked,
 * and letting go (a double-click) unpins it.
 */
export type How = "hover" | "pick" | "drop";
export type OnFocus = (f: Focus | null, how?: How) => void;

export const focusKey = (f: Focus | null): string =>
  !f ? "" : f.kind === "pattern" ? `p:${f.id}` : f.kind === "body" ? `b:${f.body}:${f.sky ? 1 : 0}` : f.kind === "angle" ? `g:${f.angle}` : f.kind === "sign" ? `s:${f.sign}` : f.kind === "house" ? `h:${f.n}` : `a:${f.a}:${f.b}:${f.between ? 1 : 0}`;

export const sameFocus = (a: Focus | null, b: Focus | null) => focusKey(a) === focusKey(b);

/** A link from the spotlight to something related: another planet, the sign, the house, an aspect. */
export type SpotLink = { focus: Focus; label: string; glyph: string; colour: string };

/**
 * One plain fact in the spotlight, as its own line: the planet (what), the
 * sign (how), the house (where), each in its colour with what it means.
 */
export type SpotPart = { role: string; glyph: string; name: string; colour: string; says: string; focus: Focus | null };

/** The spotlight card's content: what it is, the colours it fuses, the facts and lines that explain it, the links out. */
export type Spot = {
  glyphs: { g: string; c: string }[];
  title: string;
  sub: string;
  parts?: SpotPart[];
  lines: string[];
  tip: string | null;
  from: string;
  to: string;
  links: SpotLink[];
};

const sign = (name: string) => SIGNS.find((s) => s.name === name)!;
const TONE_WORD: Record<string, string> = { soft: "flowing", hard: "tense", neutral: "fused", minor: "awkward" };

function aspectLink(a: Aspect, between: boolean): SpotLink {
  return {
    focus: { kind: "aspect", a: a.a, b: a.b, between },
    label: `${a.type.name} ${BODY_LABEL[a.b]} · ${a.orb.toFixed(1)}°`,
    glyph: a.type.glyph,
    colour: TONE_COLOUR[a.type.tone] ?? TONE_COLOUR.neutral,
  };
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** The first word or two of a sign's vibe: "original" for Aquarius. */
const gist = (sign: string) => SIGN_VIBE[sign].split(",")[0];

/**
 * In the both-zodiacs view: where the same point falls in the sidereal
 * zodiac, and the two read together.
 */
function bothLine(trop: string, sidLon: number | undefined): string | null {
  if (sidLon === undefined) return null;
  const sid = signOf(sidLon).name;
  if (sid === trop) return `Sidereal agrees: ${trop} in both zodiacs (${degreeInSign(sidLon)}), so this one reads the same either way.`;
  return `In the sidereal (Vedic) zodiac it’s ${sid}, ${degreeInSign(sidLon)}. Read together: ${gist(trop)} on the surface, ${gist(sid)} underneath.`;
}

/** What the extra points are, said plainly. */
const POINT_NOTE: Partial<Record<Body, string>> = {
  snode: "The South Node is always exactly opposite the North Node; Vedic astrology calls it Ketu. In modern Western astrology it’s what you arrive already good at.",
  chiron: "Chiron is a small icy body (a centaur) orbiting between Saturn and Uranus, found in 1977. Reading it as the ‘wounded healer’ is a modern idea, not part of traditional astrology.",
  lilith: "Black Moon Lilith isn’t a body: it’s the Moon’s farthest point from Earth (the mean apogee). It’s a 20th-century addition, not part of traditional astrology.",
};

/**
 * Explain whatever is in focus, from the chart (and today's sky and its
 * aspects to the chart, for transits). `alt` is the same chart in the
 * sidereal zodiac, for the both-zodiacs view.
 */
export function describe(focus: Focus, chart: Chart, sky: Chart | null = null, between: Aspect[] = [], alt: Chart | null = null): Spot | null {
  if (focus.kind === "body") {
    const src = focus.sky ? sky : chart;
    const p = src?.points.find((x) => x.body === focus.body);
    if (!p) return null;
    const s = sign(p.sign.name);
    const from = BODY_COLOUR[p.body];
    const to = signColour(s.name);
    if (focus.sky) {
      const hits = between.filter((a) => a.a === p.body);
      return {
        glyphs: [{ g: BODY_GLYPH[p.body], c: from }, { g: s.glyph, c: to }],
        title: `Today’s ${BODY_LABEL[p.body]} in ${s.name}`,
        sub: `${degreeInSign(p.longitude)} ${s.name}${p.retrograde && p.body !== "node" ? " · retrograde" : ""} · in the sky now`,
        lines: [`${BODY_LABEL[p.body]} runs ${PLANET_RUNS[p.body]}. In ${s.name} right now the mood is ${SIGN_VIBE[s.name]}.`, hits.length ? `It’s touching ${hits.length} of your planets today.` : "It isn’t touching any of your planets closely today."],
        tip: null,
        from,
        to,
        links: hits.map((a) => ({ ...aspectLink(a, true), label: `${a.type.name} your ${BODY_LABEL[a.b]} · ${a.orb.toFixed(1)}°` })),
      };
    }
    const r = planetRead(p);
    const mine = chart.aspects.filter((a) => a.a === p.body || a.b === p.body);
    const both = alt ? bothLine(s.name, alt.points.find((x) => x.body === p.body)?.longitude) : null;
    const retro = p.retrograde && p.body !== "node";
    return {
      glyphs: [{ g: BODY_GLYPH[p.body], c: from }, { g: s.glyph, c: to }],
      title: `${BODY_LABEL[p.body]} in ${s.name}`,
      sub: [degreeInSign(p.longitude), `${s.element} · ${s.modality}`, `ruled by ${s.ruler}`, retro ? "retrograde" : null].filter(Boolean).join(" · "),
      parts: [
        { role: "What", glyph: BODY_GLYPH[p.body], name: BODY_LABEL[p.body], colour: from, says: cap(PLANET_RUNS[p.body]), focus: null },
        { role: "How", glyph: s.glyph, name: s.name, colour: to, says: r.signLine ?? `It comes out ${SIGN_VIBE[s.name]}.`, focus: { kind: "sign", sign: s.name } },
        ...(p.house ? [{ role: "Where", glyph: "", name: `${ORD[p.house - 1]} house`, colour: "#f6ffee", says: cap(HOUSE_AREA[p.house - 1]), focus: { kind: "house", n: p.house } as Focus }] : []),
      ],
      lines: [retro ? "Retrograde: this one works inward first, so you figure it out your own way." : null, POINT_NOTE[p.body] ?? null, both].filter((x): x is string => !!x),
      tip: r.tip,
      from,
      to,
      links: [
        ...mine.map((a) => {
          const other = a.a === p.body ? a.b : a.a;
          return { focus: { kind: "aspect", a: a.a, b: a.b } as Focus, label: `${a.type.name} ${BODY_LABEL[other]} · ${a.orb.toFixed(1)}°`, glyph: a.type.glyph, colour: TONE_COLOUR[a.type.tone] ?? TONE_COLOUR.neutral };
        }),
      ],
    };
  }

  if (focus.kind === "angle") {
    const lon = focus.angle === "asc" ? chart.ascendant : chart.midheaven;
    if (lon === null) return null;
    const s = signOf(lon);
    const asc = focus.angle === "asc";
    return {
      glyphs: [{ g: asc ? "AC" : "MC", c: ANGLE_COLOUR }, { g: s.glyph, c: signColour(s.name) }],
      title: `${asc ? "Ascendant" : "Midheaven"} in ${s.name}`,
      sub: `${degreeInSign(lon)} ${s.name} · ${s.element} · ${s.modality}`,
      parts: [
        { role: "What", glyph: asc ? "AC" : "MC", name: asc ? "Ascendant" : "Midheaven", colour: ANGLE_COLOUR, says: asc ? "How you come across: your style, your body, the first impression." : "Your public direction: career, reputation, what you’re seen working towards.", focus: null },
        { role: "How", glyph: s.glyph, name: s.name, colour: signColour(s.name), says: `${cap(SIGN_VIBE[s.name])}.`, focus: { kind: "sign", sign: s.name } },
      ],
      lines: [
        asc ? "The sign rising over the eastern horizon the moment you were born." : "The highest point of the zodiac overhead the moment you were born.",
        ...(alt ? [bothLine(s.name, (asc ? alt.ascendant : alt.midheaven) ?? undefined)].filter((x): x is string => !!x) : []),
      ],
      tip: asc ? HOUSE_TIP[0] : HOUSE_TIP[9],
      from: ANGLE_COLOUR,
      to: signColour(s.name),
      links: [],
    };
  }

  if (focus.kind === "sign") {
    const s = sign(focus.sign);
    const c = signColour(s.name);
    const inside = chart.points.filter((p) => p.sign.name === s.name);
    const houseN = chart.cusps ? chart.cusps.findIndex((cusp) => signOf(cusp).name === s.name) : -1;
    const rising = chart.ascendant !== null && signOf(chart.ascendant).name === s.name;
    return {
      glyphs: [{ g: s.glyph, c }],
      title: s.name,
      sub: `${s.element} · ${s.modality} · ruled by ${s.ruler}`,
      lines: [
        `The vibe: ${SIGN_VIBE[s.name]}.`,
        inside.length ? `In your chart: ${inside.map((p) => BODY_LABEL[p.body]).join(", ")}${rising ? ", and your Ascendant" : ""}.` : rising ? "Your Ascendant is in this sign." : "None of your planets sit here, so it plays a quieter part.",
        ...(houseN >= 0 ? [`It sits on your ${ORD[houseN]} house: ${HOUSE_AREA[houseN]}.`] : []),
      ],
      tip: null,
      from: c,
      to: c,
      links: inside.map((p) => ({ focus: { kind: "body", body: p.body } as Focus, label: BODY_LABEL[p.body], glyph: BODY_GLYPH[p.body], colour: BODY_COLOUR[p.body] })),
    };
  }

  if (focus.kind === "house") {
    if (!chart.cusps) return null;
    const i = focus.n - 1;
    const s = signOf(chart.cusps[i]);
    const inside = chart.points.filter((p) => p.house === focus.n);
    return {
      glyphs: [{ g: s.glyph, c: signColour(s.name) }],
      title: `${ORD[i]} house`,
      sub: `${s.name} on the door · ${inside.length ? `${inside.length} planet${inside.length > 1 ? "s" : ""} inside` : "a quiet house"}`,
      lines: [`This house is ${HOUSE_AREA[i]}.`, inside.length ? `${inside.map((p) => BODY_LABEL[p.body]).join(" and ")} live${inside.length === 1 ? "s" : ""} here, so it’s a big theme for you.` : `No planets, so it runs on ${s.name} autopilot: ${SIGN_VIBE[s.name].split(",")[0]}.`],
      tip: HOUSE_TIP[i],
      from: "#f6ffee",
      to: signColour(s.name),
      links: inside.map((p) => ({ focus: { kind: "body", body: p.body } as Focus, label: BODY_LABEL[p.body], glyph: BODY_GLYPH[p.body], colour: BODY_COLOUR[p.body] })),
    };
  }

  if (focus.kind === "pattern") {
    const pat = findPatterns(chart).find((x) => x.id === focus.id);
    if (!pat) return null;
    return {
      glyphs: [{ g: "✦", c: GOLD }, ...pat.bodies.map((b) => ({ g: BODY_GLYPH[b], c: BODY_COLOUR[b] }))],
      title: `${pat.name}${pat.sign ? ` in ${pat.sign}` : ""}`,
      sub: `${pat.nick} · ${pat.bodies.length} planets`,
      parts: pat.bodies.map((b) => {
        const p = chart.points.find((x) => x.body === b)!;
        return { role: pat.apex === b ? "Apex" : "Part", glyph: BODY_GLYPH[b], name: `${BODY_LABEL[b]} in ${p.sign.name}`, colour: BODY_COLOUR[b], says: cap(PLANET_RUNS[b]), focus: { kind: "body", body: b } as Focus };
      }),
      lines: [pat.says, "Pattern names like this are modern astrology, not traditional."],
      tip: null,
      from: GOLD,
      to: GOLD,
      links: [],
    };
  }

  // an aspect: in the chart, or from today's sky to the chart
  const list = focus.between ? between : chart.aspects;
  const a = list.find((x) => x.a === focus.a && x.b === focus.b);
  if (!a) return null;
  const tone = TONE_COLOUR[a.type.tone] ?? TONE_COLOUR.neutral;
  const nameA = focus.between ? `Today’s ${BODY_LABEL[a.a]}` : BODY_LABEL[a.a];
  const nameB = focus.between ? `your ${BODY_LABEL[a.b]}` : BODY_LABEL[a.b];
  // laconic and plain: the two planets in a phrase each, the angle, one "so", how tight, one thing to try
  const plain = ASPECT_PLAIN[a.type.name];
  const and = plain?.and ?? ASPECT_SAYS[a.type.name] ?? "work together";
  const so = focus.between ? `In astrology, for now: today’s ${BODY_LABEL[a.a]} and ${PLANET_SHORT[a.b]} ${and}.` : `In astrology: ${PLANET_SHORT[a.a]} and ${PLANET_SHORT[a.b]} ${and}.`;
  // how close to exact, against the orb this pair is actually allowed (slow points and transits are held tighter)
  const share = a.orb / (orbAllowed(a.type, a.a, a.b, focus.between ? TRANSIT_ORB : 1) || 1);
  const tight = share <= 0.25 ? "very tight, which astrology reads as strong" : share <= 0.6 ? "close, which astrology reads as a clear link" : "wide, which astrology reads as a softer, background link";
  return {
    glyphs: [
      { g: BODY_GLYPH[a.a], c: BODY_COLOUR[a.a] },
      { g: a.type.glyph, c: tone },
      { g: BODY_GLYPH[a.b], c: BODY_COLOUR[a.b] },
    ],
    title: `${nameA} ${a.type.name.toLowerCase()} ${nameB}`,
    sub: `${a.type.angle}° apart · ${TONE_WORD[a.type.tone] ?? "linked"}`,
    parts: [
      { role: focus.between ? "In the sky" : "What", glyph: BODY_GLYPH[a.a], name: BODY_LABEL[a.a], colour: BODY_COLOUR[a.a], says: focus.between ? `Today it stirs ${SKY_STIRS[a.a]}.` : `${cap(PLANET_RUNS[a.a])}.`, focus: { kind: "body", body: a.a, sky: focus.between } },
      { role: "How", glyph: a.type.glyph, name: a.type.name, colour: tone, says: plain?.means ?? `They ${and}.`, focus: null },
      { role: focus.between ? "In you" : "With", glyph: BODY_GLYPH[a.b], name: BODY_LABEL[a.b], colour: BODY_COLOUR[a.b], says: `${cap(PLANET_RUNS[a.b])}.`, focus: { kind: "body", body: a.b } },
    ],
    lines: [so, `${a.orb.toFixed(1)}° from exact, ${tight}.`, ...(focus.between ? [["uranus", "neptune", "pluto", "node"].includes(a.a) ? `A slow transit: today’s ${BODY_LABEL[a.a]} moves slowly, so this one can stay for months.` : `A passing transit: it fades as today’s ${BODY_LABEL[a.a]} moves on.`] : [])],
    tip: plain?.tip ?? null,
    from: BODY_COLOUR[a.a],
    to: BODY_COLOUR[a.b],
    links: [],
  };
}
