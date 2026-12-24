import type { Birth } from "@/components/astro/birth-store";
import { aspectsBetween, signOf, type Chart, type ChartPoint, type HouseSystem, type Zodiac } from "@/lib/astro/chart";
import { chartFor } from "@/lib/astro/from-birth";
import { BODY_LABEL } from "@/lib/astro/ephemeris";
import { SIGN_TEXT, elementPair, lifePathPair } from "@/lib/astro/text";
import { HOUSE_AREA, HOUSE_TIP, PLANET_SHORT } from "@/lib/astro/bestie";
import { FIFTH, JUPITER_WORK, MARS_LOVE, MARS_WORK, MC_WORK, MOON_LOVE, NUM_LOVE, NUM_WORK, PY_LOVE_BESTIE, PY_WORK_BESTIE, SATURN_WORK, SEVENTH, SIGN_HOW, VENUS_LOVE, venusMars } from "@/lib/astro/bestie-topics";
import { MEANING, PERSONAL_YEAR, dateNumbers, nameNumbers } from "@/lib/numerology/core";
import {
  MONTHS, fmtDate, houseLine, nameNumberLine, nameNums, occupants, ordinal, personName, plainYear, point, returnsAhead, roleText, slowPlanetsNow, solarReturn, transitScan, where,
  type Report, type Section,
} from "./common";

const noTime = "Add a birth time and place on the form to unlock the houses and the Ascendant.";

export function yearAhead(b: Birth, today: Date): Report | null {
  const chart = chartFor(b);
  const dn = dateNumbers(b.date, today);
  if (!chart || !dn) return null;
  const name = personName(b, "you");
  const sections: Section[] = [];
  const py = dn.personalYear;
  sections.push({
    heading: `Personal year ${py}: ${MEANING[py].title}`,
    paragraphs: [PERSONAL_YEAR[py], `The personal year turns on your birthday, so the number changes then, not in January. Right now it is month ${dn.personalMonth} (${MEANING[dn.personalMonth].title.toLowerCase()}) and day ${dn.personalDay}.`],
  });
  const rows: string[][] = [];
  let lastYear = py;
  for (let i = 0; i < 12; i++) {
    const d = new Date(today.getFullYear(), today.getMonth() + i, 15);
    const n = dateNumbers(b.date, d)!;
    rows.push([`${MONTHS[d.getMonth()]} ${d.getFullYear()}`, String(n.personalMonth), MEANING[n.personalMonth].title, n.personalYear !== lastYear ? `personal year turns to ${n.personalYear}` : ""]);
    lastYear = n.personalYear;
  }
  sections.push({ heading: "Month by month", table: { head: ["Month", "Personal month", "Theme", ""], rows } });
  const sr = solarReturn(chart, today);
  sections.push({
    heading: "Solar return",
    paragraphs: [`The Sun comes back to its natal degree (${ordinal(Math.floor(point(chart, "sun").longitude % 30) + 1)} degree of ${point(chart, "sun").sign.name}) on ${fmtDate(sr)} at about ${sr.toISOString().slice(11, 16)} UTC. The year that begins there is yours; the days around it are good for setting intentions and bad for big decisions.`],
  });
  const ret = returnsAhead(chart, today);
  const scan = transitScan(chart, today, 12);
  sections.push({
    heading: "The slow planets",
    paragraphs: [...slowPlanetsNow(chart, today), ...ret],
    bullets: scan.flatMap((m) => m.lines.map((l) => `${m.label}: ${l}`)),
  });
  if (!chart.cusps) sections.push({ heading: "Houses", paragraphs: [noTime] });
  return { kind: "year-ahead", title: `The year ahead for ${name}`, subtitle: `From ${fmtDate(today)}, by number and by transit`, sections };
}

/*
 * Love and Career are read in the bestie voice of the chart Reading
 * (lib/astro/bestie.ts, lib/astro/bestie-topics.ts): to you, warm, short and
 * practical, and always as what astrology or numerology reads into the chart,
 * never as fact. Their shape (sections, headings, the report's kind and
 * title) is unchanged: saved readings and the topic pages depend on it.
 */

