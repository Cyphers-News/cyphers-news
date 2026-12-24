import type { Birth } from "@/components/astro/birth-store";
import { chartFor } from "@/lib/astro/from-birth";
import type { Chart, HouseSystem } from "@/lib/astro/chart";
import { SIGN_TEXT, lifePathPair } from "@/lib/astro/text";
import { MEANING, PERSONAL_YEAR, dateNumbers } from "@/lib/numerology/core";
import { careerReport, loveReport } from "./builders";
import { houseLine, nameNumberLine, nameNums, occupants, ordinal, personName, plainYear, point, roleText, slowPlanetsNow, transitScan, where, type Report, type Section } from "./common";

/*
 * The chart read one topic at a time, on Chart › Reading. Love and Career
 * are the Love-and-friendship and Career-and-business reports (builders.ts,
 * now in the bestie voice too); the rest are written here from the same pieces: the
 * houses that rule the topic, the planets that speak for it, the numbers,
 * and the year ahead. Readings in the astrological tradition, not forecasts.
 */

export type TopicId = "love" | "friendship" | "career" | "money" | "home" | "creativity" | "purpose";

export const TOPICS: { id: TopicId; label: string; line: string; glyph: string; tint: string }[] = [
  { id: "love", label: "Love", line: "Venus, Mars, the Moon, the 5th and 7th houses", glyph: "♡", tint: "#ff8fc8" },
  { id: "friendship", label: "Friendship", line: "The 11th house, the Moon, Mercury and Jupiter", glyph: "⚇", tint: "#6dffb8" },
  { id: "career", label: "Career", line: "The Midheaven, Saturn, Mars and the 10th house", glyph: "↗", tint: "#3ae1da" },
  { id: "money", label: "Money", line: "The 2nd and 8th houses, Venus, Jupiter, Saturn", glyph: "◈", tint: "#ffd447" },
  { id: "home", label: "Home and family", line: "The 4th house, the Moon and Saturn", glyph: "⌂", tint: "#9cc8ff" },
  { id: "creativity", label: "Creativity", line: "The 5th house, the Sun, Venus and Neptune", glyph: "✺", tint: "#ff5a6e" },
  { id: "purpose", label: "Purpose", line: "The nodes, the Midheaven, the Sun and Saturn", glyph: "☊", tint: "#a2ff57" },
];

export const isTopic = (s: string | null): s is TopicId => !!s && TOPICS.some((t) => t.id === s);

const SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];
const NO_TIME = "Add a birth time and place for the houses: they say where in life this plays out.";

/** How each sign goes about things, finishing a sentence like "you make friends …". Written for this platform. */
const SIGN_WAY: Record<string, string> = {
  Aries: "boldly, first and fast, and you lose interest once the chase is over",
  Taurus: "slowly, through the senses and the things you can touch, and for keeps",
  Gemini: "through talk, curiosity and variety, often two things at once",
  Cancer: "through care and memory, with the people who feel like home",
  Leo: "warmly and generously, in plain sight, wanting it to be seen and enjoyed",
  Virgo: "carefully and usefully, by getting the details right",
  Libra: "through fairness, beauty and good company, weighing it all up first",
  Scorpio: "deeply and privately, all or nothing, and with total loyalty once you commit",
  Sagittarius: "widely and honestly, with room to roam and a reason to believe in it",
  Capricorn: "patiently, by structure and the long climb, and it lasts",
  Aquarius: "independently, through ideas and the group, on your own terms",
  Pisces: "intuitively and softly, through imagination and what you can't quite name",
};

/** Mercury by sign: how you talk and think, the heart of friendship. Written for this platform. */
const MERCURY_TEXT: Record<string, string> = {
  Aries: "You say it first and fast. Friends get the blunt version, which the good ones come to trust.",
  Taurus: "You think before you speak and rarely take it back. Slow to open up, steady once you do.",
  Gemini: "Quick, funny, endlessly curious: the friend with a new idea every week and a group chat for each.",
  Cancer: "You talk in memories and feelings. You remember what a friend said three years ago, and why.",
  Leo: "A storyteller. You make a friend feel like the main character, and you like the stage too.",
  Virgo: "Precise and helpful: the friend who notices what is wrong and quietly fixes it.",
  Libra: "Diplomatic, charming, a born go-between who sees every side and hates a scene.",
  Scorpio: "Few words, all of them meant. You listen for what is not said, and keep every secret.",
  Sagittarius: "Big talk, big ideas, honest to a fault: the friend who says what everyone was thinking.",
  Capricorn: "Dry wit and good counsel. Your advice is practical and your word is good.",
  Aquarius: "Original and a little detached: the friend with the strange idea that turns out right.",
  Pisces: "You talk in images and moods, and understand a friend before they finish the sentence.",
};

