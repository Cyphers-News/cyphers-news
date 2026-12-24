import type { Metadata } from "next";
import { Suspense } from "react";
import { MembersOnly } from "@/components/MembersOnly";
import { CompatView } from "@/components/astro/CompatView";

export const metadata: Metadata = { title: "Compatibility" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <MembersOnly title="Compatibility" blurb="How two names and birth dates read together, cypher by cypher." path="/compatibility">
        <CompatView />
      </MembersOnly>
    </Suspense>
  );
}
