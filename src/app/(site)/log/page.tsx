import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { supabaseServer } from "@/lib/supabase/server";
import { Skeleton } from "@/components/community/ui";
import { LegionView } from "./LegionView";

export const metadata: Metadata = { title: "Log your finds" };

/**
 * The Log (it was Legion; titled "Log your
 * finds"): the phrases members publish, charted by reaction, the leaders, the
 * contributors, and what happened to yours. The old /legion forwards here.
 * The journal of sightings, which used to sit at /log, is My numbers, in Saved (/diary).
 */
export default function LogPage({ searchParams }: PageProps<"/log">) {
  return (
    <Suspense fallback={<Skeleton rows={5} />}>
      <LegionContent searchParams={searchParams} />
    </Suspense>
  );
}

async function LegionContent({ searchParams }: Pick<PageProps<"/log">, "searchParams">) {
  const { tab, saved } = await searchParams;
  if (tab === "mine") redirect("/saved?view=published");
  if (tab === "saved") redirect(saved === "own" ? "/saved?view=history" : "/saved?view=bookmarks");
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getClaims();
  return <LegionView userId={data?.claims.sub ?? null} />;
}