const PY_FRIENDS: Record<number, string> = {
  1: "A year to meet new people: say yes to the room you don't know anyone in.",
  2: "Close bonds deepen. One or two friendships matter more than the crowd this year.",
  3: "The social year: parties, groups, laughter. Friendship is easy; enjoy it.",
  4: "Fewer outings, more reliability. Show up for the friends who show up for you.",
  5: "New circles and travel companions; old routines with friends get shaken up.",
  6: "Friends feel like family, and some ask for care. Give it, and let it come back.",
  7: "A quieter year. Time alone sorts out which friendships are real.",
  8: "Useful connections: friends who help you rise, and whom you help in turn.",
  9: "Some friendships end or change. Let go kindly; it makes room.",
};
// themes as numerology reads each year, never instructions: this is not financial advice
const PY_MONEY: Record<number, string> = {
  1: "Numerology reads a 1 year as beginnings: in money terms, a year about independence and making your own way.",
  2: "A 2 year is read as patient and shared: money as something worked out with other people, slowly.",
  3: "A 3 year is read as social and expressive: money tied up with enjoyment, people and the good times.",
  4: "A 4 year is read as one of structure and steady work: money as something built, brick by brick.",
  5: "A 5 year is read as changeable: movement, surprises and new options, in money as in everything.",
  6: "A 6 year is read as about home and responsibility: money bound up with the people you care for.",
  7: "A 7 year is read as reflective: a year about understanding, more than about gaining.",
  8: "Numerology ties 8 to money, power and the material world: an 8 year is read as the one where that theme is loudest.",
  9: "A 9 year is read as an ending: the close of a cycle, and a theme of letting go of what is finished.",
};
const PY_HOME: Record<number, string> = {
  1: "A fresh start at home: a move, a new room, a new way of living.",
  2: "Home becomes the place you share. Patience with the people under your roof.",
  3: "An open house: guests, colour, noise. Make the place enjoyable.",
  4: "Repairs and foundations, literally and otherwise. Fix what is broken.",
  5: "Restless at home; travel, a move, or rearranging everything.",
  6: "The home and family year: care, responsibility, and coming back together.",
  7: "Home as a retreat. A year to make one quiet corner truly yours.",
  8: "An 8 year is read as one of footing and standing: home as the ground you build from.",
  9: "Clearing out: old things, old roles, old family stories.",
};
const PY_CREATE: Record<number, string> = {
  1: "Start the project. The first draft is the whole point this year.",
  2: "Collaborate. The work grows with one good partner.",
  3: "The creative year: expression, play, showing it. Make a lot.",
  4: "Craft and discipline: finish things, learn the technique.",
  5: "Experiment. Change the medium, the style, the audience.",
  6: "Make something for someone: work about love, home or service.",
  7: "Deep work alone. The thing that matters to you, not the crowd.",
  8: "An 8 year is read as one of recognition: a theme of the work being seen and valued.",
  9: "Finish and release. Complete old work; let it go out into the world.",
};
const PY_PURPOSE: Record<number, string> = {
  1: "Choose a direction and take the first step in it.",
  2: "Listen. The direction comes through other people this year.",
  3: "Say out loud what you want; it gets clearer by being said.",
  4: "Build the base under the dream: habits, skills, structure.",
  5: "Freedom and change: try the path you were afraid to try.",
  6: "Purpose through service: who do you want to look after?",
  7: "Inward. Study, solitude, faith; the question before the answer.",
  8: "Step into authority: the year to lead what you started.",
  9: "Finish a chapter. What is complete, and what were you here to give?",
};

/** "Your 11th house, friends and groups, begins in Leo: you make friends warmly…" */
function cuspLine(chart: Chart, house: number, what: string, verb: string): string {
  const sign = SIGNS[Math.floor(chart.cusps![house - 1] / 30)];
  return `Your ${ordinal(house)} house, ${what}, begins in ${sign}: ${verb} ${SIGN_WAY[sign]}.`;
}

function yearBullets(chart: Chart, today: Date, targets: Parameters<typeof transitScan>[3]): string[] {
  return transitScan(chart, today, 12, targets).flatMap((m) => m.lines.map((l) => `${m.label}: ${l}`));
}

export type TopicOptions = {
  /** The house system the chart is drawn in, so a topic's house numbers match the chart on screen. */
  houses?: HouseSystem;
  /** The name to use when the chart has none: "you" for the member's own chart, something else for a saved person, so their reading is not filed under the member. */
  unnamed?: string;
};

