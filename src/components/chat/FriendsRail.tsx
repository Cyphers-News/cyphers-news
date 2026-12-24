"use client";

import Link from "next/link";
import { useCallback, useState, type ReactNode } from "react";
import { friends } from "@/lib/community/api";
import { usePoll } from "@/components/community/use-poll";
import { Avatar } from "@/components/ui";

type Friend = { id: string; name: string; avatar: string | null; online: boolean };

/**
 * Your friends as a rail of pictures at the top of Chat, the ones on now
 * first with a lime ring: press one to open (or start) the conversation.
 * With no friends yet, the way to Sync, where members are found. `status`
 * sits at the right of its heading row (Chat's live and unread line).
 */
export function FriendsRail({ openId, onPick, status }: { openId: string | null; onPick: (id: string) => void; status?: ReactNode }) {
  const [list, setList] = useState<Friend[] | null>(null);

  const load = useCallback(async () => {
    try {
      const rows = (await friends.list("online", 60)) ?? [];
      const since = Date.now() - 5 * 60 * 1000;
      setList(rows.map((f) => ({ id: f.id, name: f.display_name, avatar: f.avatar, online: !!f.last_active_at && Date.parse(f.last_active_at) >= since })));
    } catch {
      setList([]);
    }
  }, []);
  usePoll(load, 60_000);

  if (list === null) return <div className="h-[86px]">{status && <div className="flex justify-end">{status}</div>}</div>;

  const on = list.filter((f) => f.online).length;

  return (
    <section aria-labelledby="start-chat" className="flex flex-col gap-2 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p id="start-chat" className="eyebrow m-0 flex items-center gap-[0.7em]">
          <span aria-hidden="true" className="text-primary">
            ◆
          </span>
          Start a chat
          <span className="num text-tiny text-ink-4 normal-case tracking-normal">{list.length ? `${list.length} friends${on ? ` · ${on} on now` : ""}` : ""}</span>
        </p>
        {status}
      </div>
      {list.length === 0 ? (
        <p className="m-0 text-small text-ink-3">
          Chats are between friends. <Link href="/sync#friends">Find members on Sync</Link> and add them.
        </p>
      ) : (
        <ul className="m-0 p-0 pb-1 list-none flex gap-4 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {list.map((f) => {
            const open = f.id === openId;
            return (
              <li key={f.id} className="shrink-0">
                <button type="button" onClick={() => onPick(f.id)} aria-pressed={open} title={`Message ${f.name}`} className="w-[64px] flex flex-col items-center gap-[6px] bg-transparent border-0 p-0 cursor-pointer text-ink-2 hover:text-ink-1">
                  <span className={`rounded-full p-[3px] border-2 transition-shadow ${open ? "border-primary shadow-glow" : f.online ? "border-primary" : "border-line"}`}>
                    <Avatar src={f.avatar} name={f.name} size={50} />
                  </span>
                  <span className={`w-full text-micro text-center truncate ${open ? "text-primary" : ""}`}>{f.name}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
