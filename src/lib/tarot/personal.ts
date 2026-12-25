import type { Card, Drawn, Suit } from "./deck.ts";

/*
 * A light personal touch on a reading, from what this browser already knows
 * about the member: their Sun sign (worked out by the site's own astrology
 * code from the birth details, if they gave them; see usePersonal.ts) and
 * the readings they kept in the tarot log. At most three short lines, each
 * ending in something to do. Nothing is sent anywhere, nothing is guessed:
 * with no birth details and no recent readings there are no lines.
 *
 * The sign is matched to the cards the usual way tarot does it: each element
 * has its suit (fire Wands, water Cups, air Swords, earth Pentacles) and each
 * sign its Major. No numbers are added up.
 */

export type Element = "Fire" | "Earth" | "Air" | "Water";
export type SunSign = { sign: string; element: Element; sidereal?: boolean };
/** A reading kept in the log, as far as these lines need it. */
export type PastReading = { id: string; at: string; cards: Drawn[]; clarifiers?: Drawn[] };

const ELEMENT_SUIT: Record<Element, Suit> = { Fire: "Wands", Water: "Cups", Air: "Swords", Earth: "Pentacles" };

/** Each sign's Major, in the usual pairing (Aries the Emperor … Pisces the Moon). */
const SIGN_MAJOR: Record<string, number> = {
  Aries: 4,
  Taurus: 5,
  Gemini: 6,
  Cancer: 7,
  Leo: 8,
  Virgo: 9,
  Libra: 11,
  Scorpio: 13,
  Sagittarius: 14,
  Capricorn: 15,
  Aquarius: 17,
  Pisces: 18,
};

const ARENA: Record<Suit, string> = {
  Wands: "plans and drive",
  Cups: "feelings and people",
  Swords: "decisions and honest talk",
  Pentacles: "money, work and the practical side",
};

/** What each element tends to do first, and what to try when the cards point the other way. */
const INSTINCT: Record<Element, string> = {
  Fire: "to jump straight in",
  Earth: "to keep it practical",
  Air: "to think it all through",
  Water: "to follow your feelings",
};
const STRETCH: Record<Element, string> = {
  Fire: "pace yourself and let the plan come first",
  Earth: "make room for how you feel, not just what makes sense",
  Air: "don't wait until it's all figured out before you move",
  Water: "check the feeling against the facts before you act",
};

/** One thing to do when a suit keeps turning up. */
const NUDGE: Record<Suit, string> = {
  Wands: "Pick the one plan that matters and put your energy there.",
  Cups: "Say how you feel to the person it's about.",
  Swords: "Make the call, or have the talk, you've been putting off.",
  Pentacles: "Sort one practical thing this week: money, schedule or rest.",
};

/** How far back "lately" looks. */
const WINDOW_MS = 30 * 86400000;

const times = (n: number) => (n === 2 ? "twice" : `${n} times`);
const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const inWords = (n: number) => WORDS[n] ?? String(n);