const NO_TIME_LOVE = "No birth time yet, so no houses. Add the time and place on the form and this part fills in: who you’re drawn to and how you date.";
const NO_TIME_WORK = "No birth time yet, so no Midheaven or houses. Add the time and place on the form to see your public direction and where you shine at work.";
const RETRO = " It’s retrograde, which astrology reads as working inward first: you figure this part out your own way.";

/** "Your Venus is in Libra, in your 7th house (partners, marriage and one-to-one deals)." */
function yourPoint(p: ChartPoint): string {
  return `Your ${BODY_LABEL[p.body]} is in ${p.sign.name}${p.house ? `, in your ${ordinal(p.house)} house (${HOUSE_AREA[p.house - 1]})` : ""}.`;
}
const retroNote = (p: ChartPoint) => (p.retrograde && p.body !== "node" ? RETRO : "");

/** The planets in the given houses, said the bestie way. */
function residents(chart: Chart, houses: number[]): string[] {
  if (!chart.cusps) return [];
  return chart.points
    .filter((p) => p.house !== null && houses.includes(p.house))
    .map((p) => `${BODY_LABEL[p.body]} in ${p.sign.name}, ${ordinal(p.house!)} house: astrology reads ${PLANET_SHORT[p.body]} as a big part of ${HOUSE_AREA[p.house! - 1]} for you.`);
}

const signAt = (lon: number) => signOf(lon).name;
const lowerFirst = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
const title = (n: number) => MEANING[n]?.title.toLowerCase() ?? `number ${n}`;

export function loveReport(b: Birth, today: Date, houses: HouseSystem = "whole"): Report | null {
  const chart = chartFor(b, "tropical", houses);
  const dn = dateNumbers(b.date, today);
  if (!chart || !dn) return null;
  const name = personName(b, "you");
  const venus = point(chart, "venus"), mars = point(chart, "mars"), moon = point(chart, "moon");
  const nn = nameNums(b);
  // without a birth time the Moon can sit in either of two signs on the day
  const moonUnsure = chart.moonRange && Math.floor(chart.moonRange[0] / 30) !== Math.floor(chart.moonRange[1] / 30);
  const moonLine = moonUnsure
    ? `Your Moon is in ${signAt(chart.moonRange![0])} or ${signAt(chart.moonRange![1])}: it changed sign on your birthday, so add your birth time to pin it. ${[signAt(chart.moonRange![0]), signAt(chart.moonRange![1])].map((s) => `In ${s}: ${lowerFirst(MOON_LOVE[s])}`).join(" ")}`
    : `${yourPoint(moon)} ${MOON_LOVE[moon.sign.name]}`;
  const sections: Section[] = [
    {
      heading: "How you love",
      paragraphs: [
        "Here’s your love life the way astrology reads it: Venus for what you love, Mars for what you chase, the Moon for what you need to feel safe.",
        `${yourPoint(venus)} ${VENUS_LOVE[venus.sign.name]}${retroNote(venus)}`,
        `${yourPoint(mars)} ${MARS_LOVE[mars.sign.name]}${retroNote(mars)}`,
        moonLine,
        venusMars(venus.sign.element, mars.sign.element),
      ],
    },
  ];
  if (chart.cusps) {
    const s7 = signAt(chart.cusps[6]), s5 = signAt(chart.cusps[4]);
    sections.push({
      heading: "The houses of love",
      paragraphs: [`Your 7th house, the partner zone, starts in ${s7}. Astrology says you’re drawn to ${SEVENTH[s7]}.`, `Your 5th house, romance and fun, starts in ${s5}, so you flirt and have fun ${FIFTH[s5]}.`],
      bullets: residents(chart, [5, 7, 8]),
    });
  } else sections.push({ heading: "The houses of love", paragraphs: [NO_TIME_LOVE] });
  const friends = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((n) => lifePathPair(dn.lifePath, n).score === 2 && n !== dn.lifePath);
  sections.push({
    heading: "The numbers",
    paragraphs: [
      nameNumberLine(b, nn, "soulUrge", (n) => `Your soul urge is ${n}, ${title(n)}. Numerology reads it as what you want most from closeness, which for you is ${NUM_LOVE[n] ?? "a love that feels like yours."}`, "Add your full name to the form for your soul urge: what you want most from closeness, from the vowels of your name."),
      friends.length
        ? `You’re a life path ${dn.lifePath}. Numerology says you click fastest with ${list(friends)}, and another ${dn.lifePath} feels like looking in a mirror. Everyone else takes a bit more translating, and that can be the fun part.`
        : `You’re a life path ${dn.lifePath}. Numerology doesn’t pair it easily with any one number, so every match is one you choose, not a given.`,
    ],
  });
  const scan = transitScan(chart, today, 12, ["venus", "moon", "sun"]);
  const bullets = scan.flatMap((m) => m.lines.map((l) => `${m.label}: ${l}`));
  sections.push({
    heading: `This year in love: personal year ${dn.personalYear}`,
    paragraphs: [
      PY_LOVE_BESTIE[plainYear(dn.personalYear)],
      bullets.length
        ? "Below: the slow planets touching your Venus, Moon and Sun over the next twelve months. Astrology reads squares and oppositions as pressure, trines and sextiles as help, and conjunctions as a new chapter."
        : "No slow planet touches your Venus, Moon or Sun closely in the next twelve months. Astrology would call that a calm sky for love, so this year is yours to shape.",
    ],
    bullets,
  });
  return { kind: "love-and-friendship", title: `Love and friendship for ${name}`, subtitle: "Venus, Mars, the Moon and the numbers", sections };
}

