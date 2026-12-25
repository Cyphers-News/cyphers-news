import type { Drawn, Spread, Suit } from "./deck.ts";
import { lensLine, type Intention } from "./intent.ts";
import { KEY_PLACES, andList, answerOf, articleOf, countOf, pickBy, rate, type Answer, type Rating } from "./rating.ts";
import { sceneOf } from "./scenes.ts";
import { todoOf } from "./todo.ts";
import { vibeOf } from "./voice.ts";
import { bringsOf, headlineOf, isEasing, tagOf, weightOf, type Tag } from "./weights.ts";

/**
 * A short, practical reading of a spread, made from the deck's own words, in
 * the order the page shows it (components/tarot/ReadingSheet.tsx): the headline of
 * the card that matters most, what the reading is rated and why (rating.ts),
 * "The down low" (the whole story in a few sentences, called The tea until
 * 24 Dec), what's working for you and what to watch out for, each card with
 * its own tag, line, meaning in its place and one thing to do, the steps, and
 * a fact or two about the spread as a whole. An intention (intent.ts) frames
 * it, and clarifiers drawn after join the cards. No essays. Nothing is sent
 * anywhere and nothing is left to chance: the same cards in the same places
 * always read the same way.
 */

export type ReadingCard = {
  /** 1-based place in the reading; clarifiers carry on from the last card */
  n: number;
  /** drawn after the spread (a clarifier, "Another round"): it isn't in what the reading is rated */
  extra: boolean;
  position: string;
  drawn: Drawn;
  /** from -3 (a hard stop) to 3 (wide open), as it fell */
  weight: number;
  tag: Tag;
  /** the card's own headline (weights.ts) */
  title: string;
  /** the straight line: what the card is getting at (voice.ts) */
  vibe: string;
  /** what the card says in its place, in one line */
  means: string;
  /** what to do about it, in a few big words, and how (todo.ts) */
  step: string;
  todo: string;
  /** for the back of the card: its keywords, and what it says the other way up */
  words: string[];
  other: { words: string[]; vibe: string };
};

/** A piece of the down low: plain words, or a card named in them (`n` is its place), which the page makes pressable. */
export type Part = string | { n: number; name: string };
/** One thing for or against you, and the card it comes from. */
export type Point = { text: string; n: number };
/** One thing to do, in a few big words, how to do it, and the card it comes from. */
export type Step = Point & { how: string };

export type DetailedReading = {
  /** the giant title: the headline of the key card */
  title: string;
  spreadName: string;
  question: string;
  intention: Intention;
  rating: Rating;
  /** the card that matters most here, and why */
  key: { card: ReadingCard; why: string };
  /** the down low, in paragraphs: the first is the one to read if you only read one */
  low: Part[][];
  /** the same words as one line, for the kept copy and the picture */
  lowText: string;
  /** what the cards have going for you and what to watch out for, strongest first; a side with nothing on it says why */
  pros: Point[];
  cons: Point[];
  noPros: string;
  noCons: string;
  /** what to do, most important first. The player sends a card that has one here for it, so its "how" is on the page once */
  steps: Step[];
  cards: ReadingCard[];
  /** one or two facts about the spread as a whole */
  notice: string[];
  /** a straight answer, for a yes-or-no reading */
  answer: Answer | null;
  /** cards drawn after, to clear one thing up ("Another round") */
  clarifiers: ReadingCard[];
};

/** What a suit is about, in plain words. */
const ARENA: Record<Suit, string> = {
  Wands: "work, plans and drive",
  Cups: "feelings and relationships",
  Swords: "decisions, conflict and communication",
  Pentacles: "money, work and the practical side",
};

const MISSING: Record<Suit, string> = {
  Wands: "No Wands: drive or a plan may be the missing piece.",
  Cups: "No Cups: how you feel about it may be going unsaid.",
  Swords: "No Swords: it may need a clear decision or an honest conversation.",
  Pentacles: "No Pentacles: check the practical side (time, money, health).",
};

