import {redirect} from "next/navigation";
import type { Metadata } from "next";
import { Suspense } from "react";
import { supabaseServer } from "@/lib/supabase/server";
import { Skeleton } from "@/components/community/ui";
import { ChatView } from "./ChatView";

export const metadata: Metadata = { title: "Chat" };

export default function ChatRoute({searchParams}:PageProps<"/chat">) {
 return <Suspense fallback={<Skeleton rows={4} />}><ChatContent searchParams={searchParams}/></Suspense>
}
async function ChatContent({searchParams}:Pick<PageProps<"/chat">,"searchParams">) {
 const {lodge}=await searchParams
 if(typeof lodge==="string"&&lodge)redirect(`/sync?lodge=${encodeURIComponent(lodge)}` as never)
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getClaims();
  return (
    <ChatView userId={data?.claims.sub ?? null} />
  );
}
