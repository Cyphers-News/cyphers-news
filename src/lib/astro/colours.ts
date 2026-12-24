import type { Body } from "./ephemeris";

/*
 * The astrology colours: every sign has its own colour inside its element's
 * family (fire reds, pinks and gold; earth limes and mint; air ice and blues;
 * water teals), and every planet its own, so a placement can be drawn as a
 * fusion of the two. No purple, orange or brown anywhere on the site.
 */

export const SIGN_COLOUR: Record<string, string> = {
  Aries: "#ff4d6d",
  Leo: "#ffd447",
  Sagittarius: "#ff7eb6",
  Taurus: "#a2ff57",
  Virgo: "#5cf2a0",
  Capricorn: "#d8f75e",
  Gemini: "#a8f4ff",
  Libra: "#9cc8ff",
  Aquarius: "#4d8dff",
  Cancer: "#c4fff4",
  Scorpio: "#12c9b5",
  Pisces: "#45d9ff",
};

export const BODY_COLOUR: Record<Body, string> = {
  sun: "#ffd447",
  moon: "#eaf2ff",
  mercury: "#a8f4ff",
  venus: "#ff8fc8",
  mars: "#ff4d5e",
  jupiter: "#4d8dff",
  saturn: "#c7d2dc",
  uranus: "#3ae1da",
  neptune: "#6fc8ff",
  pluto: "#e8245e",
  node: "#a2ff57",
  snode: "#d8f75e",
  chiron: "#6dffb8",
  lilith: "#ff3d8b",
};

/** The big patterns (a Yod, a Grand Trine…) are pointed out in gold. */
export const GOLD = "#ffd65c";

/** The rising sign and the Midheaven are points, not planets: drawn in near-white. */
export const ANGLE_COLOUR = "#f6ffee";

/** Aspect lines by tone: flowing in blue, tense in red, fused in white. */
export const TONE_COLOUR: Record<string, string> = { soft: "#5cc8ff", hard: "#ff5a6e", neutral: "#f2f7ea", minor: "#93a39a" };

export const signColour = (name: string) => SIGN_COLOUR[name] ?? "#a2ff57";

/** A colour at an opacity, for SVG fills where color-mix is not wanted. */
export function alpha(hex: string, a: number): string {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/(.)/g, "$1$1") : h, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}
