import type { Metadata } from "next";
import { Suspense } from "react";
import { ChartView } from "@/components/astro/ChartView";

export const metadata: Metadata = {
  title: "Astrology",
  description: "Your chart from the site's own ephemeris: the tropical chart, the sidereal chart, the transits moving over it today, and the written reports.",
};

/**
 * Astrology opens straight on your chart (it was a page of three links), in
 * the zodiac the member chose last; a switch flips tropical and sidereal. The
 * strip across the top goes to the transits and the reports, and back.
 */
export default function AstrologyPage() {
  // the view reads the clock (transits default to now), which must stream in after the shell
  return (
    <Suspense fallback={null}>
      <ChartView mode="chart" />
    </Suspense>
  );
}
