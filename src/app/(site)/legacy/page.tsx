import type { Metadata } from "next";
import { Suspense } from "react";
import { MembersOnly } from "@/components/MembersOnly";
import { LegacyHub } from "@/components/legacy/LegacyHub";
import { SectionTabs } from "@/components/nav/SectionTabs";

export const metadata: Metadata = { title: "Legacy" };

/*
 * Legacy: your soul through lifetimes. The Akashic Records are its main
 * part (the old /akashic-records forwards here, ?tab= and all), with every
 * other reading of you beside them; Reports, the tab beside it, holds every
 * reading you saved. For members, as the Akashic Records were.
 */
export default function LegacyPage() {
  // the hub reads the clock and the browser's stores, which must stream in after the shell
  return (
    <div className="flex flex-col gap-4">
      <SectionTabs label="Legacy" set="legacy" />
      <Suspense fallback={null}>
        <MembersOnly kicker="Legacy" title="Your soul through lifetimes" blurb="Your Akashic Records (your soul energy and the past lives you sense) beside what your numbers, your chart and your cards say, and every reading you saved." path="/legacy">
          <LegacyHub />
        </MembersOnly>
      </Suspense>
    </div>
  );
}