/** How each place in a spread reads its card's meanings ({k}). */
const PLACES: Record<string, string[]> = {
  one: ["The answer: {k}."],
  three: ["Behind this: {k}.", "Right now: {k}.", "Where it's heading: {k}."],
  cross: [
    "What this is really about: {k}.",
    "What's in the way (or helping): {k}.",
    "Underneath it: {k}.",
    "On its way out: {k}.",
    "The best it could be: {k}.",
    "Coming up soon: {k}.",
    "How you're handling it: {k}.",
    "The people and setting around you: {k}.",
    "What you hope for, or fear: {k}.",
    "Where it ends up if nothing changes: {k}.",
  ],
};

/** How long a card's own words take to read, in milliseconds: how long it stays in front while the reading plays (about 5 to 7 seconds). `todo`: what it says to do, where that isn't one of the steps. */
export function readingTime(c: ReadingCard, todo: string): number {
  const words = `${c.vibe} ${c.means} ${todo}`.split(/\s+/).filter(Boolean).length;
  return Math.round(Math.min(7, Math.max(5, words / 4)) * 1000);
}

/** "Six of Cups", or "Six of Cups reversed": the card's name as a sentence says it. */
export const cardName = (d: Drawn): string => `${d.card.name}${d.reversed ? " reversed" : ""}`;

const wordsOf = (d: Drawn, reversed = d.reversed): string[] => (reversed ? d.card.reversed : d.card.upright);
const upper = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

function readCard(d: Drawn, n: number, place: string): ReadingCard {
  const c = d.card;
  const { step, how } = todoOf(c, d.reversed);
  return {
    n,
    extra: false,
    position: d.position,
    drawn: d,
    weight: weightOf(c, d.reversed),
    tag: tagOf(c, d.reversed),
    title: headlineOf(c, d.reversed),
    vibe: vibeOf(c, d.reversed),
    means: upper(place.replace("{k}", andList(wordsOf(d)))),
    step,
    todo: how,
    words: wordsOf(d),
    other: { words: wordsOf(d, !d.reversed), vibe: vibeOf(c, !d.reversed) },
  };
}

/** The card the reading is named after: where it is heading, or the only one there is. */
function keyCard(cards: ReadingCard[], spread: Spread): { card: ReadingCard; why: string } {
  const at = (KEY_PLACES[spread.key] ?? []).find((i) => cards[i]) ?? cards.length - 1;
  const last = at === cards.length - 1;
  const why = cards.length === 1 ? "Your one card, so it's the whole answer." : last ? "Your key card: it's where this is heading." : "Your key card: it's at the heart of this.";
  return { card: cards[at], why };
}

/** The places in order of how much they count, then the rest as they were laid. */
function byImportance(cards: ReadingCard[], spread: Spread): ReadingCard[] {
  const order = [...new Set([...(KEY_PLACES[spread.key] ?? []), ...cards.map((_, i) => i)])];
  return order.map((i) => cards[i]).filter(Boolean);
}

function stepsOf(cards: ReadingCard[], spread: Spread): Step[] {
  return byImportance(cards, spread)
    .slice(0, 3)
    .map((c) => ({ text: c.step, how: c.todo, n: c.n }));
}

/** What's working for you and what to watch out for, from what each card brings (weights.ts): the strongest first, four a side at most. */
function prosCons(cards: ReadingCard[], spread: Spread): { pros: Point[]; cons: Point[] } {
  const pros: Point[] = [];
  const cons: Point[] = [];
  const ranked = byImportance(cards, spread).sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight));
  for (const c of ranked) {
    const { good, bad } = bringsOf(c.drawn.card, c.drawn.reversed);
    if (good && pros.length < 4) pros.push({ text: upper(good), n: c.n });
    if (bad && cons.length < 4) cons.push({ text: upper(bad), n: c.n });
  }
  return { pros, cons };
}

