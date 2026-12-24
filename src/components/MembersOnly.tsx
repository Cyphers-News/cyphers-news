import Link from "next/link";
import type { ReactNode } from "react";
import { supabaseServer } from "@/lib/supabase/server";
import { Notice, PageHead } from "@/components/community/ui";

/**
 * A page for members. The signed-in get the page; a guest gets its name,
 * one line on what it does and the way in, and never the tool itself. The
 * check runs on the server, so it sits inside the page's Suspense.
 */
export async function MembersOnly({ title, kicker = "For members", blurb, path, children }: { title: string; kicker?: string; blurb: string; path: string; children: ReactNode }) {
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getClaims();
  if (data?.claims.sub) return <>{children}</>;
  return (
    <div className="flex flex-col gap-4 max-w-[760px]">
      <PageHead kicker={kicker} title={title} />
      <Notice>
        {blurb} It is for members: <Link href={`/login?next=${encodeURIComponent(path)}`}>log in</Link> or <Link href="/signup">join free</Link>.
      </Notice>
    </div>
  );
}
