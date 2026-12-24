import type { Metadata } from "next";
import { Suspense } from "react";
import { DexTabs } from "@/components/dex/DexTabs";
import { MembersOnly } from "@/components/MembersOnly";

export const metadata: Metadata = {
  title: "Index",
  description: "Your Index: the Log of the numbers that find you, and the numbers you have caught with what each one means to you and the phrases from your saved history that land on it. Private to you.",
};

/** The private Index in Dex remains available at its original address. */
export default function DiaryPage() {
  return (
    <Suspense fallback={null}>
      <MembersOnly title="Index" kicker="Your number book" blurb="Your Index keeps every number that finds you, 2:22 on the clock, a bill that comes to 333, and the numbers you have caught, with what each one means to you and the phrases from your saved history that land on it." path="/diary">
        <DexTabs />
      </MembersOnly>
    </Suspense>
  );
}