/** A fact or two about the spread as a whole: the ones that say the most, never what the rating has said already. */
function noticeOf(cards: Drawn[], rating: Rating, lens: string): string[] {
  const out = lens ? [lens] : [];
  const total = cards.length;
  if (total < 3) return out;
  const majors = cards.filter((d) => d.card.arcana === "major").length;
  const turned = cards.filter((d) => d.reversed);
  const easing = turned.filter(isEasing).length;
  const suits: Partial<Record<Suit, number>> = {};
  for (const d of cards) if (d.card.suit) suits[d.card.suit] = (suits[d.card.suit] ?? 0) + 1;
  const ranked = (Object.entries(suits) as [Suit, number][]).sort((a, b) => b[1] - a[1]);

  if (majors >= Math.ceil(total / 2) && !rating.key.startsWith("chapter")) out.push(`${majors === total ? "Every card is" : `${countOf(majors, total)} of the cards are`} Major Arcana: this is a big life matter, not a small decision.`);
  if (turned.length >= Math.ceil(total / 2) && !["handbrake", "onHold", "slowGood", "worst"].includes(rating.key)) {
    out.push(`${countOf(turned.length, total)} came out reversed, ${easing * 2 >= turned.length ? "and some of that is hard stuff easing off" : "so give this longer than you'd like to"}.`);
  }
  if (!lens && ranked.length && ranked[0][1] >= 2 && (ranked.length === 1 || ranked[0][1] > ranked[1][1])) out.push(`Mostly ${ranked[0][0]}: it's about ${ARENA[ranked[0][0]]}.`);
  if (total >= 5) {
    const missing = (["Wands", "Cups", "Swords", "Pentacles"] as const).filter((s) => !suits[s]);
    if (missing.length === 1) out.push(MISSING[missing[0]]);
  }
  if (majors === 0) out.push("No Major Arcana: this is everyday stuff, and mostly in your hands.");
  return out.slice(0, 2);
}

/** The suit that leads a spread, or "major" when the Majors do, or null when nothing leads. */
function leadOf(drawn: Drawn[]): Suit | "major" | null {
  const count: Record<string, number> = {};
  for (const d of drawn) {
    const k = d.card.arcana === "major" ? "major" : (d.card.suit as string);
    count[k] = (count[k] ?? 0) + 1;
  }
  const ranked = Object.entries(count).sort((a, b) => b[1] - a[1]);
  if (!ranked.length || ranked[0][1] < 2 || (ranked[1] && ranked[1][1] === ranked[0][1])) return null;
  return ranked[0][0] as Suit | "major";
}

/* ---- the down low ---- */

/** How the story starts when it's about something: "In love, it started with …". */
const ABOUT: Record<Intention, string> = {
  general: "",
  love: "in love, ",
  career: "work-wise, ",
  money: "money-wise, ",
  self: "on the inside, ",
  friends: "with your people, ",
  health: "energy-wise, ",
  yesno: "",
};

/**
 * The story, told a few ways so two readings in a row don't sound alike (the
 * cards pick which). {1} is a card by its place, with its scene after it: "the
 * Five of Cups: staring at what got spilled". {about} is the topic.
 */
const STORY: Record<string, string[][]> = {
  one: [["{about}your card is {1}."], ["{about}you pulled {1}."], ["{about}the deck gave you {1}."]],
  three: [
    ["{about}it started with {1}. Right now it's {2}.", "And it's heading for {3}."],
    ["{about}you're coming out of {1}. You're standing in {2}.", "Up ahead is {3}."],
    ["{about}first came {1}. Now it's {2}.", "Next comes {3}."],
  ],
  cross: [
    ["{about}the heart of it is {1}. Crossing it is {2}.", "Next up is {6}. You're showing up as {7}.", "And if nothing changes, it ends on {10}."],
    ["{about}this is really about {1}. What's crossing it is {2}.", "Coming up soon is {6}. You're in it as {7}.", "Leave it as it is and it lands on {10}."],
  ],
};

