import type { Metadata } from "next";
import { Suspense } from "react";
import { MembershipView } from "@/components/account/MembershipView";

export const metadata: Metadata = { title: "Membership" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <MembershipView />
    </Suspense>
  );
}
