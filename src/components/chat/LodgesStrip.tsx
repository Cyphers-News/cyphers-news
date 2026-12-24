"use client";

import { useCallback, useState } from "react";
import { forum } from "@/lib/community/api";
import type { ForumTopic } from "@/lib/community/types";
import { When } from "@/components/community/ui";
import { usePoll } from "@/components/community/use-poll";
import c from "./chat.module.css";

const FIRST = 6;

export function LodgesStrip({ current, onOpen }: { current: string | null; onOpen: (id: string) => void }) {
  const [lodges, setLodges] = useState<ForumTopic[] | null>(null);

  const load = useCallback(async () => {
    try {
      setLodges(await forum.topics());
    } catch {
      setLodges((l) => l ?? []);
    }
  }, []);
  usePoll(load, 60_000);

  const recent = lodges ? [...lodges].sort((a, b) => (b.last_message_at ?? "").localeCompare(a.last_message_at ?? "")).slice(0, FIRST) : null;
  const unread = lodges?.reduce((n, t) => n + t.unread_count, 0) ?? 0;

  return (
    <div className={c.head}>
      <section aria-labelledby="lodges-title" className={c.strip}>
        <div className={c.label}>
          <h2 id="lodges-title" className={c.eyebrow}>
            Lodges
          </h2>
          <span className={c.sub}>
            {lodges ? `${lodges.length} open` : "…"}
            {unread > 0 && <span className={c.badge}>{unread} new</span>}
          </span>
        </div>
        <ul className={c.rail}>
          {recent === null ? (
            <li className={c.wait}>Opening the lodges…</li>
          ) : (
            recent.map((t) => (
              <li key={t.id}>
                <button type="button" onClick={() => onOpen(t.id)} aria-pressed={current === t.id} className={c.lodge}>
                  <span aria-hidden="true" className={c.icon}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M4 20V9l8-5 8 5v11" />
                      <path d="M10 20v-6h4v6" />
                    </svg>
                  </span>
                  <span className={c.text}>
                    <span className={c.name}>{t.title}</span>
                    <span className={c.why}>
                      {t.message_count} {t.message_count === 1 ? "reply" : "replies"} · <When iso={t.last_message_at} />
                    </span>
                  </span>
                  {t.unread_count > 0 && <span className={c.badge}>{t.unread_count}</span>}
                </button>
              </li>
            ))
          )}
          <li>
            <button type="button" onClick={() => onOpen("all")} aria-pressed={current === "all"} className={c.all}>
              <span>{lodges && lodges.length > FIRST ? `All ${lodges.length}` : "All lodges"}</span>
              <span className={c.why}>+ open one</span>
            </button>
          </li>
        </ul>
      </section>
    </div>
  );
}
