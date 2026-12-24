import type { Metadata } from "next";
import { Suspense } from "react";
import { MembersOnly } from "@/components/MembersOnly";
import { InsightsView } from "@/components/material/InsightsView";

export const metadata: Metadata = { title: "Insights" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <MembersOnly title="Insights" blurb="What your saved history says about you: the numbers and cyphers you keep landing on." path="/insights">
        <InsightsView />
      </MembersOnly>
    </Suspense>
  );
}
