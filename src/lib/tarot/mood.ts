import type { Card, Suit } from "./deck.ts";

/*
 * How tradition reads each card: good news, mixed, or hard news. The
 * written reading (reading.ts) weighs a spread by it.
 */

/** How tradition reads a card: good, mixed or hard. */
export type Mood = "good" | "mixed" | "hard";

/** The traditional reading of each Major, 0 to XXI. */
const MAJOR_MOOD: Mood[] = [
  "good", "good", "good", "good", "good", "good", "good", "good", "good", "mixed", "good",
  "mixed", "mixed", "mixed", "good", "hard", "hard", "good", "hard", "good", "good", "good",
];

/** The traditional reading of each Minor, Ace to King. */
const MINOR_MOOD: Record<Suit, Mood[]> = {
  Wands: ["good", "good", "good", "good", "hard", "good", "mixed", "good", "mixed", "hard", "good", "good", "good", "good"],
  Cups: ["good", "good", "good", "mixed", "hard", "good", "mixed", "hard", "good", "good", "good", "good", "good", "good"],
  Swords: ["good", "mixed", "hard", "mixed", "hard", "mixed", "hard", "hard", "hard", "hard", "mixed", "mixed", "mixed", "mixed"],
  Pentacles: ["good", "good", "good", "mixed", "hard", "good", "mixed", "good", "good", "good", "good", "good", "good", "good"],
};

/** How tradition reads one card. */
export function cardMood(card: Card): Mood {
  if (card.arcana === "major") return MAJOR_MOOD[card.number];
  return MINOR_MOOD[card.suit as Suit][card.number - 1];
}
