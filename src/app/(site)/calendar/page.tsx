import type { Metadata } from "next";
import { Suspense } from "react";
import { MembersOnly } from "@/components/MembersOnly";
import { YearAheadView } from "@/components/year/YearAheadView";

export const metadata: Metadata = { title: "Calendar" };

/** The member's year as a calendar: key days, notes and plans. Its icon is in the top bar, left of Chat. */
export default function Page() {
  return (
    <Suspense fallback={null}>
      <MembersOnly title="Calendar" blurb="Your year as a calendar: your numbers, the sky's dates and your own notes and plans." path="/calendar">
        <YearAheadView />
      </MembersOnly>
    </Suspense>
  );
}
