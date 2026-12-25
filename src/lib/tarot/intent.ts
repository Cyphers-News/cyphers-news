import type { Suit } from "./deck.ts";

/*
 * What a reading is for: picked from the chips before the cards are drawn.
 * An intention changes how the places in the spread are named, adds one line
 * on what each suit means for that part of life, and turns the bottom line
 * into a yes, a no or a not yet when the question is a yes-or-no one. The
 * card text itself stays the same (voice.ts), so a card reads the same
 * whatever you ask.
 */

export type Intention = "general" | "love" | "career" | "money" | "self" | "friends" | "health" | "yesno";

export const INTENTIONS: { key: Intention; label: string; glyph: string; hint: string }[] = [
  { key: "general", label: "General", glyph: "✦", hint: "Whatever's on your mind" },
  { key: "love", label: "Love", glyph: "♡", hint: "Crushes, partners, exes" },
  { key: "career", label: "Career", glyph: "↗", hint: "Work, study, ambitions" },
  { key: "money", label: "Money", glyph: "◎", hint: "Cash, deals, spending" },
  { key: "self", label: "Self", glyph: "☾", hint: "Growth, mood, confidence" },
  { key: "friends", label: "Friends", glyph: "⚭", hint: "Your people and the drama" },
  { key: "health", label: "Wellbeing", glyph: "❀", hint: "Energy, rest, habits" },
  { key: "yesno", label: "Yes / No", glyph: "?", hint: "One card, one straight answer" },
];

export function intentionOf(key: string | null | undefined): Intention {
  return INTENTIONS.some((i) => i.key === key) ? (key as Intention) : "general";
}

export const INTENTION_LABEL = Object.fromEntries(INTENTIONS.map((i) => [i.key, i.label])) as Record<Intention, string>;

/** The three-card spread's places, named for what you asked about. */
export const THREE_PLACES: Record<Intention, [string, string, string]> = {
  general: ["Past", "Present", "Future"],
  love: ["Where you've been", "Where you are", "Where it's going"],
  career: ["What got you here", "Where you stand", "What's next"],
  money: ["The habit behind it", "The situation now", "Where it's heading"],
  self: ["What shaped you", "Who you are right now", "Who you're becoming"],
  friends: ["The history", "The vibe now", "Where it's heading"],
  health: ["What drained you", "Your energy now", "What helps next"],
  yesno: ["Past", "Present", "Future"],
};

/** What a suit means for each part of life, one line. */
const LENS: Record<Exclude<Intention, "general" | "yesno">, Record<Suit | "major", string>> = {
  love: {
    Wands: "In love, Wands are chemistry and chase: who's making the moves.",
    Cups: "Cups in a love reading are the heart of it: real feelings, said or unsaid.",
    Swords: "Swords in love point to the talk you need to have, or the one you're avoiding.",
    Pentacles: "Pentacles in love are about showing up: time, effort, the practical stuff.",
    major: "Majors in a love reading mean this one matters. It's not a fling-level question.",
  },
  career: {
    Wands: "For work, Wands are drive and ambition: the projects that light you up.",
    Cups: "Cups at work are about whether you actually like it, and the people you do it with.",
    Swords: "Swords at work are decisions, office politics and the email you keep drafting.",
    Pentacles: "Pentacles at work are the pay, the skills and the long game.",
    major: "Majors in a career reading mean a big turning point, not just a busy week.",
  },
  money: {
    Wands: "For money, Wands mean hustle: new income from energy you put in.",
    Cups: "Cups and money: what you spend on to feel good. Check that it actually does.",
    Swords: "Swords and money: a decision, a contract, or a talk about who pays for what.",
    Pentacles: "Pentacles are the money suit. Real numbers, real results.",
    major: "Majors in a money reading mean a bigger shift than one payday.",
  },
  self: {
    Wands: "For you, Wands are passion and confidence: what gets you out of bed.",
    Cups: "Cups for you are feelings: what you need emotionally, and what you're carrying.",
    Swords: "Swords for you are your thoughts: the inner voice, kind or not.",
    Pentacles: "Pentacles for you are your body, your routines and feeling secure.",
    major: "Majors here mean a real chapter of growth, not a mood.",
  },
  friends: {
    Wands: "With friends, Wands are plans, adventures and who brings the energy.",
    Cups: "Cups with friends are closeness: who's really there for you.",
    Swords: "Swords with friends point to tension, gossip, or an honest talk that's due.",
    Pentacles: "Pentacles with friends are loyalty: who shows up, and who keeps score.",
    major: "Majors here mean this friendship is changing in a way that matters.",
  },
  health: {
    Wands: "For wellbeing, Wands are energy: movement, motivation and burnout.",
    Cups: "Cups for wellbeing are your emotional health: rest your heart as well as your body.",
    Swords: "Swords for wellbeing are stress and overthinking. Your mind needs a break too.",
    Pentacles: "Pentacles for wellbeing are the basics: sleep, food, routine, your body.",
    major: "Majors here mean a bigger reset. Not a cure-all, and no substitute for a doctor.",
  },
};

/** The line on the suit that leads the spread, for this intention (none for General or Yes/No). */
export function lensLine(intention: Intention, lead: Suit | "major" | null): string {
  if (!lead || intention === "general" || intention === "yesno") return "";
  return LENS[intention][lead];
}