function both(names: string[]): string {
  return names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** The Sun line: the sign's own card if it came up, else its suit, else what to try instead of the usual instinct. */
function sunLine(sun: SunSign, cards: Drawn[], all: Drawn[]): string {
  // "an Aries Sun", "a Leo Sun"
  const you = `${/^[AEIOU]/.test(sun.sign) ? "an" : "a"} ${sun.sign} Sun${sun.sidereal ? " (sidereal)" : ""}`;
  const major = SIGN_MAJOR[sun.sign];
  const own = all.find((d) => d.card.arcana === "major" && d.card.number === major);
  if (own) return `${own.card.name} is the ${sun.sign} card in tarot, and you're ${you}: this one is personal, so put its advice first.`;
  const suit = ELEMENT_SUIT[sun.element];
  const mine = cards.filter((d) => d.card.suit === suit);
  // "a fire sign", "an air sign"
  const element = `${/^[AE]/.test(sun.element) ? "an" : "a"} ${sun.element.toLowerCase()}`;
  if (mine.length >= 2) return `You're ${you}, ${element} sign, and ${inWords(mine.length)} of these cards are ${suit}: home ground for you, so trust your read on ${ARENA[suit]}.`;
  if (mine.length === 1) return `You're ${you}, ${element} sign, so the ${mine[0].card.name} speaks your language: start with its advice.`;
  return cards.length === 1
    ? `You're ${you}, so your instinct is ${INSTINCT[sun.element]}. With this card, ${STRETCH[sun.element]}.`
    : `You're ${you}, so your instinct is ${INSTINCT[sun.element]}. There are no ${suit} here, so ${STRETCH[sun.element]}.`;
}

/** Cards in this reading that came up in the member's other readings lately (this one makes it at least twice). */
function repeatLine(here: Card[], recent: PastReading[]): string {
  const seen = new Map<string, number>();
  for (const r of recent) {
    // a card counts once per reading, however it fell
    for (const id of new Set([...r.cards, ...(r.clarifiers ?? [])].map((d) => d.card.id))) seen.set(id, (seen.get(id) ?? 0) + 1);
  }
  const back = here
    .filter((c) => seen.has(c.id))
    .map((c) => ({ card: c, n: (seen.get(c.id) ?? 0) + 1 }))
    .sort((a, b) => b.n - a.n || Number(b.card.arcana === "major") - Number(a.card.arcana === "major"));
  if (!back.length) return "";
  if (back.length === 1 || back[0].n > back[1].n) {
    return `${back[0].card.name} has come up for you ${times(back[0].n)} in the past month, this reading included. A card that keeps coming back is worth acting on.`;
  }
  const names = back.slice(0, 3).map((b) => b.card.name);
  return `${both(names)} have ${names.length === 2 ? "both" : "all"} come up for you before in the past month. Cards that keep coming back are worth acting on.`;
}

/** A suit that keeps leading the member's readings lately, when it's in this one too. */
function trendLine(cards: Drawn[], recent: PastReading[]): string {
  if (recent.length < 2) return "";
  const count: Partial<Record<Suit, number>> = {};
  let minors = 0;
  for (const d of [...cards, ...recent.flatMap((r) => r.cards)]) {
    if (!d.card.suit) continue;
    count[d.card.suit] = (count[d.card.suit] ?? 0) + 1;
    minors++;
  }
  const ranked = (Object.entries(count) as [Suit, number][]).sort((a, b) => b[1] - a[1]);
  const [top, next] = ranked;
  if (!top || minors < 6 || top[1] / minors < 0.4 || (next && next[1] === top[1])) return "";
  if (!cards.some((d) => d.card.suit === top[0])) return "";
  return `${top[0]} keep turning up in your readings lately: the theme is ${ARENA[top[0]]}. ${NUDGE[top[0]]}`;
}

/**
 * The personal lines for one reading. `at` is when it was drawn (or kept);
 * `self` is its id in the log once kept, so it isn't counted against itself.
 * Only readings kept in the month before it count as "lately".
 */
export function personalLines({
  cards,
  clarifiers = [],
  at,
  self = null,
  sun,
  history,
}: {
  cards: Drawn[];
  clarifiers?: Drawn[];
  at: string;
  self?: string | null;
  sun: SunSign | null;
  history: PastReading[];
}): string[] {
  if (!cards.length) return [];
  const all = [...cards, ...clarifiers];
  const when = Date.parse(at) || 0;
  const recent = history.filter((r) => {
    const t = Date.parse(r.at);
    return r.id !== self && t <= when && when - t <= WINDOW_MS;
  });
  const here = [...new Map(all.map((d) => [d.card.id, d.card])).values()];
  return [sun ? sunLine(sun, cards, all) : "", repeatLine(here, recent), trendLine(cards, recent)].filter(Boolean);
}
