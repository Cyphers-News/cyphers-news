"use client";

import Link from "next/link";
import { useCallback, useState, useSyncExternalStore } from "react";
import { members } from "@/lib/community/api";
import type { MemberCard } from "@/lib/community/types";
import { FriendButton } from "@/components/community/FriendButton";
import { useBadges } from "@/components/community/badges-store";
import { Skeleton, When } from "@/components/community/ui";
import { usePoll } from "@/components/community/use-poll";
import { Avatar } from "@/components/ui";
import { FriendsPanel } from "./FriendsPanel";
import { SyncStrip } from "./SyncStrip";
import s from "./sync.module.css";

type Pick = "foryou" | "recent" | "popular" | "active";
type Found = MemberCard & { score: number; why: "online" | "mutual" | "similar" | "recent" | "popular" | "active"; on?: boolean };

const PICKS: { key: Pick; label: string }[] = [
  { key: "foryou", label: "For you" },
  { key: "active", label: "Lately" },
  { key: "popular", label: "Top" },
  { key: "recent", label: "New" },
];

const HIDDEN_KEY = "cyphers.sync.hidden.v1";
const HIDDEN_EVENT = "cyphers:sync-hidden";

function readHidden(): string {
  return window.localStorage.getItem(HIDDEN_KEY) ?? "[]";
}

/** The members you have waved away, kept in this browser so they stay gone. */
function useHidden(): [Set<string>, (id: string) => void] {
  const raw = useSyncExternalStore(
    (cb) => {
      window.addEventListener(HIDDEN_EVENT, cb);
      window.addEventListener("storage", cb);
      return () => {
        window.removeEventListener(HIDDEN_EVENT, cb);
        window.removeEventListener("storage", cb);
      };
    },
    readHidden,
    () => "[]",
  );
  let ids: string[] = [];
  try {
    ids = JSON.parse(raw) as string[];
  } catch {
    ids = [];
  }
  const hide = (id: string) => {
    const next = [id, ...ids.filter((x) => x !== id)].slice(0, 300);
    window.localStorage.setItem(HIDDEN_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(HIDDEN_EVENT));
  };
  return [new Set(ids), hide];
}

/** A name that is one long run of letters flipping case over and over, the mark of a bot sign-up. */
function looksRandom(name: string): boolean {
  if (!/^[A-Za-z]{14,}$/.test(name)) return false;
  let flips = 0;
  for (let i = 1; i < name.length; i++) if ((name[i] === name[i].toUpperCase()) !== (name[i - 1] === name[i - 1].toUpperCase())) flips++;
  return flips >= 6;
}

/** Marks who was active in the last five minutes, worked out when the list arrives, and leaves out bot-like sign-ups. */
function stamp(list: Found[]): Found[] {
  const since = Date.now() - 5 * 60_000;
  return list.filter((m) => !looksRandom(m.display_name)).map((m) => ({ ...m, on: !!m.last_active_at && Date.parse(m.last_active_at) > since }));
}

async function fetchPick(pick: Pick, me: string): Promise<Found[]> {
  if (pick !== "foryou") return stamp((await members.discover(pick, 16)).map((m) => ({ ...m, why: pick })));
  // for you: everyone on right now first (friends among them), then friends of friends, members in the same
  // cyphers, and whoever was on lately. Online members not in the discover lists are friends (it leaves them out).
  const [online, mutual, similar, active] = await Promise.all([
    members.online(24).catch(() => []),
    members.discover("mutual", 12),
    members.discover("similar", 12),
    members.discover("active", 40),
  ]);
  const known = new Map<string, MemberCard & { score: number }>([...mutual, ...similar, ...active].map((m) => [m.id, m]));
  const seen = new Set<string>([me]);
  const out: Found[] = [];
  for (const o of online) {
    if (seen.has(o.id)) continue;
    seen.add(o.id);
    const card = known.get(o.id);
    out.push(card ? { ...card, why: "online" } : { ...o, joined_at: o.last_active_at, state: "friends", mutuals: 0, score: 0, why: "online" });
  }
  for (const [rows, why] of [
    [mutual, "mutual"],
    [similar, "similar"],
    [active, "active"],
  ] as const) {
    for (const m of rows) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      out.push({ ...m, why });
    }
  }
  return stamp(out.slice(0, 24));
}