export function careerReport(b: Birth, today: Date, houses: HouseSystem = "whole"): Report | null {
  const chart = chartFor(b, "tropical", houses);
  const dn = dateNumbers(b.date, today);
  if (!chart || !dn) return null;
  const name = personName(b, "you");
  const sun = point(chart, "sun"), mars = point(chart, "mars"), saturn = point(chart, "saturn"), jupiter = point(chart, "jupiter");
  const nn = nameNums(b);
  const sections: Section[] = [];
  if (chart.midheaven !== null) {
    const mcSign = signAt(chart.midheaven);
    sections.push({
      heading: `Midheaven in ${mcSign}`,
      paragraphs: [
        `Your Midheaven, the top of your chart, is in ${mcSign}. Astrology reads it as your public direction, the work you want to be known for. In ${mcSign}, that’s ${MC_WORK[mcSign]}`,
        sun.house
          ? `Your Sun sits in your ${ordinal(sun.house)} house: ${HOUSE_AREA[sun.house - 1]}. That’s where astrology says you shine at work, so make sure you’re seen there. ${HOUSE_TIP[sun.house - 1]}`
          : `Your Sun is in ${sun.sign.name}. ${SIGN_TEXT[sun.sign.name].sun}`,
      ],
    });
  } else sections.push({ heading: `Sun in ${sun.sign.name}`, paragraphs: [`Your Sun is in ${sun.sign.name}: who you are at the core, and what you bring to any job. ${SIGN_TEXT[sun.sign.name].sun}`, NO_TIME_WORK] });
  sections.push({
    heading: "How you work",
    paragraphs: [
      `${yourPoint(mars)} Mars is how you hustle. ${MARS_WORK[mars.sign.name]}${retroNote(mars)}`,
      `${yourPoint(saturn)} Astrology reads Saturn as the lesson work keeps teaching you. For you: ${SATURN_WORK[saturn.sign.name]}`,
      `${yourPoint(jupiter)} ${JUPITER_WORK[jupiter.sign.name]}`,
    ],
  });
  if (chart.cusps) {
    const at = (n: number) => signAt(chart.cusps![n - 1]);
    sections.push({
      heading: "The houses of work and money",
      paragraphs: [
        `Your 2nd house, money and self-worth, starts in ${at(2)}: astrology says you earn and keep money ${SIGN_HOW[at(2)]}.`,
        `Your 6th house, the daily grind, starts in ${at(6)}: your best routine runs ${SIGN_HOW[at(6)]}.`,
        `Your 10th house, career and reputation, starts in ${at(10)}: you climb ${SIGN_HOW[at(10)]}.`,
      ],
      bullets: residents(chart, [2, 6, 10]),
    });
  }
  sections.push({
    heading: "The numbers",
    paragraphs: [
      `You’re a life path ${dn.lifePath}, ${title(dn.lifePath)}. Numerology reads it like this at work: ${NUM_WORK[dn.lifePath] ?? "your own way, at your own pace."}`,
      nameNumberLine(b, nn, "expression", (n) => `Your expression number is ${n}, ${title(n)}: the talents your name carries. In numerology, ${NUM_WORK[n] ?? "it’s a talent all of its own."}`, "Add your full name to the form for your expression number: the talents your name carries."),
    ],
  });
  const scan = transitScan(chart, today, 12, ["sun", "saturn", "jupiter", "mars"]);
  const bullets = scan.flatMap((m) => m.lines.map((l) => `${m.label}: ${l}`));
  sections.push({
    heading: `This year at work: personal year ${dn.personalYear}`,
    paragraphs: [
      PY_WORK_BESTIE[plainYear(dn.personalYear)],
      ...slowPlanetsNow(chart, today),
      ...(bullets.length ? ["Below: the slow planets touching your Sun, Saturn, Jupiter and Mars over the next twelve months. Astrology reads the tense ones as pressure to grow and the easy ones as open doors."] : []),
    ],
    bullets,
  });
  return { kind: "career-and-business", title: `Career and business for ${name}`, subtitle: "The Midheaven, Saturn, Mars and the numbers", sections };
}