/** A story line as parts: its cards named (pressable on the page), each with its scene. */
function tell(line: string, cards: ReadingCard[], intention: Intention): Part[] {
  const out: Part[] = [];
  const text = upper(line.replace("{about}", ABOUT[intention]));
  for (const bit of text.split(/(\{\d+\})/)) {
    const at = /^\{(\d+)\}$/.exec(bit);
    const c = at ? cards[Number(at[1]) - 1] : undefined;
    if (!c) {
      if (bit) out.push(bit);
      continue;
    }
    const article = articleOf(c.drawn.card);
    if (article) out.push(article);
    out.push({ n: c.n, name: cardName(c.drawn) });
    out.push(`: ${sceneOf(c.drawn.card, c.drawn.reversed)}`);
  }
  // plain words side by side are one piece
  return out.reduce<Part[]>((all, p) => {
    const last = all[all.length - 1];
    if (typeof p === "string" && typeof last === "string") all[all.length - 1] = last + p;
    else all.push(p);
    return all;
  }, []);
}

/** The down low: how it stands in one sentence, the story card by card, and where that leaves you. */
function lowOf(cards: ReadingCard[], spread: Spread, rating: Rating, answer: Answer | null, intention: Intention): Part[][] {
  const drawn = cards.map((c) => c.drawn);
  const ways = STORY[cards.length === 1 ? "one" : spread.key];
  // a kept reading that lost a card's line has no story of its own: how it opens, and where it ends
  const lines = ways ? ways[Number(pickBy(drawn, ways.map((_, i) => String(i)), "story"))] : ["{about}it opens with {1}.", `And it ends on {${cards.length}}.`];
  const story = lines.map((l) => tell(l, cards, intention));
  const close = answer ? answer.close : rating.close;
  const last = story[story.length - 1];
  const end = last[last.length - 1];
  if (typeof end === "string") last[last.length - 1] = `${end} ${close}`;
  return [[answer ? answer.open : rating.open], ...story];
}

/** The parts of the down low as plain text, on one line: the kept copy is read back by its blank lines, so it never holds one. */
export const plain = (paragraphs: Part[][]): string => paragraphs.map((p) => p.map((x) => (typeof x === "string" ? x : x.name)).join("")).join(" ");

/** What a kept reading says under "The reading": its headline, its rating and the down low, on one line. */
export const keptSummary = (r: DetailedReading): string => `${r.title}. ${r.rating.name}, ${r.rating.score} out of 10. ${r.lowText}`;

export function buildReading(laid: Spread, drawn: Drawn[], question: string, intention: Intention = "general", extra: Drawn[] = []): DetailedReading {
  // a kept reading that lost a card's line no longer stands in the places its spread's words are for, so it is read as loose cards
  const spread = PLACES[laid.key]?.length === drawn.length ? laid : { ...laid, key: "" };
  const cards = drawn.map((d, i) => readCard(d, i + 1, PLACES[spread.key]?.[i] ?? "{k}."));
  // kept as "Clarifier 1", the deck's own word for it; on the page it is called what it is
  const clarifiers = extra.map((d, i) => ({ ...readCard(d, cards.length + i + 1, "It clears up: {k}."), extra: true, position: extra.length > 1 ? `Extra card ${i + 1}` : "Extra card" }));
  const rating = rate(spread.key, drawn);
  const answer = intention === "yesno" ? answerOf(drawn, rating.tone) : null;
  const key = keyCard(cards, spread);
  const low = lowOf(cards, spread, rating, answer, intention);
  const { pros, cons } = prosCons(cards, spread);
  return {
    title: key.card.title,
    spreadName: spread.name,
    question,
    intention,
    rating,
    key,
    low,
    lowText: plain(low),
    pros,
    cons,
    noPros: "No card is pulling for you here, so this one runs on your own effort.",
    noCons: "Nothing here is working against you. Enjoy that.",
    steps: stepsOf(cards, spread),
    cards,
    notice: noticeOf(drawn, rating, lensLine(intention, leadOf(drawn))),
    answer,
    clarifiers,
  };
}
