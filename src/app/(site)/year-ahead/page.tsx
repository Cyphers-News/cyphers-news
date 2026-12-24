import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

export const metadata: Metadata = { title: "Calendar" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** The year ahead is the Calendar now: old links, the Legacy hub's and saved reports' included, land there with their month and day. */
export default function Page({ searchParams }: PageProps<"/year-ahead">) {
  return (
    <Suspense fallback={null}>
      <SendOn searchParams={searchParams} />
    </Suspense>
  );
}

async function SendOn({ searchParams }: { searchParams: PageProps<"/year-ahead">["searchParams"] }): Promise<null> {
  const sp = await searchParams;
  const q = new URLSearchParams();
  for (const k of ["m", "d"]) {
    const v = one(sp[k]);
    if (v) q.set(k, v);
  }
  redirect(`/calendar${q.size ? `?${q}` : ""}` as never);
  return null;
}
