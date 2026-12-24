"use client";

import { useEffect, useRef, useState } from "react";
import { members } from "@/lib/community/api";
import type { MemberCard } from "@/lib/community/types";
import { NotSetUp } from "@/lib/social/api";
import { streams, when, type MyStream, type StreamStatus } from "@/lib/social/streams";
import { badges } from "@/components/community/badges-store";
import { inputClass, miniBtn } from "@/components/form-styles";
import { Avatar } from "@/components/ui";
import { ShowNotes } from "./ShowNotes";
import s from "./social.module.css";

const STATUS: Record<StreamStatus, string> = {
  requested: "Waiting for a check",
  approved: "On the schedule",
  live: "Live now",
  declined: "Not approved",
  cancelled: "Cancelled",
  ended: "Ended",
};
const GUEST: Record<string, string> = { pending: "invited", accepted: "coming", declined: "can't make it" };
const OPEN: StreamStatus[] = ["requested", "approved"];
const MAX_GUESTS = 6;

/**
 * The member's own streams (with their guest list, invites and show notes)
 * and the streams they've been invited onto, to accept or decline.
 * `version` reloads it after a booking. Arriving from a notification
 * (/livestream#yours) scrolls here once it has loaded.
 */
export function YourStreams({ userId, version }: { userId: string; version: number }) {
  const [rows, setRows] = useState<MyStream[] | null>(null);
  const [off, setOff] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [sure, setSure] = useState<string | null>(null);
  const [notes, setNotes] = useState<string | null>(null);
  const box = useRef<HTMLElement>(null);

  useEffect(() => {
    let alive = true;
    streams
      .mine()
      .then((r) => {
        if (!alive) return;
        setRows(r);
        setError(null);
      })
      .catch((e) => {
        if (!alive) return;
        if (e instanceof NotSetUp) {
          setOff(true);
          setRows([]);
        } else setError((e as Error).message);
      });
    return () => {
      alive = false;
    };
  }, [version, tick]);

  const loaded = rows !== null;
  useEffect(() => {
    if (loaded && window.location.hash === "#yours") box.current?.scrollIntoView({ block: "start" });
  }, [loaded]);

  async function act(fn: () => Promise<void>) {
    setError(null);
    try {
      await fn();
      setSure(null);
      setTick((t) => t + 1);
      badges.refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const hosting = (rows ?? []).filter((r) => r.is_host);
  const invited = (rows ?? []).filter((r) => !r.is_host);

  return (
    <section ref={box} id="yours" aria-label="Your streams and invites" className="flex flex-col gap-3 scroll-mt-24">
      {error && <p className="m-0 text-small text-danger-text">{error}</p>}
      <div className="grid gap-4 desk:grid-cols-2 items-start">
        <div className="flex flex-col gap-2">
          <h2 className={s.eyebrow}>Your streams</h2>
          {hosting.length === 0 ? (
            <div className={s.ghost}>
              <p className={s.ghostTitle}>{rows === null ? "Loading…" : "None yet"}</p>
              {off ? "Booking opens soon." : "Streams you've booked show here, with their guest list and your shared planning notes."}
            </div>
          ) : (
            hosting.map((r) => {
              const open = OPEN.includes(r.status);
              const active = open || r.status === "live";
              return (
                <article key={r.id} className={`${s.glass} flex flex-col gap-3 px-4 py-4`}>
                  <header className="flex flex-wrap items-start gap-x-3 gap-y-1">
                    <span className="flex-1 min-w-[180px] flex flex-col gap-[2px]">
                      <span className="font-semibold text-ink-1">{r.title}</span>
                      <span className="num text-tiny text-ink-3">{when(r.starts_at, { end: r.ends_at })}</span>
                      {r.reason && (r.status === "declined" || r.status === "cancelled") && <span className="text-tiny text-ink-3">Why: {r.reason}</span>}
                    </span>
                    <span className={`${s.tag} ${r.status === "approved" || r.status === "live" ? "" : "opacity-70"}`}>{STATUS[r.status]}</span>
                  </header>

                  <div className="flex flex-col gap-2">
                    <p className="m-0 text-tiny text-ink-3">Guests</p>
                    {r.guests.length === 0 && <p className="m-0 text-small text-ink-3">Nobody invited yet.</p>}
                    {r.guests.length > 0 && (
                      <ul className="m-0 p-0 list-none flex flex-wrap gap-2">
                        {r.guests.map((g) => (
                          <li key={g.id} className={`${s.guest} ${g.status === "declined" ? "opacity-55" : ""}`}>
                            <Avatar src={g.avatar} name={g.name ?? "Member"} size={22} />
                            {g.name ?? "A member"}
                            <span className="text-ink-3">· {GUEST[g.status ?? "pending"]}</span>
                            {open && (
                              <button
                                type="button"
                                aria-label={`Take back the invite to ${g.name ?? "this member"}`}
                                onClick={() => act(() => streams.uninvite(r.id, g.id))}
                                className="bg-transparent border-0 p-0 ml-1 text-ink-3 hover:text-ink-1 cursor-pointer"
                              >
                                ×
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                    {open && r.guests.filter((g) => g.status !== "declined").length < MAX_GUESTS && (
                      <GuestPicker exclude={[userId, ...r.guests.map((g) => g.id)]} onPick={(m) => act(() => streams.invite(r.id, m.id))} />
                    )}
                  </div>

                  <footer className="flex flex-wrap gap-2">
                    {active && (
                      <button type="button" className={miniBtn} aria-expanded={notes === r.id} onClick={() => setNotes(notes === r.id ? null : r.id)}>
                        {notes === r.id ? "Hide show notes" : "Show notes"}
                      </button>
                    )}
                    {open &&
                      (sure === r.id ? (
                        <>
                          <button type="button" className={miniBtn} onClick={() => act(() => streams.cancel(r.id))}>
                            Yes, cancel it
                          </button>
                          <button type="button" className={miniBtn} onClick={() => setSure(null)}>
                            Keep it
                          </button>
                        </>
                      ) : (
                        <button type="button" className={miniBtn} onClick={() => setSure(r.id)}>
                          Cancel booking
                        </button>
                      ))}
                  </footer>
                  {notes === r.id && <ShowNotes streamId={r.id} userId={userId} isHost />}
                </article>
              );
            })
          )}
        </div>

        <div className="flex flex-col gap-2">
          <h2 className={s.eyebrow}>Invites</h2>
          {invited.length === 0 ? (
            <div className={s.ghost}>
              <p className={s.ghostTitle}>{rows === null ? "Loading…" : "No invites"}</p>
              When a host invites you onto their stream, it lands here to accept or decline.
            </div>
          ) : (
            invited.map((r) => {
              const coming = r.my_invite === "accepted";
              return (
                <article key={r.id} className={`${s.glass} flex flex-col gap-3 px-4 py-4`}>
                  <header className="flex flex-wrap items-start gap-3">
                    <Avatar src={r.host_avatar} name={r.host_name ?? "Host"} size={34} />
                    <span className="flex-1 min-w-[180px] flex flex-col gap-[2px]">
                      <span className="text-small text-ink-2">
                        <b className="text-ink-1">{r.host_name ?? "A member"}</b> invited you onto <b className="text-ink-1">{r.title}</b>
                      </span>
                      <span className="num text-tiny text-ink-3">
                        {when(r.starts_at, { end: r.ends_at })} · {STATUS[r.status]}
                      </span>
                    </span>
                    {coming && <span className={s.tag}>You&apos;re on</span>}
                  </header>
                  {r.pitch && <p className="m-0 text-small text-ink-3">{r.pitch}</p>}
                  <footer className="flex flex-wrap gap-2">
                    {r.my_invite === "pending" && (
                      <>
                        <button type="button" className={miniBtn} onClick={() => act(() => streams.respond(r.id, true))}>
                          Accept
                        </button>
                        <button type="button" className={miniBtn} onClick={() => act(() => streams.respond(r.id, false))}>
                          Decline
                        </button>
                      </>
                    )}
                    {coming && (
                      <button type="button" className={miniBtn} aria-expanded={notes === r.id} onClick={() => setNotes(notes === r.id ? null : r.id)}>
                        {notes === r.id ? "Hide show notes" : "Show notes"}
                      </button>
                    )}
                    {coming &&
                      OPEN.includes(r.status) &&
                      (sure === r.id ? (
                        <>
                          <button type="button" className={miniBtn} onClick={() => act(() => streams.respond(r.id, false))}>
                            Yes, step down
                          </button>
                          <button type="button" className={miniBtn} onClick={() => setSure(null)}>
                            Stay on
                          </button>
                        </>
                      ) : (
                        <button type="button" className={miniBtn} onClick={() => setSure(r.id)}>
                          Step down
                        </button>
                      ))}
                  </footer>
                  {coming && notes === r.id && <ShowNotes streamId={r.id} userId={userId} isHost={false} />}
                </article>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}

/** Find a member by name and invite them. */
function GuestPicker({ exclude, onPick }: { exclude: string[]; onPick: (m: MemberCard) => void }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<MemberCard[]>([]);
  const searching = q.trim().length >= 2;

  useEffect(() => {
    if (!searching) return;
    let alive = true;
    const t = setTimeout(() => {
      members
        .search(q.trim(), 8)
        .then((r) => alive && setHits(r ?? []))
        .catch(() => alive && setHits([]));
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q, searching]);

  const shown = searching ? hits.filter((m) => !exclude.includes(m.id)).slice(0, 6) : [];

  return (
    <div className="flex flex-col gap-1">
      <input className={inputClass} value={q} maxLength={60} onChange={(e) => setQ(e.target.value)} placeholder="Invite a member: type their name" aria-label="Invite a member" />
      {shown.length > 0 && (
        <ul className="m-0 p-0 list-none flex flex-col gap-1" aria-label="Members">
          {shown.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                onClick={() => {
                  onPick(m);
                  setQ("");
                }}
                className="w-full flex items-center gap-2 rounded-ctrl border border-line-soft bg-transparent px-2 py-[6px] text-left text-small text-ink-2 hover:text-ink-1 hover:border-line-ctrl cursor-pointer"
              >
                <Avatar src={m.avatar} name={m.display_name} size={22} />
                {m.display_name}
                <span className="ml-auto text-tiny text-ink-3">invite</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
