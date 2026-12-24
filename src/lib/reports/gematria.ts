import type { Cypher, NumberMode } from "@/lib/cyphers/engine";
import { MEANING, PERSONAL_YEAR, dateNumbers, nameNumbers, reduce, type System } from "@/lib/numerology/core";
import type { Report, Section } from "./common";

/*
 * The gematria readings as reports, so they can be saved like every other
 * reading. The same numbers the page
 * shows, in the same order, written as headed sections; the name's values
 * are taken in the cyphers that are on, as the page draws them.
 */

const meaning = (label: string, n: number | null, framing: string): string | null => {
  if (n === null) return null;
  const m = MEANING[n];
  return `${label} ${n}${m ? ` · ${m.title}. ${framing} ${m.text}` : `. ${framing}`}`;
};

const cypherTable = (text: string, cyphers: Cypher[], mode: NumberMode) => ({ head: ["Cypher", "Value"], rows: cyphers.map((c) => [c.name, String(c.value(text, mode))]) });

/** Your name and birth date read as numbers: the core numbers, the cycles you are in, the name in the cyphers. */
export function personalGematriaReport(o: { name: string; nowName: string; date: string; system: System; cyphers: Cypher[]; mode: NumberMode; today: Date }): Report | null {
  const name = o.name.trim();
  const nn = name ? nameNumbers(name, o.system) : null;
  const dn = dateNumbers(o.date, o.today);
  if (!nn && !dn) return null;
  const now = o.nowName.trim() ? nameNumbers(o.nowName, o.system) : null;
  const maturity = nn && dn ? reduce(nn.expression + dn.lifePath) : null;
  const sections: Section[] = [];

  const core = [
    meaning("Life path", dn?.lifePath ?? null, "The road, from the birth date."),
    meaning("Expression", nn?.expression ?? null, "The talents, from the whole name."),
    meaning("Soul urge", nn?.soulUrge ?? null, "The want, from the vowels."),
    meaning("Personality", nn?.personality ?? null, "The face shown, from the consonants."),
  ].filter((x): x is string => !!x);
  sections.push({ heading: "The core numbers", paragraphs: core });

  const more = [
    dn ? `Birthday: ${dn.birthday}` : null,
    maturity !== null ? `Maturity: ${maturity} (life path + expression)` : null,
    nn ? `Hidden passion: ${nn.hiddenPassion}` : null,
    nn ? `Karmic lessons: ${nn.karmicLessons.length ? nn.karmicLessons.join(" ") : "none"} (values missing from the name)` : null,
    nn ? `Letters: ${nn.letters}` : null,
    now ? `The name you use now: expression ${now.expression}, soul urge ${now.soulUrge}, face ${now.personality}` : null,
  ].filter((x): x is string => !!x);
  if (more.length) sections.push({ heading: "More numbers", bullets: more });

  if (dn) {
    sections.push({
      heading: "Where you are now",
      bullets: [`Personal year ${dn.personalYear}: ${PERSONAL_YEAR[dn.personalYear] ?? ""}`, `Personal month ${dn.personalMonth}: ${MEANING[dn.personalMonth]?.title ?? ""}`, `Personal day ${dn.personalDay}: ${MEANING[dn.personalDay]?.title ?? ""}`, `Universal year ${dn.universalYear}`],
      paragraphs: ["The personal year turns on your birthday, not on 1 January."],
    });
    const [a1, a2, a3] = dn.pinnacleAges;
    sections.push({
      heading: "Pinnacles and challenges",
      table: {
        head: ["Period", "Ages", "Pinnacle", "Challenge"],
        rows: dn.pinnacles.map((p, i) => [["First", "Second", "Third", "Fourth"][i], i === 0 ? `to ${a1}` : i === 1 ? `${a1 + 1}–${a2}` : i === 2 ? `${a2 + 1}–${a3}` : `from ${a3 + 1}`, `${p} ${MEANING[p]?.title ?? ""}`.trim(), String(dn.challenges[i])]),
      },
    });
  }
  if (name && o.cyphers.length) sections.push({ heading: "Your name in the cyphers", table: cypherTable(name, o.cyphers, o.mode) });

  return {
    kind: "personal-gematria",
    title: `Personal gematria for ${name || "you"}`,
    subtitle: `${o.system === "chaldean" ? "Chaldean" : "Pythagorean"} letter values${o.date ? ` · born ${o.date}` : ""}`,
    sections,
  };
}

/** A brand read as numbers: its core numbers, the days ahead that carry its number, the name and tagline in the cyphers. */
export function brandGematriaReport(o: { name: string; tagline: string; founded: string; launchDays: string[]; cyphers: Cypher[]; mode: NumberMode; today: Date }): Report | null {
  const name = o.name.trim();
  if (!name) return null;
  const nn = nameNumbers(name);
  const tl = o.tagline.trim() ? nameNumbers(o.tagline) : null;
  const dn = dateNumbers(o.founded, o.today);
  const brandNumber = dn ? reduce(nn.expression + dn.lifePath) : nn.expression;
  const sections: Section[] = [
    {
      heading: "The core numbers",
      paragraphs: [
        meaning("Brand number", brandNumber, dn ? "Name and founding date together." : "From the name alone."),
        meaning("The promise", nn.soulUrge, "The vowels: what it wants to give."),
        meaning("The face", nn.personality, "The consonants: how it comes across."),
        tl ? meaning("The line", tl.expression, "The tagline's own number.") : null,
      ].filter((x): x is string => !!x),
    },
    {
      heading: "More numbers",
      bullets: [`Expression: ${nn.expression}`, dn ? `Founding path: ${dn.lifePath}` : null, `Hidden passion: ${nn.hiddenPassion}`, `Missing values: ${nn.karmicLessons.length ? nn.karmicLessons.join(" ") : "none"}`].filter((x): x is string => !!x),
    },
  ];
  if (o.launchDays.length) sections.push({ heading: `Days carrying ${brandNumber}`, paragraphs: [`In the next 90 days: ${o.launchDays.join(", ")}.`] });
  if (o.cyphers.length) sections.push({ heading: "The name in the cyphers", table: cypherTable(name, o.cyphers, o.mode) });
  if (o.tagline.trim() && o.cyphers.length) sections.push({ heading: "The tagline in the cyphers", table: cypherTable(o.tagline.trim(), o.cyphers, o.mode) });
  return {
    kind: "brand-gematria",
    title: `Brand gematria for ${name}`,
    subtitle: [o.tagline.trim() ? `“${o.tagline.trim()}”` : null, o.founded ? `founded ${o.founded}` : null].filter(Boolean).join(" · ") || "The name alone",
    sections,
  };
}
