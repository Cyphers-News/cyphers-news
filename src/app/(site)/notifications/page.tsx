import type { Metadata } from "next";
import { Suspense } from "react";
import { supabaseServer } from "@/lib/supabase/server";
import { Skeleton } from "@/components/community/ui";
import { NotificationsView } from "./NotificationsView";

export const metadata: Metadata = { title: "Notifications" };

/** Notifications: everything that happened to you, on its own page (the bell in the Social panel). */
export default function NotificationsRoute() {
  return (
    <Suspense fallback={<Skeleton rows={4} />}>
      <NotificationsContent />
    </Suspense>
  );
}

async function NotificationsContent() {
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getClaims();
  return (
    <NotificationsView userId={data?.claims.sub ?? null} />
  );
}
