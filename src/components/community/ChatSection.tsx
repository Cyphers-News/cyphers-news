"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { chat, members } from "@/lib/community/api";
import { MESSAGE_MAX, messageProblem } from "@/lib/community/precheck";
import type { ChatMessage, ChatThread } from "@/lib/community/types";
import { miniBtn } from "@/components/form-styles";
import { Avatar } from "@/components/ui";
import { badges } from "./badges-store";
import { ChatPhoto, usePhotos } from "./ChatPhoto";
import { ReportForm } from "./ReportForm";
import { quickOnes, ReactionBoxes, useMessageReactions } from "./ReactionBoxes";
import { Composer, Confirm, Empty, MemberLink, Notice, Skeleton, When } from "./ui";
import { useAboveKeyboard } from "./use-above-keyboard";
import { usePoll } from "./use-poll";
import s from "./message.module.css";
import { onlyPhoto, sendChatPhoto } from "@/lib/uploads/chat-photos";
import { cardsFor, mayCarryCard, type ShareCard } from "@/lib/share/cards";
import { ShareCardView } from "@/components/share/ShareCardView";
import { gifInLine, withGif, type Gif } from "@/lib/community/gifs";
import { WordsAndGif } from "./GifPick";

/**
 * Direct messages between friends: the list of conversations (useThreads +
 * ThreadList) and one conversation open (Conversation), laid out by the Chat
 * page (components/chat/ChatPage). Plain text, with a photo beside it when
 * there is one; the database filters every message and keeps the copy a
 * report refers to.
 */

export function useThreads() {
  const [threads, setThreads] = useState<ChatThread[] | null>(null);
  const [archived, setArchived] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setThreads((await chat.threads(archived)) ?? []);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [archived]);

  usePoll(reload, 20_000);
  return { threads, archived, setArchived, error, reload };
}

/** In a list, in the place of a chat's last line, when a message to it did not go. */
export const NOT_SENT = "Not sent. Open to try again.";

