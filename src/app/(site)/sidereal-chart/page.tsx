import type { Metadata } from "next";
import { Suspense } from "react";
import { ChartView } from "@/components/astro/ChartView";

export const metadata: Metadata = { title: "Sidereal chart" };

export default function Page() {
  // the view reads the clock (transits default to now), which must stream in after the shell
  return (
    <Suspense fallback={null}>
      <ChartView mode="sidereal" />
    </Suspense>
  );
}
