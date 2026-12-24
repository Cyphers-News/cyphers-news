import { Suspense } from "react";

import { supabaseServer } from "@/lib/supabase/server";
import { LegionChart } from "@/app/(site)/log/LegionView";
import { SyncPage } from "@/components/sync/SyncPage";
import { bebas, montserrat, robotoMono } from "../../fonts";
import { MatrixPreview } from "../MatrixPreview";
import "../../globals.css";

export default function Tour({ feature }: { feature: "log" | "sync" }) {
  return <div className={`${bebas.variable} ${montserrat.variable} ${robotoMono.variable} site min-h-dvh relative isolate`} inert>
    <div className="fixed inset-0"><MatrixPreview /></div>
    <main className="relative px-6 py-4">
      <Suspense fallback={null}><Content feature={feature} /></Suspense>
    </main>
  </div>;
}

async function Content({ feature }: { feature: "log" | "sync" }) {
  const client = await supabaseServer();
  const { data } = await client.auth.getClaims();
  const userId = data?.claims.sub;
  const props = { userId: userId ?? "preview", preview: !userId };
  return feature === "sync" ? <SyncPage {...props} /> : <LegionChart {...props} />;
}
