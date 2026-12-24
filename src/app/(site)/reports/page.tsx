import type { Metadata } from "next";
import { Suspense } from "react";
import { MembersOnly } from "@/components/MembersOnly";
import { ReportsHub } from "@/components/astro/ReportsHub";

export const metadata: Metadata = { title: "Reports" };

/** Astrology's Reports tab: every chart reading you saved, filed by person. */
export default function Page() {
  return (
    <Suspense fallback={null}>
      <MembersOnly title="Reports" blurb="Every chart reading you saved, filed by person: yours, each friend's, and your compatibility matches." path="/reports">
        <ReportsHub />
      </MembersOnly>
    </Suspense>
  );
}
