"use client";

import { SavedLibrary } from "@/components/reports/SavedLibrary";
import { AstroStrip } from "./AstroStrip";

/**
 * Astrology's Reports tab: the chart readings you saved, and nothing else.
 * Your own in the first column, each friend in a column of their own,
 * compatibility on its own shelf. New readings are written where they live:
 * topics on Chart › Reading, and Year ahead, Compatibility and the Akashic
 * Records on their own pages.
 */
export function ReportsHub() {
  return (
    <div className="flex flex-col gap-5 max-w-[1180px]">
      <AstroStrip kicker="Astrology" title="Reports" />
      <SavedLibrary scope="astrology" />
    </div>
  );
}
