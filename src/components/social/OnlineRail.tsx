"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { members } from "@/lib/community/api";
import { Avatar } from "@/components/ui";
import { usePoll } from "@/components/community/use-poll";
import s from "./social.module.css";

type Row = Awaited<ReturnType<typeof members.online>>[number];

/**
 * Who is on now, as a rail of pulsing rings: everyone active in the last
 * five minutes who shows it (members.online, which honours the "show
 * online" switch and blocks). Refreshed each minute while the tab is open.
 * Going live is a stream's own state, not presence: the stage above the
 * rail shows who is on air.
 */
export function OnlineRail({ userId }: { userId: string }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const load = useCallback(async () => {
    try {
      setRows((await members.online()).filter((m) => m.id !== userId));
    } catch {
      setRows([]);
    }
  }, [userId]);
  usePoll(load, 60_000);

  return (
    <section aria-labelledby="online-now" className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <h2 id="online-now" className={s.eyebrow}>
          <span className={s.dot} aria-hidden="true" />
          Online now
        </h2>
        <span className="num text-tiny text-ink-3">{rows === null ? "…" : `${rows.length} on`}</span>
      </div>
      <div className={s.rail}>
        {rows === null &&
          Array.from({ length: 6 }, (_, i) => (
            <span key={i} className={s.person} aria-hidden="true">
              <span className={s.ringGhost} />
            </span>
          ))}
        {rows?.length === 0 && (
          <p className="m-0 py-4 text-small text-ink-3">Nobody else is on right now. When members are, they ring round here.</p>
        )}
        {rows?.map((m) => (
          <Link key={m.id} href={`/members/${m.id}` as never} className={s.person} title={`${m.display_name} is on now`}>
            <span className={s.ring}>
              <Avatar src={m.avatar} name={m.display_name} size={56} />
            </span>
            <span className={s.personName}>{m.display_name}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
