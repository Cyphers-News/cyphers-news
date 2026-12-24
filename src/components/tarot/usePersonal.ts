"use client";

import { useMemo } from "react";
import { useBirth, useZodiac } from "@/components/astro/birth-store";
import { chartFor } from "@/lib/astro/from-birth";
import type { Drawn } from "@/lib/tarot/deck";
import { useTarotLog } from "@/lib/tarot/log";
import { personalLines, type SunSign } from "@/lib/tarot/personal";

/**
 * The personal lines for a reading (lib/tarot/personal.ts): the member's Sun
 * sign, read from the birth details kept in this browser (only read, never
 * changed) and worked out by the same chart code the astrology pages use, in
 * the zodiac they chose there; and the readings they kept in the tarot log.
 * Pass null cards while there is no reading: nothing is worked out until
 * there is one.
 */
export function usePersonal(cards: Drawn[] | null, clarifiers: Drawn[], at: string, self: string | null): string[] {
  const birth = useBirth();
  const zodiac = useZodiac();
  const log = useTarotLog();
  const wanted = cards !== null;
  const sun = useMemo((): SunSign | null => {
    if (!wanted || !/^\d{4}-\d{2}-\d{2}$/.test(birth.date)) return null;
    const point = chartFor(birth, zodiac)?.points.find((p) => p.body === "sun");
    return point ? { sign: point.sign.name, element: point.sign.element, sidereal: zodiac === "sidereal" } : null;
  }, [wanted, birth, zodiac]);
  return useMemo(() => (cards ? personalLines({ cards, clarifiers, at, self, sun, history: log }) : []), [cards, clarifiers, at, self, sun, log]);
}
