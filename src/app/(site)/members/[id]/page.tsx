import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { supabaseServer } from "@/lib/supabase/server";
import { Notice, PageHead, Skeleton } from "@/components/community/ui";
import { MemberView } from "./MemberView";

export const metadata: Metadata = { title: "Member" };

/** Every member page depends on who is looking, so it renders on request rather than from a prerendered shell. */
export const instant = false;

/** A member's page: who they are, what they have published, and where you two stand. */
export default function MemberPage({ params }: PageProps<"/members/[id]">) {
  return (
    <Suspense fallback={<Skeleton rows={4} />}>
      <MemberContent params={params} />
    </Suspense>
  );
}

async function MemberContent({ params }: { params: PageProps<"/members/[id]">["params"] }) {
  const { id } = await params;
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getClaims();
  const viewer = data?.claims.sub ?? null;
  if (!viewer) {
    return (
      <div className="flex flex-col gap-4 max-w-[760px]">
        <PageHead kicker="Member" title="Profile" />
        <Notice>
          Member pages are for members. <Link href={`/login?next=${encodeURIComponent(`/members/${id}`)}`}>Log in</Link> or <Link href="/signup">join free</Link>.
        </Notice>
      </div>
    );
  }
  return <MemberView id={id} viewer={viewer} />;
}