/** The conversations, newest first, each with its last line and unread count. */
export function ThreadList({ userId, threads, withId, onOpen }: { userId: string; threads: ChatThread[] | null; withId: string | null; onOpen: (id: string) => void }) {
  const unsent = useUnsent();
  if (threads === null) return <Skeleton rows={3} />;
  if (threads.length === 0) return <Empty>No conversations yet. Message a friend from their page.</Empty>;
  return (
    <ul className="m-0 p-0 list-none flex flex-col gap-[2px] overflow-y-auto max-h-[52dvh]">
      {threads.map((t) => {
        const open = t.friend_id === withId;
        const failed = !open && unsent.includes(`${userId} ${t.friend_id}`);
        return (
          <li key={t.friend_id}>
            <button
              type="button"
              onClick={() => onOpen(t.friend_id)}
              aria-current={open ? "true" : undefined}
              className={`w-full text-left flex items-center gap-3 px-2 py-2 rounded-tile border-0 cursor-pointer ${open ? "bg-lime-soft" : "bg-transparent hover:bg-raised"}`}
            >
              <Avatar src={t.avatar} name={t.display_name} size={36} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className={`truncate text-small ${t.unread ? "text-ink-1 font-semibold" : "text-ink-2"}`}>{t.display_name}</span>
                  <When iso={t.last_at} className="ml-auto" />
                </span>
                <span className={`block truncate text-tiny ${failed ? "text-danger-text" : t.unread ? "text-ink-2" : "text-ink-4"}`}>{failed ? NOT_SENT : t.last_body ? gifInLine(t.last_body) : "No messages yet"}</span>
              </span>
              {t.unread > 0 && <span className="shrink-0 num text-micro text-on-primary bg-primary rounded-full px-[0.6em] leading-[1.7] shadow-glow-button">{t.unread}</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export type Other = { id: string; name: string; avatar: string | null; online: string | null; archived: boolean };

/** The member on the other side of a conversation: from the thread list, else fetched (a conversation opened from their page may have no thread yet). */
export function useOther(withId: string | null, threads: ChatThread[] | null): Other | null {
  const [extra, setExtra] = useState<{ id: string; name: string; avatar: string | null } | null>(null);
  const needsExtra = !!withId && threads !== null && !threads.some((t) => t.friend_id === withId);
  useEffect(() => {
    if (!needsExtra || !withId) return;
    let alive = true;
    members
      .profile(withId)
      .then((p) => alive && p && setExtra({ id: p.id, name: p.display_name, avatar: p.avatar }))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [needsExtra, withId]);

  const t = threads?.find((x) => x.friend_id === withId);
  if (t) return { id: t.friend_id, name: t.display_name, avatar: t.avatar, online: t.last_active_at, archived: t.archived };
  if (extra && extra.id === withId) return { id: extra.id, name: extra.name, avatar: extra.avatar, online: null, archived: false };
  return null;
}

/** What stands in the message box of a conversation; `failed` is why its last message did not go. */
type MessageBox<M> = { text: string; photo: File | null; gif: Gif | null; replyTo: M | null; busy: boolean; failed: string | null };
const kept = new Map<string, MessageBox<unknown>>();
const watching = new Set<() => void>();
const watch = (tell: () => void) => {
  watching.add(tell);
  return () => void watching.delete(tell);
};

const unsent = () => [...kept].flatMap(([key, box]) => (box.failed ? [key] : [])).join(" / ");
/** The keys of the boxes whose message did not go, so the list beside an open chat can say so. */
export const useUnsent = () => useSyncExternalStore(watch, unsent, () => "");

/**
 * The message box of one conversation, by a key that names the member too.
 * It is kept out here because opening another chat takes this one off the
 * page while its photo may still be going: should that fail, the words, the
 * photo and the reason are in the box when its chat is opened again.
 */
export function useMessageBox<M extends { id: string }>(key: string, draft = "") {
  const [first] = useState<MessageBox<M>>({ text: draft, photo: null, gif: null, replyTo: null, busy: false, failed: null });
  /** Whether this is its first time on the page, when a stored draft has more to say than what is kept here. */
  const [fresh] = useState(() => !kept.has(key));
  const now = useCallback(() => (kept.get(key) as MessageBox<M> | undefined) ?? first, [key, first]);
  const box = useSyncExternalStore(watch, now, () => first);

  const change = useCallback(
    (to: Partial<MessageBox<M>>) => {
      const next = { ...now(), ...to };
      // cleared away by hand: why it did not go no longer matters
      if (!next.text.trim() && !next.photo && !next.gif) next.failed = null;
      kept.set(key, next);
      for (const tell of watching) tell();
      return next;
    },
    [key, now],
  );
  const setText = useCallback((text: string) => void change({ text }), [change]);
  const setPhoto = useCallback((photo: File | null) => void change({ photo }), [change]);
  const setGif = useCallback((gif: Gif | null) => void change({ gif }), [change]);
  const setReplyTo = useCallback((replyTo: M | null) => void change({ replyTo }), [change]);

  /** Send what stands in the box. Resolves to what is left in it, or null when it did not go. */
  const deliver = async (going: () => Promise<unknown>) => {
    change({ busy: true, failed: null });
    try {
      await going();
    } catch (e) {
      change({ busy: false, failed: (e as Error).message });
      return null;
    }
    // a photo takes a moment: what was typed meanwhile is the next message
    const { text, replyTo } = now();
    return change({ busy: false, photo: null, gif: null, text: text.startsWith(box.text) ? text.slice(box.text.length) : text, replyTo: replyTo?.id === box.replyTo?.id ? null : replyTo });
  };

  return { ...box, fresh, setText, setPhoto, setGif, setReplyTo, deliver };
}

export function Conversation({ userId, other, onBack, onChanged }: { userId: string; other: Other; onBack: () => void; onChanged: () => void }) {
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const { reactions, loadReactions, react } = useMessageReactions("messages", userId);
  const { photos, links, takesPhotos, loadPhotos } = usePhotos("messages");
  const { text, photo, gif, replyTo, busy, failed, setText, setPhoto, setGif, setReplyTo, deliver } = useMessageBox<ChatMessage>(`${userId} ${other.id}`);
  const [cards, setCards] = useState<Record<string, ShareCard>>({});
  const [note, setNote] = useState<string | null>(null);
  const [reporting, setReporting] = useState<string | null | false>(false);
  const [menu, setMenu] = useState(false);
  const thread = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const bottom = useRef<HTMLDivElement>(null);
  // a reason brought back is there before the messages are, and they push its box down
  const writing = useAboveKeyboard<HTMLDivElement>(messages && (failed ?? note));
  const lastId = useRef<string | null>(null);
  const serial = useRef(0);

  const load = useCallback(async () => {
    const request = ++serial.current;
    try {
      const rows = await chat.history(other.id);
      const ids = rows.map((m) => m.id);
      // both make messages taller: known first, or they push the newest one out of sight
      const [, reacted] = await Promise.allSettled([loadPhotos(ids), loadReactions(ids)]);
      // an older answer arriving late would take a message just sent off the page again
      if (request !== serial.current) return;
      setMessages(rows);
      if (reacted.status === "rejected") throw reacted.reason;
      setCards(await cardsFor("messages", mayCarryCard(rows)));
      const newest = rows[rows.length - 1]?.id ?? null;
      if (newest !== lastId.current) {
        lastId.current = newest;
        await chat.markRead(other.id).catch(() => undefined);
        badges.refresh();
      }
    } catch (e) {
      setNote((e as Error).message);
    }
  }, [other.id, loadPhotos, loadReactions]);

  usePoll(load, 8_000);

  // a message on its way when this chat was opened again has arrived, as has one sent just now
  const going = useRef(busy);
  useEffect(() => {
    if (going.current && !busy) void load();
    going.current = busy;
  }, [busy, load]);

  // whoever is at the end stays there when reactions or a card make a message taller
  useLayoutEffect(() => {
    const el = thread.current;
    if (el && pinned.current) el.scrollTop = el.scrollHeight;
  }, [messages, cards, reactions]);
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "nearest" });
  }, [messages?.length]);

  const body = withGif(text, gif);
  const problem = photo && !body ? null : messageProblem(body, MESSAGE_MAX);

  async function send() {
    if (problem) return;
    setNote(null);
    const went = await deliver(() => (photo ? sendChatPhoto({ dest: "chat", target: other.id, file: photo, words: text, reply: replyTo?.id }) : chat.send(other.id, body, replyTo?.id ?? null)));
    if (went) onChanged();
  }

  return (
    <>
      <div className="flex items-center gap-3 px-4 py-3 border-b border-line-soft font-semibold">
        <MemberLink id={other.id} name={other.name} avatar={other.avatar} size={32} online={other.online} />
        {other.archived && <span className="chip-text font-normal text-ink-4">archived</span>}
        <div className="ml-auto relative flex items-center gap-2 font-normal">
          <button type="button" onClick={() => setMenu((m) => !m)} aria-expanded={menu} aria-label="More" className={miniBtn}>
            ⋯
          </button>
          <button type="button" onClick={onBack} className={miniBtn} aria-label="Close the conversation">
            ×
          </button>
          {menu && (
            <div className="absolute right-0 top-full mt-1 z-10 rounded-tile border border-line bg-menu-2 shadow-float flex flex-col min-w-[180px] text-small overflow-hidden" onMouseLeave={() => setMenu(false)}>
              <button type="button" className="text-left bg-transparent border-0 px-3 py-[0.5em] text-ink-1 hover:bg-btn-hover cursor-pointer" onClick={() => chat.archive(other.id, !other.archived).then(onChanged).catch((e) => setNote(e.message))}>
                {other.archived ? "Unarchive" : "Archive"}
              </button>
              <Confirm label="Clear my side" confirm="Clear?" className="text-left bg-transparent border-0 px-3 py-[0.5em] text-ink-1 hover:bg-btn-hover cursor-pointer" onConfirm={() => chat.clear(other.id).then(() => void load()).catch((e) => setNote(e.message))} />
              <Confirm label="Block" confirm="Block them?" danger className="text-left bg-transparent border-0 px-3 py-[0.5em] text-danger-text hover:bg-btn-hover cursor-pointer" onConfirm={() => members.block(other.id).then(onChanged).catch((e) => setNote(e.message))} />
              <button type="button" className="text-left bg-transparent border-0 px-3 py-[0.5em] text-ink-1 hover:bg-btn-hover cursor-pointer" onClick={() => setReporting(null)}>
                Report
              </button>
            </div>
          )}
        </div>
      </div>
      {reporting !== false && (
        <div className="p-3 border-b border-line-soft">
          {reporting && photos[reporting] && <p className="m-0 mb-2 text-tiny text-ink-3">The photo goes with your report.</p>}
          <ReportForm target={other.id} message={reporting} onDone={() => setReporting(false)} />
        </div>
      )}
      <div
        ref={thread}
        onScroll={(e) => {
          const el = e.currentTarget;
          pinned.current = el.scrollHeight - el.clientHeight - el.scrollTop < 38;
        }}
        className="flex-1 overflow-y-auto max-h-[52dvh] min-h-[200px] px-4 py-3 flex flex-col gap-2"
      >
        {messages === null ? (
          <Skeleton rows={3} bare />
        ) : messages.length === 0 ? (
          <Empty>Say hello.</Empty>
        ) : (
          messages.map((m) => (
            <div key={m.id} className={`group flex flex-col max-w-[85%] ${m.mine ? "self-end items-end" : "self-start items-start"}`}>
              {m.reply_to && (
                <p className="m-0 mb-[2px] text-micro text-ink-4 border-l-2 border-line-ctrl pl-2 truncate max-w-full">
                  {m.reply_sender_name ?? "Someone"}: {m.reply_body ? gifInLine(m.reply_body) : "message unavailable"}
                </p>
              )}
              {photos[m.id] && <ChatPhoto photo={photos[m.id]} link={links[photos[m.id].path]} name={m.mine ? "you" : other.name} />}
              {cards[m.id] ? <ShareCardView card={cards[m.id]} /> : photos[m.id] && onlyPhoto(m.body) ? null : <WordsAndGif body={m.body} className={`${photos[m.id] ? "mt-1 " : ""}max-w-full px-[0.85em] py-[0.5em] text-small whitespace-pre-wrap break-words border rounded-tile ${m.mine ? "bg-lime-soft border-line-lime-strong text-ink-1" : "bg-raised border-line-soft text-ink-1"}`} />}
              <div className={`flex flex-wrap items-center gap-2 mt-[5px] text-micro text-ink-4 ${m.mine ? "justify-end" : ""}`}>
                {m.mine && <When iso={m.created_at} />}
                <ReactionBoxes first={!m.mine} lead={!m.mine && <When iso={m.created_at} />} list={reactions[m.id]} quick={() => quickOnes(reactions)} onReact={(key, on) => react(m.id, key, on)} />
                <button type="button" onClick={() => setReplyTo(m)} className={`${s.act} bg-transparent border-0 p-0 text-ink-4 hover:text-ink-1 cursor-pointer desk:opacity-0 desk:group-hover:opacity-100 focus-visible:opacity-100`}>
                  Reply
                </button>
                {m.mine ? (
                  <Confirm label="Delete" confirm="Delete?" danger className={`${s.act} bg-transparent border-0 p-0 text-ink-4 hover:text-danger-text cursor-pointer desk:opacity-0 desk:group-hover:opacity-100 focus-visible:opacity-100`} onConfirm={() => chat.remove(m.id, userId).then(() => void load()).catch((e) => setNote(e.message))} />
                ) : (
                  <button type="button" onClick={() => setReporting(m.id)} className={`${s.act} bg-transparent border-0 p-0 text-ink-4 hover:text-ink-1 cursor-pointer desk:opacity-0 desk:group-hover:opacity-100 focus-visible:opacity-100`}>
                    Report
                  </button>
                )}
              </div>
            </div>
          ))
        )}
        <div ref={bottom} />
      </div>
      <div ref={writing} className="px-4 py-3 border-t border-line-soft">
        {(failed ?? note) && (
          <div className="mb-2">
            <Notice tone="bad">{failed ?? note}</Notice>
          </div>
        )}
        <Composer value={text} onChange={setText} onSend={send} max={MESSAGE_MAX} placeholder={`Message ${other.name}`} problem={problem} busy={busy} photo={photo} onPhoto={takesPhotos ? setPhoto : undefined} gif={gif} onGif={setGif} replyTo={replyTo ? { name: replyTo.mine ? "yourself" : other.name, body: gifInLine(replyTo.body) } : null} onCancelReply={() => setReplyTo(null)} />
      </div>
    </>
  );
}