/** "1, 5 and 9" */
function list(ns: number[]): string {
  return ns.length > 1 ? `${ns.slice(0, -1).join(", ")} and ${ns[ns.length - 1]}` : String(ns[0]);
}

export function compatibilityReport(a: Birth, b: Birth, today: Date, zodiac: Zodiac = "tropical"): Report | null {
  const ca = chartFor(a, zodiac), cb = chartFor(b, zodiac);
  const da = dateNumbers(a.date, today), db = dateNumbers(b.date, today);
  if (!ca || !cb || !da || !db) return null;
  const na = personName(a, "You"), nb = personName(b, "Them");
  const sections: Section[] = [];
  const pa = (k: "sun" | "moon" | "venus" | "mars") => point(ca, k), pb = (k: "sun" | "moon" | "venus" | "mars") => point(cb, k);
  sections.push({
    heading: "Sun, Moon, Venus and Mars",
    table: {
      head: ["", na, nb],
      rows: (["sun", "moon", "venus", "mars"] as const).map((k) => [BODY_LABEL[k], `${pa(k).sign.glyph} ${pa(k).sign.name}`, `${pb(k).sign.glyph} ${pb(k).sign.name}`]),
    },
    paragraphs: [
      `Suns: ${elementPair(pa("sun").sign.element, pb("sun").sign.element)}`,
      `Moons: ${elementPair(pa("moon").sign.element, pb("moon").sign.element)} This is how you feel at home together.`,
      `${na}'s Venus and ${nb}'s Mars: ${elementPair(pa("venus").sign.element, pb("mars").sign.element)}`,
      `${nb}'s Venus and ${na}'s Mars: ${elementPair(pb("venus").sign.element, pa("mars").sign.element)}`,
    ],
  });
  const syn = aspectsBetween(cb.points, ca.points, 0.7).filter((x) => x.type.tone !== "minor");
  let score = 0;
  for (const x of syn) {
    const w = ["sun", "moon", "venus", "mars"].includes(x.a) && ["sun", "moon", "venus", "mars"].includes(x.b) ? 2 : 1;
    score += (x.type.tone === "soft" ? 1 : x.type.tone === "hard" ? -0.4 : 0.6) * w;
  }
  const verdict = score >= 8 ? "an easy fit: the charts lean the same way" : score >= 4 ? "a good fit with some friction to keep it interesting" : score >= 0 ? "a mixed chart: real attraction and real work" : "a charged pairing: more tension than ease, which some people call passion";
  sections.push({
    heading: "Synastry",
    paragraphs: [`${syn.length} aspects between the two charts, ${verdict}. Soft aspects (trine, sextile) are ease; hard ones (square, opposition) are heat; conjunctions are fusion.`],
    table: { head: [nb, "", na, "Orb"], rows: syn.map((x) => [BODY_LABEL[x.a], `${x.type.glyph} ${x.type.name}`, BODY_LABEL[x.b], `${x.orb.toFixed(1)}°`]) },
  });
  const lp = lifePathPair(da.lifePath, db.lifePath);
  // name numbers count A-Z letters only: a name with none has no expression number to pair
  const ea = nameNums(a), eb = nameNums(b);
  const noExpression = a.name.trim() && b.name.trim() ? "Expression numbers count the letters A to Z, so they can't be worked out from one of these names." : "Add both full names for the expression numbers.";
  sections.push({
    heading: "The numbers",
    paragraphs: [
      `Life paths ${da.lifePath} and ${db.lifePath}. ${lp.text}`,
      ea && eb ? `Expression ${ea.expression} and ${eb.expression}: ${lifePathPair(ea.expression, eb.expression).text}` : noExpression,
      `Personal years ${da.personalYear} and ${db.personalYear}: ${da.personalYear === db.personalYear ? "the same year, the same weather; you are in step." : "different years, so one of you is beginning while the other is mid-cycle; patience with the pace."}`,
    ],
  });
  sections.push({
    heading: "What each brings",
    paragraphs: [`${na}: ${roleText(pa("venus"), "venus")}`, `${nb}: ${roleText(pb("venus"), "venus")}`],
  });
  return { kind: "compatibility", title: `${na} and ${nb}`, subtitle: `Synastry, elements and numbers · ${zodiac === "sidereal" ? "sidereal" : "tropical"} zodiac`, sections };
}