function Why({ m }: { m: Found }) {
  if (m.why === "online") return <>{m.state === "friends" ? "your friend, on now" : "on now"}</>;
  if (m.why === "mutual") return <>{m.score === 1 ? "1 mutual friend" : `${m.score} mutual friends`}</>;
  if (m.why === "similar") return <>{m.score === 1 ? "decodes in a cypher you use" : `decodes in ${m.score} of your cyphers`}</>;
  if (m.why === "popular") return <>{m.score === 1 ? "1 phrase published" : `${m.score.toLocaleString()} phrases published`}</>;
  if (m.why === "recent")
    return (
      <>
        joined <When iso={m.joined_at} />
      </>
    );
  return m.last_active_at ? (
    <>
      on <When iso={m.last_active_at} />
    </>
  ) : (
    <>a member</>
  );
}



/**
 * People you may know, in a slim column beside the Sync feed
 * (sync.module.css; a short swipeable row above it where the page is
 * narrow): picture, name, why they are suggested and add friend on one
 * line each, four ways to look (for you, on lately, top decoders, new), and
 * a cross on the picture to wave one away for good on this browser. For you
 * starts with everyone on right now (friends too, marked so), their
 * pictures lit, then the suggestions. A small line under the heading counts
 * who is on now, your friends and unread chat, and a fifth tab, Friends,
 * shows your friends, the requests waiting and a member search (`friends`
 * says when it is open, so links to #friends can open it).
 */
export function Suggestions({ userId, friends: showFriends, onFriends }: { userId: string; friends: boolean; onFriends: (open: boolean) => void }) {
  const b = useBadges();
  const [pick, setPick] = useState<Pick>("foryou");
  const [rows, setRows] = useState<{ pick: Pick; list: Found[] } | null>(null);
  const [state, setState] = useState<Record<string, MemberCard["state"]>>({});

  const [hidden, hide] = useHidden();

  const load = useCallback(async () => {
    if (showFriends) return;
    try {
      setRows({ pick, list: await fetchPick(pick, userId) });
    } catch {
      setRows({ pick, list: [] });
    }
  }, [pick, userId, showFriends]);
  // every minute, so who is on stays true
  usePoll(load, 60_000);

  const list = rows?.pick === pick ? rows.list.filter((m) => !hidden.has(m.id)) : null;

  return (
    <section aria-labelledby="suggest-label" className={s.people}>
      <div className={s.peopleHead}>
        <h2 id="suggest-label" className={s.peopleTitle}>
          People you may know
        </h2>
        <SyncStrip
          userId={userId}
          onOnNow={() => {
            onFriends(false);
            setPick("foryou");

          }}
          onFriends={() => onFriends(true)}
        />
        <span className={s.picks} role="group" aria-label="Suggest by">
          {PICKS.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => {
                onFriends(false);
                setPick(p.key);

              }}
              aria-pressed={!showFriends && pick === p.key}
              className={s.pick}
            >
              {p.label}
            </button>
          ))}
          <button type="button" onClick={() => onFriends(true)} aria-pressed={showFriends} aria-controls="friends" className={s.pick}>
            Friends{b.requests > 0 ? ` · ${b.requests}` : ""}
          </button>
        </span>
      </div>

      {showFriends ? (
        <div id="friends" role="region" aria-label="Friends" className={s.friendsBox}>
          <FriendsPanel drop />
        </div>
      ) : list === null ? (
        <Skeleton rows={3} lines={2} bare />
      ) : list.length === 0 ? (
        <p className={s.empty}>{pick === "foryou" ? "No suggestions yet. As your friends add friends and you publish phrases, people turn up here." : "No one new to show here right now."}</p>
      ) : (
        <>
          <ul key={pick} className={s.list} tabIndex={0} aria-label="Suggested members">
            {list.map((m) => (
              <li key={m.id} className={s.person}>
                {m.why !== "online" && (
                  <button type="button" onClick={() => hide(m.id)} aria-label={`Hide ${m.display_name} from suggestions`} title="Not now" className={s.hide}>
                    ×
                  </button>
                )}
                <Link href={`/members/${m.id}` as never} className={s.who}>
                  <span className={s.ring} data-on={m.on || undefined}>
                    <span>
                      <Avatar src={m.avatar} name={m.display_name} size={36} />
                    </span>
                    {m.on && <span aria-label="on now" className={s.onDot} />}
                  </span>
                  <span className={s.text}>
                    <span className={s.name}>{m.display_name}</span>
                    <span className={s.why}>
                      <Why m={m} />
                    </span>
                  </span>
                </Link>
                <span className={s.act}>
                  {(state[m.id] ?? m.state) === "friends" ? (
                    <Link href={`/chat?with=${m.id}` as never} className="text-tiny text-ink-2! no-underline hover:text-primary!">
                      Message ›
                    </Link>
                  ) : (
                    <FriendButton id={m.id} state={state[m.id] ?? m.state} withMessage={false} onChange={(next) => setState((x) => ({ ...x, [m.id]: next }))} />
                  )}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
