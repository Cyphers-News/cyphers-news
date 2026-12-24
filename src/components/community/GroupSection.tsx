"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { chat, friends, groups } from "@/lib/community/api";
import { MESSAGE_MAX, messageProblem } from "@/lib/community/precheck";
import type { ChatGroup, FriendRow, GroupMember, GroupMessage } from "@/lib/community/types";
import { inputClass, miniBtn, primaryBtn, secondaryBtn } from "@/components/form-styles";
import { Avatar } from "@/components/ui";
import { badges } from "./badges-store";
import { ChatPhoto, usePhotos } from "./ChatPhoto";
import { NOT_SENT, useMessageBox, useUnsent } from "./ChatSection";
import { ReportForm } from "./ReportForm";
import { quickOnes, ReactionBoxes, useMessageReactions } from "./ReactionBoxes";
import { Composer, Confirm, Empty, MemberLink, Notice, Skeleton, When } from "./ui";
import { useAboveKeyboard } from "./use-above-keyboard";
import { usePoll } from "./use-poll";
import s from "./message.module.css";
import { onlyPhoto, sendChatPhoto } from "@/lib/uploads/chat-photos";
import { cardsFor, mayCarryCard, type ShareCard } from "@/lib/share/cards";
import { ShareCardView } from "@/components/share/ShareCardView";
import { gifInLine, withGif } from "@/lib/community/gifs";
import { WordsAndGif } from "./GifPick";

/**
 * Group chats: several friends in one conversation, under a name anyone in
 * it can change (supabase/migrations/20261214010000_group_chats.sql). The
 * list (useGroups + GroupList), a new group (NewGroup) and one group open
 * (GroupConversation), laid out by the Chat page beside the 1:1 messages.
 * Until the migration has been run, useGroups reports them unavailable and
 * the page leaves them out.
 */

