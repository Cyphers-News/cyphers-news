"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSession } from "@/components/session-store";
import { Tabs } from "@/components/community/ui";
import { alertClass, hintClass, inputClass, miniBtn, primaryBtn } from "@/components/form-styles";
import { forum, friends, groups } from "@/lib/community/api";
import { destHref, sendCard, tidyCard, type Dest, type ShareCard } from "@/lib/share/cards";
import { ShareCardView } from "./ShareCardView";
import s from "./share.module.css";

type Place = { dest: Dest; id: string; name: string; sub: string; avatar: string | null };

const TAB_WORD: Record<Dest, string> = { chat: "Friends", group: "Groups", lodge: "Lodges" };

/**
 * Send a card into a chat with a friend, a group chat or a lodge: the
 * card as it will look, where to send it, then Send. A Log entry's place
 * and note go only when ticked. Nothing is sent until Send is pressed.
 */
export function ShareSheet({ card, onClose }: { card: ShareCard; onClose: () => void }) {
  const session = useSession();
  const [tab, setTab] = useState<Dest>("chat");
  const [places, setPlaces] = useState<Record<Dest, Place[] | null>>({ chat: null, group: null, lodge: null });
  const [hasGroups, setHasGroups] = useState(true);
  const [q, setQ] = useState("");
  const [pick, setPick] = useState<Place | null>(null);
  const [withWhere, setWithWhere] = useState(false);
  const [withNote, setWithNote] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ place: Place; asText: boolean } | null>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // where it can go: friends, group chats (when they are switched on) and lodges
  useEffect(() => {
    if (session.status !== "in") return;
    let live = true;
    friends
      .list("recent", 200)
      .then((rows) => live && setPlaces((p) => ({ ...p, chat: (rows ?? []).map((f) => ({ dest: "chat" as const, id: f.id, name: f.display_name, sub: f.username ? `@${f.username}` : "", avatar: f.avatar })) })))
      .catch((e: Error) => live && setError(e.message));
    groups
      .list()
      .then((rows) => {
        if (!live) return;
        if (rows === null) setHasGroups(false);
        setPlaces((p) => ({ ...p, group: (rows ?? []).filter((g) => !g.archived).map((g) => ({ dest: "group" as const, id: g.id, name: g.title, sub: `${g.member_count} in it`, avatar: null })) }));
      })
      .catch(() => live && setPlaces((p) => ({ ...p, group: [] })));
    forum
      .topics(100)
      .then((rows) => live && setPlaces((p) => ({ ...p, lodge: (rows ?? []).map((t) => ({ dest: "lodge" as const, id: t.id, name: t.title, sub: "lodge", avatar: null })) })))
      .catch(() => live && setPlaces((p) => ({ ...p, lodge: [] })));
    return () => {
      live = false;
    };
  }, [session.status]);

  // what goes: a Log entry's place and note only when ticked
  const outgoing = useMemo<ShareCard | null>(() => {
    const c = card.kind === "log" ? { ...card, where: withWhere ? card.where : null, note: withNote ? card.note : null } : card;
    return tidyCard(c);
  }, [card, withWhere, withNote]);

  const shown = useMemo(() => {
    const list = places[tab];
    if (!list) return null;
    const term = q.trim().toLowerCase();
    return term ? list.filter((p) => p.name.toLowerCase().includes(term) || p.sub.toLowerCase().includes(term)) : list;
  }, [places, tab, q]);

  async function send() {
    if (!pick || !outgoing || busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await sendCard(pick.dest, pick.id, outgoing);
      setSent({ place: pick, asText: r.asText });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const tabs = (["chat", "group", "lodge"] as Dest[]).filter((d) => d !== "group" || hasGroups).map((d) => ({ key: d, label: TAB_WORD[d], count: places[d]?.length || undefined }));

  return (
    <>
      <div className={s.scrim} aria-hidden="true" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-labelledby="share-sheet-title" className={s.sheet}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className={s.eyebrow}>Share card</p>
            <h2 id="share-sheet-title" className="display m-0 mt-2 text-[2rem] leading-none">
              {sent ? "Sent" : "Send to a chat"}
            </h2>
          </div>
          <button ref={closeBtn} type="button" onClick={onClose} aria-label="Close" className="bg-transparent border-0 text-ink-3 hover:text-ink-1 text-[1.4rem] leading-none cursor-pointer p-1">
            ×
          </button>
        </div>

        {outgoing ? <ShareCardView card={outgoing} preview /> : <p className={`${alertClass} m-0`}>This one cannot go on a card: 80 letters a phrase at most, and numbers under a billion.</p>}

        {card.kind === "log" && (card.where || card.note) && !sent && (
          <div className={s.include}>
            <span className="microcap text-ink-3">Also send</span>
            {card.where && (
              <label>
                <input type="checkbox" checked={withWhere} onChange={(e) => setWithWhere(e.target.checked)} /> Where it was
              </label>
            )}
            {card.note && (
              <label>
                <input type="checkbox" checked={withNote} onChange={(e) => setWithNote(e.target.checked)} /> My note
              </label>
            )}
          </div>
        )}

        {session.status === "out" ? (
          <p className={`${hintClass} m-0`}>
            <Link href="/login">Log in</Link> to send cards to your friends and the lodges.
          </p>
        ) : sent ? (
          <div className="flex flex-col gap-3">
            <p className="m-0 text-small text-ink-1">
              Sent to <strong>{sent.place.name}</strong> ✓
              {sent.asText && <span className="text-ink-3"> It shows as a text message until cards are switched on.</span>}
            </p>
            <div className="flex flex-wrap gap-2">
              <Link href={destHref(sent.place.dest, sent.place.id) as never} className={`${primaryBtn} ${s.goLink}`} onClick={onClose}>
                Open the chat
              </Link>
              <button type="button" className={miniBtn} onClick={onClose}>
                Done
              </button>
            </div>
          </div>
        ) : (
          <>
            <Tabs label="Where to send it" value={tab} onChange={(d) => (setTab(d), setPick(null))} items={tabs} />
            <input className={inputClass} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tab === "lodge" ? "Find a lodge" : tab === "group" ? "Find a group" : "Find a friend"} aria-label="Search" />
            {shown === null ? (
              <p className={`${hintClass} m-0`}>Loading…</p>
            ) : shown.length === 0 ? (
              <p className={`${hintClass} m-0`}>{q ? "Nothing by that name." : tab === "chat" ? "Add friends to send them cards." : tab === "group" ? "You are not in a group chat yet." : "No lodges yet."}</p>
            ) : (
              <ul className={s.list} aria-label={TAB_WORD[tab]}>
                {shown.map((p) => (
                  <li key={`${p.dest}-${p.id}`}>
                    <button type="button" className={s.pick} aria-pressed={pick?.id === p.id && pick.dest === p.dest} onClick={() => setPick(p)}>
                      {p.avatar ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.avatar} alt="" className={s.avatar} />
                      ) : (
                        <span aria-hidden="true" className={s.avatar}>
                          {p.dest === "lodge" ? "◆" : p.name.slice(0, 1).toUpperCase()}
                        </span>
                      )}
                      <span className="min-w-0 truncate">{p.name}</span>
                      {p.sub && <span className={s.pickSub}>{p.sub}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {error && <p className={`${alertClass} m-0`}>{error}</p>}
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className={primaryBtn} disabled={!pick || !outgoing || busy} onClick={send}>
                {busy ? "Sending…" : pick ? `Send to ${pick.name}` : "Pick where to send it"}
              </button>
              <span className={hintClass}>The chat rules apply to cards too.</span>
            </div>
          </>
        )}
      </div>
    </>
  );
}
