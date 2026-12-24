import type { Metadata } from "next";
import { Suspense } from "react";
import { AssistantView } from "@/components/material/AssistantView";

export const metadata: Metadata = { title: "Assistant" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <AssistantView />
    </Suspense>
  );
}
