import { Suspense } from "react";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { Skeleton } from "@/components/community/ui";
import { SavedList } from "@/components/legion/SavedList";

export const metadata = { title: "Saved phrases" };

export default function SavedPage() {
  return <Suspense fallback={<Skeleton rows={5} />}><Library /></Suspense>;
}

async function Library() {
  const { data } = await (await supabaseServer()).auth.getClaims();
  if (!data?.claims.sub) redirect("/login?next=/saved");
  return <SavedList userId={data.claims.sub} />;
}
