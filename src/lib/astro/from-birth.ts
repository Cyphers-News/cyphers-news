import type { Birth } from "@/components/astro/birth-store";
import { computeChart, type Chart, type HouseSystem, type Zodiac } from "./chart";
import { zonedToUtc } from "./time";

/** The UTC instant of a birth, noon local when the time is unknown. */
export function birthInstant(b: Birth): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date)) return null;
  const [y, m, d] = b.date.split("-").map(Number);
  const [hh, mm] = b.timeKnown && /^\d{2}:\d{2}$/.test(b.time) ? b.time.split(":").map(Number) : [12, 0];
  return zonedToUtc(y, m, d, hh, mm, b.zone || "UTC");
}

/** The chart for a birth, or null when the date is missing. */
export function chartFor(b: Birth, zodiac: Zodiac = "tropical", houses: HouseSystem = "whole"): Chart | null {
  const when = birthInstant(b);
  if (!when) return null;
  const place = b.lat !== null && b.lon !== null;
  return computeChart({ when, latitude: place ? b.lat! : undefined, longitude: place ? b.lon! : undefined, timeKnown: b.timeKnown, zodiac, houses });
}

/** Age in whole years on a date. */
export function ageOn(b: Birth, on: Date): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date)) return null;
  const [y, m, d] = b.date.split("-").map(Number);
  let age = on.getFullYear() - y;
  if (on.getMonth() + 1 < m || (on.getMonth() + 1 === m && on.getDate() < d)) age--;
  return age;
}
