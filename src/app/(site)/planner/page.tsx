import type { Metadata } from "next";
import { Suspense } from "react";
import { MembersOnly } from "@/components/MembersOnly";
import { PlannerView } from "@/components/planner/PlannerView";

export const metadata: Metadata = { title: "Planner" };

export default function Page() {
  // the view reads the clock (what is due today) and the browser's stores, which must stream in after the shell
  return (
    <Suspense fallback={null}>
      <MembersOnly title="Planner" blurb="Plan your days by their numbers: what each date adds up to, and what is due." path="/planner">
        <PlannerView />
      </MembersOnly>
    </Suspense>
  );
}
