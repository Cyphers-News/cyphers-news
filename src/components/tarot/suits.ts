import type { CSSProperties } from "react";
import { SUIT_INFO } from "@/lib/tarot/deck";
import type { Tone } from "@/lib/tarot/rating";
import { washOf } from "@/lib/tarot/washes";
import type { Tag } from "@/lib/tarot/weights";

/** The light each suit glows in; fire is crimson here, as in the deck's pictures (the site has no orange). */
export const SUIT_GLOW: Record<string, string> = { Wands: "#ff5266", Cups: "#79adfc", Swords: "#cfd8dc", Pentacles: "#a2ff57" };

export const glowOf = (suit?: string) => (suit ? SUIT_GLOW[suit] : "#a2ff57");

/** What a suit is about, for the line that sums up a reading. */
export const domainOf = (suit: string) => SUIT_INFO[suit as keyof typeof SUIT_INFO]?.domain ?? suit;

/** Each tag in its own colour (weights.ts): greens for you, blues in between, yellow held back, reds against (no purple, orange or brown). */
export const TAG_TINT: Record<Tag["key"], string> = {
  open: "#c4ff6b",
  backs: "#a2ff57",
  leans: "#6dffb8",
  easing: "#3ae1da",
  both: "#bfe6ff",
  pause: "#8fc8ff",
  held: "#ffd447",
  careful: "#ff9aa8",
  pushes: "#ff7f90",
  stop: "#ff5a6e",
};

/** A reading as a whole: go, wait or stop. */
export const TONE_TINT: Record<Tone, string> = { go: "#a2ff57", wait: "#3ae1da", stop: "#ff7384" };

/** A colour for the css that reads it as --c. */
export const tinted = (c: string) => ({ "--c": c }) as CSSProperties;

/** A card's own two colours, for the css that washes a panel or a sleeve in them (--w1, --w2). */
export const washed = (id: string) => {
  const [one, two] = washOf(id);
  return { "--w1": one, "--w2": two } as CSSProperties;
};