export function akashicReport(b: Birth, today: Date): Report | null {
  const chart = chartFor(b);
  const dn = dateNumbers(b.date, today);
  if (!chart || !dn) return null;
  const name = personName(b, "you");
  const node = point(chart, "node"), saturn = point(chart, "saturn"), pluto = point(chart, "pluto"), neptune = point(chart, "neptune");
  const nn = nameNums(b);
  const SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];
  const south = SIGNS[(Math.floor(node.longitude / 30) + 6) % 12];
  const retro = chart.points.filter((p) => p.retrograde && p.body !== "node" && p.body !== "sun" && p.body !== "moon");
  const sections: Section[] = [
    { heading: "The record", paragraphs: [`Life path ${dn.lifePath}, ${MEANING[dn.lifePath].title.toLowerCase()}. ${MEANING[dn.lifePath].text}`, nameNumberLine(b, nn, "soulUrge", (n, m) => `Soul urge ${n}: ${m.text}`, "Add the full name at birth for the soul urge and the karmic lessons.")] },
    { heading: `The nodes: ${south} to ${node.sign.name}`, paragraphs: [`South node in ${south}${chart.cusps ? `, ${ordinal(((node.house! + 5) % 12) + 1)} house` : ""}: what you arrived already knowing, and lean on too much. ${where(node)}: ${roleText(node, "node")}`] },
    { heading: "The lesson", paragraphs: [`${where(saturn)}. ${roleText(saturn, "saturn")}`, ...(chart.cusps ? [houseLine(saturn.house!)] : [])] },
  ];
  if (nn) {
    sections.push({
      heading: "Karmic lessons",
      paragraphs: [nn.karmicLessons.length ? `The name is missing ${nn.karmicLessons.join(", ")}: ${nn.karmicLessons.map((n) => MEANING[n].title.toLowerCase()).join(", ")}. These are learned in this life through other people, usually the hard way, and usually well.` : "Every value 1 to 9 is in the name: no karmic lessons outstanding. The work is in using what you have."],
    });
  }
  sections.push({
    heading: "Inner work",
    paragraphs: [retro.length ? `Retrograde at birth: ${retro.map((p) => BODY_LABEL[p.body]).join(", ")}. A retrograde planet works inwardly first; its gifts come late and feel earned rather than given.` : "No planets retrograde at birth: the chart works outwardly; what you are is what people see."],
    bullets: chart.cusps ? occupants(chart, [12, 8, 4]) : [],
  });
  sections.push({ heading: "The generation", paragraphs: [`${where(pluto, false)} and ${where(neptune, false)}: the collective weather you were born into, shared with everyone your age, and the ground your own story is told against.`] });
  return { kind: "akashic-records", title: `The soul record of ${name}`, subtitle: "Nodes, Saturn, karmic lessons and the retrogrades", sections };
}