export function useGroups() {
  const [groupsList, setGroups] = useState<ChatGroup[] | null>(null);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  // not there yet: asked once per page, not every 20 seconds
  const gone = useRef(false);

  const reload = useCallback(async () => {
    if (gone.current) return;
    try {
      const list = await groups.list();
      gone.current = list === null;
      setAvailable(list !== null);
      setGroups(list ?? []);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  usePoll(reload, 20_000);
  return { groups: groupsList, available, error, reload };
}

/** Your groups, newest talk first, each with a stack of initials, its last line and what you have not read. */
export function GroupList({ userId, list, openId, onOpen }: { userId: string; list: ChatGroup[] | null; openId: string | null; onOpen: (id: string) => void }) {
  const unsent = useUnsent();
  if (list === null) return <Skeleton rows={2} />;
  if (list.length === 0) return <Empty>No groups yet. Start one with a few friends.</Empty>;
  return (
    <ul className="m-0 p-0 list-none flex flex-col gap-[2px] overflow-y-auto max-h-[40dvh]">
      {list.map((g) => {
        const open = g.id === openId;
        const failed = !open && unsent.includes(`${userId} ${g.id}`);
        return (
          <li key={g.id}>
            <button
              type="button"
              onClick={() => onOpen(g.id)}
              aria-current={open ? "true" : undefined}
              className={`w-full text-left flex items-center gap-3 px-2 py-2 rounded-tile border-0 cursor-pointer ${open ? "bg-lime-soft" : "bg-transparent hover:bg-raised"}`}
            >
              <span aria-hidden="true" className="shrink-0 w-9 h-9 rounded-full grid place-items-center bg-raised border border-line-lime text-tiny font-semibold text-primary">
                {g.member_count}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className={`truncate text-small ${g.unread ? "text-ink-1 font-semibold" : "text-ink-2"}`}>{g.title}</span>
                  <When iso={g.last_at} className="ml-auto" />
                </span>
                <span className={`block truncate text-tiny ${failed ? "text-danger-text" : g.unread ? "text-ink-2" : "text-ink-4"}`}>{failed ? NOT_SENT : g.last_body ? gifInLine(g.last_body) : g.member_names ? `with ${g.member_names}` : "No messages yet"}</span>
              </span>
              {g.unread > 0 && <span className="shrink-0 num text-micro text-on-primary bg-primary rounded-full px-[0.6em] leading-[1.7] shadow-glow-button">{g.unread}</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Pick friends (two or more) and a name; the database checks both. */
export function NewGroup({ onMade, onCancel }: { onMade: (id: string) => void; onCancel: () => void }) {
  const [list, setList] = useState<FriendRow[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    friends
      .list("name", 200)
      .then((r) => alive && setList(r ?? []))
      .catch((e) => alive && setNote((e as Error).message));
    return () => {
      alive = false;
    };
  }, []);

  const flip = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= 19 ? p : [...p, id]));
  const ready = title.trim().length > 0 && picked.length >= 2;

  const make = async () => {
    setBusy(true);
    setNote(null);
    try {
      onMade(await groups.create(title.trim(), picked));
    } catch (e) {
      setNote((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="flex flex-col gap-3 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready && !busy) void make();
      }}
    >
      <p className="microcap m-0">New group</p>
      <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} placeholder="Name it" aria-label="Group name" className={inputClass} />
      <p className="m-0 text-tiny text-ink-3">Pick two or more friends{picked.length ? ` · ${picked.length} picked` : ""}</p>
      {list === null ? (
        <Skeleton rows={2} bare />
      ) : list.length < 2 ? (
        <Empty>A group needs two friends or more.</Empty>
      ) : (
        <ul className="m-0 p-0 list-none flex flex-col gap-[2px] max-h-[34dvh] overflow-y-auto">
          {list.map((f) => (
            <li key={f.id}>
              <label className={`flex items-center gap-3 px-2 py-[0.4em] rounded-tile cursor-pointer ${picked.includes(f.id) ? "bg-lime-soft" : "hover:bg-raised"}`}>
                <input type="checkbox" checked={picked.includes(f.id)} onChange={() => flip(f.id)} className="accent-primary" />
                <Avatar src={f.avatar} name={f.display_name} size={26} />
                <span className="truncate text-small">{f.display_name}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
      {note && <Notice tone="bad">{note}</Notice>}
      <div className="flex items-center gap-2">
        <button type="submit" disabled={!ready || busy} className={primaryBtn}>
          {busy ? "Starting…" : "Start the group"}
        </button>
        <button type="button" onClick={onCancel} className={secondaryBtn}>
          Cancel
        </button>
      </div>
    </form>
  );
}

const menuItem = "text-left bg-transparent border-0 px-3 py-[0.5em] text-ink-1 hover:bg-btn-hover cursor-pointer";

export function GroupConversation({ userId, group, onBack, onChanged }: { userId: string; group: ChatGroup; onBack: () => void; onChanged: () => void }) {
  const [messages, setMessages] = useState<GroupMessage[] | null>(null);
  const [people, setPeople] = useState<GroupMember[]>([]);
  const { reactions, loadReactions, react } = useMessageReactions("messages", userId);
  const { photos, links, takesPhotos, loadPhotos } = usePhotos("messages");
  const { text, photo, gif, replyTo, busy, failed, setText, setPhoto, setGif, setReplyTo, deliver } = useMessageBox<GroupMessage>(`${userId} ${group.id}`);
  const [cards, setCards] = useState<Record<string, ShareCard>>({});
  const [note, setNote] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [naming, setNaming] = useState<string | null>(null);
  const [adding, setAdding] = useState<FriendRow[] | null | false>(false);
  const [reporting, setReporting] = useState<{ target: string; message: string } | null>(null);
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
      const [rows, who] = await Promise.all([groups.history(group.id), groups.members(group.id)]);
      const ids = rows.map((m) => m.id);
      // both make messages taller: known first, or they push the newest one out of sight
      const [, reacted] = await Promise.allSettled([loadPhotos(ids), loadReactions(ids)]);
      // an older answer arriving late would take a message just sent off the page again
      if (request !== serial.current) return;
      setMessages(rows);
      setPeople(who);
      if (reacted.status === "rejected") throw reacted.reason;
      setCards(await cardsFor("messages", mayCarryCard(rows)));
      const newest = rows[rows.length - 1]?.id ?? null;
      if (newest !== lastId.current) {
        lastId.current = newest;
        await groups.markRead(group.id).catch(() => undefined);
        badges.refresh();
      }
    } catch (e) {
      setNote((e as Error).message);
    }
  }, [group.id, loadPhotos, loadReactions]);

  usePoll(load, 8_000);

  // a message on its way when this group was opened again has arrived, as has one sent just now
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
    const went = await deliver(() => (photo ? sendChatPhoto({ dest: "group", target: group.id, file: photo, words: text, reply: replyTo?.id }) : groups.send(group.id, body, replyTo?.id ?? null)));
    if (went) onChanged();
  }

  const rename = async () => {
    if (naming === null || !naming.trim()) return;
    try {
      await groups.rename(group.id, naming.trim());
      setNaming(null);
      onChanged();
    } catch (e) {
      setNote((e as Error).message);
    }
  };

  const openAdd = async () => {
    setMenu(false);
    setAdding(null);
    try {
      const mine = await friends.list("name", 200);
      const inIt = new Set(people.map((p) => p.id));
      setAdding((mine ?? []).filter((f) => !inIt.has(f.id)));
    } catch (e) {
      setAdding(false);
      setNote((e as Error).message);
    }
  };

  const add = async (id: string) => {
    try {
      await groups.add(group.id, id);
      setAdding(false);
      await load();
      onChanged();
    } catch (e) {
      setNote((e as Error).message);
    }
  };

  return (
    <>
      <div className="flex items-center gap-3 px-4 py-3 border-b border-line-soft">
        {naming !== null ? (
          <form
            className="flex items-center gap-2 min-w-0 flex-1"
            onSubmit={(e) => {
              e.preventDefault();
              void rename();
            }}
          >
            <input autoFocus value={naming} onChange={(e) => setNaming(e.target.value)} maxLength={60} aria-label="Group name" className={inputClass} />
            <button type="submit" className={miniBtn}>
              Save
            </button>
            <button type="button" onClick={() => setNaming(null)} className={miniBtn}>
              Cancel
            </button>
          </form>
        ) : (
          <div className="min-w-0 flex-1">
            <button type="button" onClick={() => (setMenu(false), setNaming(group.title))} title="Rename the group" className="bg-transparent border-0 p-0 font-semibold text-ink-1 truncate max-w-full cursor-text hover:text-primary">
              {group.title} <span aria-hidden="true" className="text-ink-4 font-normal text-tiny">✎</span>
            </button>
            <p className="m-0 flex items-center gap-1 mt-1">
              {people.slice(0, 8).map((p) => (
                <span key={p.id} title={p.display_name}>
                  <Avatar src={p.avatar} name={p.display_name} size={20} />
                </span>
              ))}
              <span className="text-micro text-ink-4 ml-1">{people.length} in it</span>
            </p>
          </div>
        )}
        <div className="ml-auto relative flex items-center gap-2 font-normal">
          <button type="button" onClick={() => setMenu((m) => !m)} aria-expanded={menu} aria-label="More" className={miniBtn}>
            ⋯
          </button>
          <button type="button" onClick={onBack} className={miniBtn} aria-label="Close the group">
            ×
          </button>
          {menu && (
            <div className="absolute right-0 top-full mt-1 z-10 rounded-tile border border-line bg-menu-2 shadow-float flex flex-col min-w-[180px] text-small overflow-hidden" onMouseLeave={() => setMenu(false)}>
              <button type="button" className={menuItem} onClick={() => (setMenu(false), setNaming(group.title))}>
                Rename
              </button>
              <button type="button" className={menuItem} onClick={() => void openAdd()}>
                Add a friend
              </button>
              <button type="button" className={menuItem} onClick={() => groups.archive(group.id, !group.archived).then(onChanged).catch((e) => setNote(e.message))}>
                {group.archived ? "Unarchive" : "Archive"}
              </button>
              <Confirm label="Leave the group" confirm="Leave?" danger className={`${menuItem} text-danger-text`} onConfirm={() => groups.leave(group.id).then(() => (onChanged(), onBack())).catch((e) => setNote(e.message))} />
            </div>
          )}
        </div>
      </div>
      {adding !== false && (
        <div className="p-3 border-b border-line-soft flex flex-col gap-2">
          <p className="microcap m-0">Add a friend</p>
          {adding === null ? (
            <Skeleton rows={1} bare />
          ) : adding.length === 0 ? (
            <p className="m-0 text-tiny text-ink-3">Every friend of yours is in it already.</p>
          ) : (
            <ul className="m-0 p-0 list-none flex flex-wrap gap-2">
              {adding.map((f) => (
                <li key={f.id}>
                  <button type="button" onClick={() => void add(f.id)} className={`${miniBtn} inline-flex items-center gap-2`}>
                    <Avatar src={f.avatar} name={f.display_name} size={18} />
                    {f.display_name} +
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button type="button" onClick={() => setAdding(false)} className={`${miniBtn} self-start`}>
            Done
          </button>
        </div>
      )}
      {reporting && (
        <div className="p-3 border-b border-line-soft">
          {photos[reporting.message] && <p className="m-0 mb-2 text-tiny text-ink-3">The photo goes with your report.</p>}
          <ReportForm target={reporting.target} message={reporting.message} onDone={() => setReporting(null)} />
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
          <Empty>Say hello to everyone.</Empty>
        ) : (
          messages.map((m, i) => {
            const first = !m.mine && messages[i - 1]?.sender_id !== m.sender_id;
            return (
              <div key={m.id} className={`group flex flex-col max-w-[85%] ${m.mine ? "self-end items-end" : "self-start items-start"}`}>
                {first && (
                  <span className="mb-[2px]">
                    <MemberLink id={m.sender_id} name={m.sender_name ?? "Member"} avatar={m.sender_avatar} size={16} muted />
                  </span>
                )}
                {m.reply_to && (
                  <p className="m-0 mb-[2px] text-micro text-ink-4 border-l-2 border-line-ctrl pl-2 truncate max-w-full">
                    {m.reply_sender_name ?? "Someone"}: {m.reply_body ? gifInLine(m.reply_body) : "message unavailable"}
                  </p>
                )}
                {photos[m.id] && <ChatPhoto photo={photos[m.id]} link={links[photos[m.id].path]} name={m.mine ? "you" : (m.sender_name ?? "a member")} />}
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
                    <button type="button" onClick={() => setReporting({ target: m.sender_id, message: m.id })} className={`${s.act} bg-transparent border-0 p-0 text-ink-4 hover:text-ink-1 cursor-pointer desk:opacity-0 desk:group-hover:opacity-100 focus-visible:opacity-100`}>
                      Report
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={bottom} />
      </div>
      <div ref={writing} className="px-4 py-3 border-t border-line-soft">
        {(failed ?? note) && (
          <div className="mb-2">
            <Notice tone="bad">{failed ?? note}</Notice>
          </div>
        )}
        <Composer
          value={text}
          onChange={setText}
          onSend={send}
          max={MESSAGE_MAX}
          placeholder={`Message ${group.title}`}
          problem={problem}
          busy={busy}
          photo={photo}
          onPhoto={takesPhotos ? setPhoto : undefined}
          gif={gif}
          onGif={setGif}
          replyTo={replyTo ? { name: replyTo.mine ? "yourself" : (replyTo.sender_name ?? "them"), body: gifInLine(replyTo.body) } : null}
          onCancelReply={() => setReplyTo(null)}
        />
      </div>
    </>
  );
}
