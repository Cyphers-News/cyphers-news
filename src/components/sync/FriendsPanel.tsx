"use client";

import {rememberFriends} from "../community/friend-history";
import {useSession} from "../session-store";
import { useCallback, useEffect, useState } from "react";
import { friends, members } from "@/lib/community/api";
import type { FriendCounts, FriendRow, MemberCard, RequestRow } from "@/lib/community/types";
import { inputClass } from "@/components/form-styles";
import { FriendButton } from "@/components/community/FriendButton";
import { Empty, MemberLink, Notice, Skeleton, When } from "@/components/community/ui";
import { usePoll } from "@/components/community/use-poll";
import c from "@/components/community/chart.module.css";
import { Block, Panel, Row } from "@/components/community/Panel";

type Sort = "recent" | "name" | "online";

/**
 * Friends: a search for members at the top, the requests waiting on you,
 * your friends (sorted three ways), and the requests you sent. On Sync it
 * drops down from the Friends tile (`drop`: no card of its own, the tile's
 * panel is the card); elsewhere it is a panel.
 */
export function FriendsPanel({ drop = false }: { drop?: boolean } = {}) {
  const [sort, setSort] = useState<Sort>("recent");
  const [list, setList] = useState<FriendRow[] | null>(null);
  const [incoming, setIncoming] = useState<RequestRow[]>([]);
  const [outgoing, setOutgoing] = useState<RequestRow[]>([]);
  const [counts, setCounts] = useState<FriendCounts | null>(null);
  const [error, setError] = useState<string | null>(null);

  const {userId}=useSession()
  const load = useCallback(async () => {
    try {
      const [l, i, o, k] = await Promise.all([friends.list(sort), friends.requests("incoming"), friends.requests("outgoing"), friends.counts()]);
      rememberFriends(userId,i??[],o??[],l??[])
      setList(l ?? []);
      setIncoming(i ?? []);
      setOutgoing(o ?? []);
      setCounts(k);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [sort,userId]);
  usePoll(load, 60_000);

  // find a member by name: a search as you type, a third of a second after the last key
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ term: string; rows: MemberCard[] } | null>(null);
  const term = q.trim();
  useEffect(() => {
    if (!term) return;
    const t = setTimeout(() => {
      members
        .search(term)
        .then((r) => setFound({ term, rows: r ?? [] }))
        .catch((e) => setError((e as Error).message));
    }, 300);
    return () => clearTimeout(t);
  }, [term]);
  const results = term && found?.term === term ? found.rows : null;

  const pill = (k: Sort, label: string) => (
    <button key={k} type="button" onClick={() => setSort(k)} aria-pressed={sort === k} className={`${c.tab} ${c.tabSm} ${sort === k ? c.tabOn : ""}`}>
      {label}
    </button>
  );
  const mutual = (n: number) => (n ? ` · ${n} mutual` : "");

  const body = (
    <>
      <input id="find-members" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a member by name" aria-label="Find a member" autoComplete="off" className={`${inputClass} text-small py-[0.55em]`} />
      {error && <Notice tone="bad">{error}</Notice>}

      {results !== null && (
        <Block title={`Found · ${results.length}`}>
          {results.length === 0 ? (
            <Empty>No member by that name.</Empty>
          ) : (
            <ul className="m-0 p-0 list-none">
              {results.map((m) => (
                <Row
                  key={m.id}
                  who={<MemberLink id={m.id} name={m.display_name} avatar={m.avatar} size={30} online={m.last_active_at} />}
                  meta={
                    <>
                      joined <When iso={m.joined_at} />
                      {mutual(m.mutuals)}
                    </>
                  }
                  action={
                    <FriendButton
                      id={m.id}
                      state={m.state}
                      onChange={(st) => {
                        setFound((f) => (f ? { ...f, rows: f.rows.map((x) => (x.id === m.id ? { ...x, state: st } : x)) } : f));
                        void load();
                      }}
                    />
                  }
                />
              ))}
            </ul>
          )}
        </Block>
      )}

      {incoming.length > 0 && (
        <Block title={`Waiting on you · ${incoming.length}`}>
          <ul className="m-0 p-0 list-none">
            {incoming.map((r) => (
              <Row
                key={r.id}
                who={<MemberLink id={r.id} name={r.display_name} avatar={r.avatar} size={30} />}
                meta={
                  <>
                    asked <When iso={r.asked_at} />
                    {mutual(r.mutuals)}
                  </>
                }
                action={<FriendButton id={r.id} state="received" onChange={() => void load()} />}
              />
            ))}
          </ul>
        </Block>
      )}

      <Block
        title="Your friends"
        right={
          <span className={c.tabs} role="group" aria-label="Sort friends">
            {pill("recent", "Recent")}
            {pill("name", "Name")}
            {pill("online", "Online")}
          </span>
        }
      >
        {list === null ? (
          <Skeleton rows={3} lines={1} />
        ) : list.length === 0 ? (
          <Empty>No friends yet. Find a member above, or on the row of who is on now, and add them.</Empty>
        ) : (
          <ul className="m-0 p-0 list-none">
            {list.map((f) => (
              <Row
                key={f.id}
                who={<MemberLink id={f.id} name={f.display_name} avatar={f.avatar} size={30} online={f.last_active_at} />}
                meta={
                  <>
                    since <When iso={f.since} />
                    {mutual(f.mutuals)}
                  </>
                }
                action={<FriendButton id={f.id} state="friends" onChange={() => void load()} />}
              />
            ))}
          </ul>
        )}
      </Block>

      {outgoing.length > 0 && (
        <Block title={`Sent · ${outgoing.length}`}>
          <ul className="m-0 p-0 list-none">
            {outgoing.map((r) => (
              <Row
                key={r.id}
                who={<MemberLink id={r.id} name={r.display_name} avatar={r.avatar} size={30} />}
                meta={
                  <>
                    sent <When iso={r.asked_at} />
                  </>
                }
                action={<FriendButton id={r.id} state="sent" onChange={() => void load()} />}
              />
            ))}
          </ul>
        </Block>
      )}
    </>
  );

  if (drop) return <div className="flex flex-col gap-3">{body}</div>;
  return (
    <Panel id="friends" label="Friends" count={counts?.friends}>
      {body}
    </Panel>
  );
}
