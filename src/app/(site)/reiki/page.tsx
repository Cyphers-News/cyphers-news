import type { Metadata } from "next";
import { Suspense } from "react";
import { MembersOnly } from "@/components/MembersOnly";
import { ReikiView } from "@/components/reiki/ReikiView";

export const metadata: Metadata = { title: "Reiki" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <MembersOnly title="Reiki" blurb="The seven centres, what sits in each, and a guided self-session you can time." path="/reiki">
        <ReikiView />
      </MembersOnly>
    </Suspense>
  );
}
