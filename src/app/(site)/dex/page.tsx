import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { dexForward } from "./forward";

export const metadata: Metadata = { title: "Index" };

/**
 * Only an address now: Saved holds what the Dex held, and
 * every old /dex link is sent on to the tab it meant (forward.ts).
 */
export default function Page({ searchParams }: PageProps<"/dex">) {
  return (
    <Suspense fallback={null}>
      <SendOn searchParams={searchParams} />
    </Suspense>
  );
}

async function SendOn({ searchParams }: { searchParams: PageProps<"/dex">["searchParams"] }): Promise<null> {
  redirect(dexForward(await searchParams) as never);
  return null;
}
