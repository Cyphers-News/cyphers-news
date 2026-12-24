import { SUIT_INFO } from "@/lib/tarot/deck";

/** The light each suit glows in; fire is crimson here, as in the deck's pictures (the site has no orange). */
export const SUIT_GLOW: Record<string, string> = { Wands: "#ff5266", Cups: "#79adfc", Swords: "#cfd8dc", Pentacles: "#a2ff57" };

export const glowOf = (suit?: string) => (suit ? SUIT_GLOW[suit] : "#a2ff57");

/** What a suit is about, for the line that sums up a reading. */
export const domainOf = (suit: string) => SUIT_INFO[suit as keyof typeof SUIT_INFO]?.domain ?? suit;