/** One topic's reading for a person, or null when there is no birth date. */
export function topicReport(topic: TopicId, b: Birth, today: Date, { houses = "whole", unnamed = "you" }: TopicOptions = {}): Report | null {
  const name = personName(b, unnamed);
  if (topic === "love") {
    const r = loveReport(b, today, houses);
    return r && { ...r, kind: "love", title: `Love for ${name}` };
  }
  if (topic === "career") {
    const r = careerReport(b, today, houses);
    return r && { ...r, kind: "career", title: `Career for ${name}` };
  }
  const chart = chartFor(b, "tropical", houses);
  const dn = dateNumbers(b.date, today);
  if (!chart || !dn) return null;
  const nn = nameNums(b);
  const py = plainYear(dn.personalYear);
  const sun = point(chart, "sun"), moon = point(chart, "moon"), mercury = point(chart, "mercury"), venus = point(chart, "venus");
  const jupiter = point(chart, "jupiter"), saturn = point(chart, "saturn"), neptune = point(chart, "neptune"), node = point(chart, "node");
  const sections: Section[] = [];

  if (topic === "friendship") {
    sections.push({
      heading: "How you are as a friend",
      paragraphs: [`${where(mercury)}. ${MERCURY_TEXT[mercury.sign.name]}`, `${where(moon)}. ${roleText(moon, "moon")} With friends, that is what you need to feel safe.`, `${where(jupiter)}. ${roleText(jupiter, "jupiter")} It is where you are most generous.`],
    });
    sections.push(
      chart.cusps
        ? { heading: "The house of friends", paragraphs: [cuspLine(chart, 11, "friends, groups and hopes", "you make friends"), houseLine(11), houseLine(3)], bullets: occupants(chart, [11, 3]) }
        : { heading: "The house of friends", paragraphs: [NO_TIME] },
    );
    const allies = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((n) => n !== dn.lifePath && lifePathPair(dn.lifePath, n).score === 2);
    sections.push({
      heading: "The numbers",
      paragraphs: [
        `Life path ${dn.lifePath}, ${MEANING[dn.lifePath].title.toLowerCase()}. It gets on most easily with ${allies.join(", ") || "few at first"}; another ${dn.lifePath} feels like a mirror.`,
        nameNumberLine(b, nn, "personality", (n, m) => `Personality ${n}: how new people read you before they know you. ${m.text}`, "Add your full name for the personality number: how new people read you before they know you."),
      ],
    });
    sections.push({ heading: `This year with friends: personal year ${dn.personalYear}`, paragraphs: [PY_FRIENDS[py]], bullets: yearBullets(chart, today, ["moon", "mercury", "venus", "jupiter"]) });
    return { kind: "friendship", title: `Friendship for ${name}`, subtitle: "The 11th house, the Moon, Mercury, Jupiter and the numbers", sections };
  }

  if (topic === "money") {
    sections.push({
      heading: "What you value",
      paragraphs: [`${where(venus)}. ${roleText(venus, "venus")} Venus shows what you find worth having, and so what you spend on.`, ...(chart.cusps ? [cuspLine(chart, 2, "money and what you value", "you earn and keep")] : [NO_TIME])],
      bullets: occupants(chart, [2]),
    });
    if (chart.cusps) sections.push({ heading: "Shared money and risk", paragraphs: [cuspLine(chart, 8, "shared money, debt and inheritance", "you handle what is shared"), houseLine(8)], bullets: occupants(chart, [8]) });
    sections.push({
      heading: "Where it grows, where it's slow",
      paragraphs: [`${where(jupiter)}. Jupiter is traditionally where luck and growth come easiest. ${roleText(jupiter, "jupiter")}`, `${where(saturn)}. Saturn is where it comes slowly and has to be built. ${roleText(saturn, "saturn")}`],
    });
    sections.push({
      heading: "The numbers",
      paragraphs: [
        nameNumberLine(b, nn, "expression", (n, m) => `Expression ${n}, ${m.title.toLowerCase()}: the talents the name carries, and so what you might be paid for. ${m.text}`, "Add your full name for the expression number: the talents the name carries."),
        `Life path ${dn.lifePath}. ${dn.lifePath === 8 || nn?.expression === 8 ? "8 is the number numerology ties to money, power and the material world: it is in your core numbers." : "8 is the number numerology ties to money; personal year 8 is when it traditionally comes round."}`,
      ],
    });
    sections.push({ heading: `This year with money: personal year ${dn.personalYear}`, paragraphs: [PY_MONEY[py], "A reading, not financial advice: a way to think about what money means to you, not what to do with it."], bullets: yearBullets(chart, today, ["venus", "jupiter", "saturn"]) });
    return { kind: "money", title: `Money for ${name}`, subtitle: "The 2nd and 8th houses, Venus, Jupiter, Saturn and the numbers", sections };
  }

  if (topic === "home") {
    sections.push(
      chart.cusps
        ? { heading: "Roots", paragraphs: [cuspLine(chart, 4, "home, family and roots", "you make a home"), houseLine(4)], bullets: occupants(chart, [4]) }
        : { heading: "Roots", paragraphs: [NO_TIME] },
    );
    sections.push({ heading: "The Moon: what home feels like", paragraphs: [`${where(moon)}. ${roleText(moon, "moon")}`, b.timeKnown ? "The Moon moves a sign every two or three days; with your birth time it is exact." : "Without a birth time the Moon may have been in the next sign by evening; read this as likely, not certain."] });
    sections.push({ heading: "Family patterns and duty", paragraphs: [`${where(saturn)}. ${roleText(saturn, "saturn")} Saturn shows the rules you grew up with, and the ones you keep or break.`] });
    sections.push({ heading: `This year at home: personal year ${dn.personalYear}`, paragraphs: [PY_HOME[py]], bullets: yearBullets(chart, today, ["moon", "saturn"]) });
    return { kind: "home", title: `Home and family for ${name}`, subtitle: "The 4th house, the Moon, Saturn and the numbers", sections };
  }

  if (topic === "creativity") {
    sections.push(
      chart.cusps
        ? { heading: "What you make", paragraphs: [cuspLine(chart, 5, "play, romance and what you create", "you create"), houseLine(5)], bullets: occupants(chart, [5]) }
        : { heading: "What you make", paragraphs: [NO_TIME] },
    );
    sections.push({ heading: "Your creative fire", paragraphs: [`${where(sun)}. ${roleText(sun, "sun")}`, `${where(venus)}. ${roleText(venus, "venus")} Venus is your taste: what you find beautiful.`] });
    sections.push({ heading: "Imagination", paragraphs: [`${where(mercury)}. ${MERCURY_TEXT[mercury.sign.name]}`, `${where(neptune, false)}: the dream-life of your whole generation, the images you share with everyone born near you.`] });
    sections.push({
      heading: "The numbers",
      paragraphs: [nameNumberLine(b, nn, "expression", (n, m) => `Expression ${n}, ${m.title.toLowerCase()}. ${m.text}`, "Add your full name for the expression number: the talents the name carries."), `3 is numerology's number of self-expression${dn.lifePath === 3 || nn?.expression === 3 ? ", and it is in your core numbers" : ""}.`],
    });
    sections.push({ heading: `This year creatively: personal year ${dn.personalYear}`, paragraphs: [PY_CREATE[py]], bullets: yearBullets(chart, today, ["sun", "venus", "mercury"]) });
    return { kind: "creativity", title: `Creativity for ${name}`, subtitle: "The 5th house, the Sun, Venus, Neptune and the numbers", sections };
  }

  // purpose
  const south = SIGNS[(Math.floor(node.longitude / 30) + 6) % 12];
  sections.push({ heading: `Your direction: ${south} to ${node.sign.name}`, paragraphs: [`${where(node)}. ${roleText(node, "node")}`, `The South Node in ${south} is what comes easily from before; the North Node is the direction that grows you. Tradition reads it that way; it is a lens, not a verdict.`] });
  sections.push(
    chart.midheaven !== null
      ? { heading: `Calling: Midheaven in ${SIGNS[Math.floor(chart.midheaven / 30)]}`, paragraphs: [SIGN_TEXT[SIGNS[Math.floor(chart.midheaven / 30)]].mc, houseLine(10)] }
      : { heading: "Calling", paragraphs: ["Add a birth time and place for the Midheaven: the public role the chart points to."] },
  );
  sections.push({ heading: "The core", paragraphs: [`${where(sun)}. ${roleText(sun, "sun")}`, `Life path ${dn.lifePath}, ${MEANING[dn.lifePath].title.toLowerCase()}. ${MEANING[dn.lifePath].text}`] });
  sections.push({ heading: "The lesson", paragraphs: [`${where(saturn)}. ${roleText(saturn, "saturn")}`] });
  sections.push({ heading: `This year: personal year ${dn.personalYear}`, paragraphs: [PERSONAL_YEAR[dn.personalYear] ?? PERSONAL_YEAR[py], PY_PURPOSE[py], ...slowPlanetsNow(chart, today)] });
  return { kind: "purpose", title: `Purpose for ${name}`, subtitle: "The nodes, the Midheaven, the Sun, Saturn and the numbers", sections };
}
