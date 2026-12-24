import type { Metadata } from "next";
import { Suspense } from "react";
import { TarotView } from "@/components/tarot/TarotView";

export const metadata: Metadata = { title: "Tarot" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <TarotView />
    </Suspense>
  );
}
