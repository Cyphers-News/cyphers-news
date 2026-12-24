"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { members } from "@/lib/community/api";
import { Avatar } from "@/components/ui";
import { usePoll } from "@/components/community/use-poll";

type Row = Awaited<ReturnType<typeof members.online>>[number];

/** As many faces as sit in one short row; the count says the rest. */
const FACES = 7;

/**
 * Who is on now, beside the News masthead. It is the same list as Sync's Online now (members.online): only
 * members who show they are online, never anyone who has blocked you, and
 * only for members. It says "on Cyphers now", not "on News", on purpose:
 * the database keeps when a member was last active, not which page they
 * are on, so naming News would claim more than it knows.
 */
export function OnNow({ userId }: { userId: string }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const load = useCallback(async () => {
    try {
      setRows((await members.online()).filter((m) => m.id !== userId));
    } catch {
      setRows([]);
    }
  }, [userId]);
  usePoll(load, 60_000);

  if (!rows || rows.length === 0) return null;
  const shown = rows.slice(0, FACES);
  return (
    <Link href="/sync" className="group min-w-0 self-center flex items-center gap-2.5 no-underline text-tiny text-ink-2 hover:text-ink-1" title={rows.map((m) => m.display_name).join(", ")}>
      <span className="flex items-center pl-1.5" aria-hidden="true">
        {shown.map((m) => (
          <span key={m.id} className="-ml-1.5 rounded-full ring-2 ring-[var(--page-base)]">
            <Avatar src={m.avatar} name={m.display_name} size={24} />
          </span>
        ))}
      </span>
      <span>
        <span className="inline-block w-1.5 h-1.5 rounded-full bg-primary shadow-[0_0_8px_var(--cyphers-primary)] mr-1.5 align-middle" aria-hidden="true" />
        {rows.length === 1 ? `${rows[0].display_name} is on Cyphers now` : `${rows.length} members on Cyphers now`}
        <span className="text-ink-4 group-hover:text-ink-2"> · Sync ›</span>
      </span>
    </Link>
  );
}
