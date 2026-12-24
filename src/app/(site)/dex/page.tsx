import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

export const metadata: Metadata = { title: "Index" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * "Dex" is the Index's shortcut now: /dex lands on the Index. What the Dex held, the Log
 * of sightings and the caught numbers, is the Index (/diary), so the old
 * /dex?tab=log and /dex?tab=numbers links land there.
 */
export default function Page({ searchParams }: PageProps<"/dex">) {
  return (
    <Suspense fallback={null}>
      <SendOn searchParams={searchParams} />
    </Suspense>
  );
}

async function SendOn({ searchParams }: { searchParams: PageProps<"/dex">["searchParams"] }): Promise<null> {
  const asked = await searchParams;
  const tab = one(asked.tab);
  if (one(asked.view)==="diary" || tab==="diary") redirect("/diary");
  // /dex?view=cyphers opens the Index on its Cyphers view
  redirect((tab === "log" || tab === "numbers" ? `/diary?tab=${tab}` : one(asked.view) === "cyphers" ? "/almanac?view=cyphers" : "/almanac") as never);
  return null;
}
