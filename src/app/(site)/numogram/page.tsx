import type { Metadata } from "next";
import { Suspense } from "react";
import { NumogramView } from "@/components/numogram/NumogramView";

export const metadata: Metadata = {
  title: "Numogram",
  description: "The CCRU Numogram in 3D: ten zones, five syzygies, their currents and gates. Decode a name onto it, find the Lemur between two names, make it look your way, and print it.",
};

export default function NumogramPage() {
  return (
    <Suspense fallback={null}>
      <NumogramView />
    </Suspense>
  );
}
