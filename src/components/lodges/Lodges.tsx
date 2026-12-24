"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { forum, notifications } from "@/lib/community/api";
import { FORUM_MAX, messageProblem } from "@/lib/community/precheck";
import type { ForumMessage, ForumNotification, ForumTopic } from "@/lib/community/types";
import { inputClass, miniBtn, primaryBtn, secondaryBtn } from "@/components/form-styles";
import { badges } from "@/components/community/badges-store";
import { ChatPhoto, usePhotos } from "@/components/community/ChatPhoto";
import { NOT_SENT, useMessageBox, useUnsent } from "@/components/community/ChatSection";
import { ReportForm } from "@/components/community/ReportForm";
import { quickOnes, ReactionBoxes, useMessageReactions } from "@/components/community/ReactionBoxes";
import { Composer, Confirm, Empty, MemberLink, Notice, Skeleton, When } from "@/components/community/ui";
import { usePoll } from "@/components/community/use-poll";
import s from "@/components/community/chart.module.css";
import t from "@/components/community/message.module.css";
import { onlyPhoto, sendChatPhoto } from "@/lib/uploads/chat-photos";
import { cardsFor, mayCarryCard, type ShareCard } from "@/lib/share/cards";
import { ShareCardView } from "@/components/share/ShareCardView";
import { gifInLine, withGif } from "@/lib/community/gifs";
import { WordsAndGif } from "@/components/community/GifPick";

/**
 * Lodges: the members' rooms. A lodge is a running conversation that stays,
 * opened by any member and followed by those who want to hear when it
 * moves; @name mentions notify the member named. Behind it is the forum the
 * calculator's members already use (forum_topics and forum_messages, through
 * the same functions), so a lodge opened here is a topic there and the
 * other way round; the word is the only thing new. New lodges and posts go
 * through the database's filter. A post takes any emoji and can carry a
 * photo; the calculator shows the first four kinds and the words "📷 Photo".
 * The lodges live on Sync. Each room has its own
 * scrollable conversation and a composer that stays in view (the address says which, ?lodge=all or ?lodge=<id>).
 */
export function Lodges({
  userId,
  lodgeId,
  onOpen,
  onFeed,
}: {
  onFeed?: () => void;
  userId: string;
  lodgeId: string | null;
  onOpen: (id: string | null) => void;
}) {
  const [lodges, setLodges] = useState<ForumTopic[] | null>(null);
  const [stats, setStats] = useState<{ active_topics: number; replies_today: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);
  const unsent = useUnsent();

  const load = useCallback(async () => {
    try {
      const [t, st] = await Promise.all([forum.topics(), forum.stats().catch(() => null)]);
      setLodges(t);
      if (st) setStats(st);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  usePoll(load, 30_000);

  const current = lodges?.find((t) => t.id === lodgeId) ?? null;

  if (lodgeId && current) {
    return (
      <Lodge key={userId + lodgeId} onFeed={onFeed} userId={userId} lodge={current} onBack={() => onOpen(null)} onChanged={load} />
    );
  }

  if (lodgeId && !lodges && !error) return <Skeleton rows={5} />;
  const unread = lodges?.reduce((n, t) => n + t.unread_count, 0) ?? 0;

  return (
    <div className="flex flex-col gap-5 max-w-[860px]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="display m-0 text-[clamp(1.8rem,3.6vw,2.4rem)] [text-shadow:var(--glow-text)]">Lodges</h2>
        <span className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setShowNotifs((v) => !v)} aria-expanded={showNotifs} className={secondaryBtn}>
            Notifications
          </button>
          <button type="button" onClick={() => setOpening((v) => !v)} aria-expanded={opening} className={primaryBtn}>
            Open a lodge
          </button>
        </span>
      </div>

      <p className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-ink-3">
        <span>A lodge is a room the members open: a running conversation that stays. Follow one to hear when it moves.</span>
        {lodges && (
          <span className={`${s.mono} max-w-full text-ink-4`}>
            {lodges.length} {lodges.length === 1 ? "lodge" : "lodges"} open
            {stats && ` · ${stats.replies_today} ${stats.replies_today === 1 ? "reply" : "replies"} today`}
            {unread > 0 && ` · ${unread} new for you`}
          </span>
        )}
      </p>

      {error && <Notice tone="bad">{error}</Notice>}
      {showNotifs && <LodgeNotifications onOpen={onOpen} />}
      {opening && (
        <OpenLodge
          onDone={(id) => {
            setOpening(false);
            void load().then(() => id && onOpen(id));
          }}
        />
      )}

      {lodges === null ? (
        <Skeleton rows={4} />
      ) : lodges.length === 0 ? (
        <Empty>No lodges open yet. Open the first one.</Empty>
      ) : (
        <ul className="m-0 p-0 list-none flex flex-col gap-2">
          {lodges.map((t) => (
            <li key={t.id} className="surface-tile flex flex-wrap items-start gap-x-4 gap-y-2 px-4 py-3">
              <button
                type="button"
                onClick={() => onOpen(t.id)}
                className="bg-transparent border-0 p-0 text-left cursor-pointer min-w-0 flex-1 group"
              >
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-value font-semibold text-ink-1 group-hover:text-primary transition-colors">{t.title}</span>
                  {t.unread_count > 0 && (
                    <span className="chip-text rounded-full bg-primary text-on-primary px-[0.7em] py-[0.25em] leading-none">
                      {t.unread_count} new
                    </span>
                  )}
                </span>
                {t.description && <span className="block text-small text-ink-3 mt-1">{t.description}</span>}
                {unsent.includes(draftKeyOf(userId, t.id)) && <span className="block text-small text-danger-text mt-1">{NOT_SENT}</span>}
                <span className={`block ${s.mono} text-ink-4 mt-1.5`}>
                  {t.message_count} {t.message_count === 1 ? "reply" : "replies"} · opened by {t.creator_name} · last{" "}
                  <When iso={t.last_message_at} />
                </span>
              </button>
              <button
                type="button"
                aria-pressed={t.following}
                onClick={() =>
                  forum
                    .follow(t.id, userId, !t.following)
                    .then(() => setLodges((ts) => ts?.map((x) => (x.id === t.id ? { ...x, following: !t.following } : x)) ?? null))
                    .catch((e) => setError(e.message))
                }
                className={`${s.tab} ${s.tabSm} ${t.following ? s.tabOn : ""}`}
              >
                {t.following ? "Following" : "Follow"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function OpenLodge({ onDone }: { onDone: (id: string | null) => void }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const problem = messageProblem(title, 120) ?? (description.trim() ? messageProblem(description, 500) : null);
  async function create() {
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    try {
      const id = await forum.createTopic(title.trim(), description.trim() || null);
      onDone(id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="surface-card p-4 flex flex-col gap-2">
      <p className="microcap m-0">Open a lodge</p>
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        maxLength={120}
        placeholder="Name the room"
        className={inputClass}
      />
      <textarea
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        maxLength={500}
        rows={2}
        placeholder="What it is for (optional)"
        className={`${inputClass} resize-y`}
      />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={create} disabled={busy || !title.trim()} className={primaryBtn}>
          {busy ? "Opening…" : "Open"}
        </button>
        <button type="button" onClick={() => onDone(null)} className={miniBtn}>
          Cancel
        </button>
        <span className="text-tiny text-ink-4">{title.trim() && problem ? problem : "Plain text; no links or contact details."}</span>
      </div>
      {error && <Notice tone="bad">{error}</Notice>}
    </div>
  );
}

function LodgeNotifications({ onOpen }: { onOpen: (id: string) => void }) {
  const [rows, setRows] = useState<ForumNotification[] | null>(null);
  useEffect(() => {
    notifications.forum
      .list(40)
      .then((r) => setRows(r ?? []))
      .catch(() => setRows([]));
  }, []);
  return (
    <div className="surface-card p-4">
      <p className="m-0 mb-2 flex items-center justify-between gap-3">
        <span className="microcap">Lodge notifications</span>
        {rows?.some((r) => !r.read) && (
          <button
            type="button"
            className={miniBtn}
            onClick={() =>
              notifications.forum
                .markAll()
                .then(() => setRows((rs) => rs?.map((r) => ({ ...r, read: true })) ?? null))
                .then(badges.refresh)
            }
          >
            Mark all read
          </button>
        )}
      </p>
      {rows === null ? (
        <Skeleton rows={3} bare />
      ) : rows.length === 0 ? (
        <Empty>Nothing yet. Follow a lodge to hear about new posts.</Empty>
      ) : (
        <ul className="m-0 p-0 list-none">
          {rows.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                onClick={() => {
                  void notifications.forum.markRead(n.id).then(badges.refresh);
                  onOpen(n.topic_id);
                }}
                className={`w-full text-left bg-transparent border-0 border-b border-line-soft px-0 py-[0.5em] flex items-center gap-2 text-small cursor-pointer ${n.read ? "text-ink-3" : "text-ink-1"}`}
              >
                <span
                  aria-hidden="true"
                  className={`w-[6px] h-[6px] rounded-full shrink-0 ${n.read ? "bg-transparent" : "bg-primary"}`}
                />
                <span className="min-w-0 truncate">
                  <b className="font-semibold">{n.actor_name}</b> {n.kind === "mention" ? "mentioned you in" : "opened"} “
                  {n.topic_title ?? "a lodge"}”
                </span>
                <When iso={n.created_at} className="ml-auto" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const draftKeyOf = (userId: string, lodgeId: string) => "cyphers.lodge.draft." + userId + "." + lodgeId;
type Named = { id: string; name: string };
type Draft = { text: string; reply?: string | null; mentions: Named[] };

/** What is written in a room and not sent yet, kept for the next visit. */
const drafts = {
  read(key: string): Draft | null {
    try {
      return JSON.parse(sessionStorage.getItem(key) || "null") as Draft | null;
    } catch {
      return null;
    }
  },
  keep(key: string, draft: Draft) {
    try {
      if (draft.text || draft.reply) sessionStorage.setItem(key, JSON.stringify(draft));
      else sessionStorage.removeItem(key);
    } catch {
      /* Storage may be unavailable. */
    }
  },
};

function Lodge({
  userId,
  lodge,
  onBack,
  onChanged,
  onFeed,
}: {
  onFeed?: () => void;
  userId: string;
  lodge: ForumTopic;
  onBack: () => void;
  onChanged: () => void;
}) {
  const [messages, setMessages] = useState<ForumMessage[] | null>(null);
  const { reactions, loadReactions, react } = useMessageReactions("lodge", userId);
  const { photos, links, takesPhotos, loadPhotos } = usePhotos("lodge");
  const [cards, setCards] = useState<Record<string, ShareCard>>({});
  const draftKey = draftKeyOf(userId, lodge.id);
  const [draft] = useState(() => drafts.read(draftKey));
  const { text, photo, gif, replyTo, busy, failed, fresh, setText, setPhoto, setGif, setReplyTo, deliver } = useMessageBox<ForumMessage>(draftKey, draft?.text);
  const [mentions, setMentions] = useState<Named[]>(draft?.mentions ?? []);
  const [found, setFound] = useState<{ q: string; rows: { id: string; name: string }[] } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [reporting, setReporting] = useState<{ user: string; message: string | null } | null>(null);
  const [following, setFollowing] = useState(lodge.following);
  const thread = useRef<HTMLDivElement>(null);
  const editor = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const last = useRef<string | null>(null);
  const serial = useRef(0);
  const [unseen, setUnseen] = useState(false);
  const [details, setDetails] = useState(false);
  const [away, setAway] = useState(false);
  const focusEditor = () => editor.current?.querySelector("textarea")?.focus({ preventScroll: true });
  const latest = useCallback(() => {
    const el = thread.current;
    if (el) el.scrollTop = el.scrollHeight;
    pinned.current = true;
    setUnseen(false);
    setAway(false);
  }, []);

  useEffect(() => {
    if (messages) drafts.keep(draftKey, { text, reply: replyTo?.id, mentions });
  }, [text, replyTo, mentions, draftKey, messages]);

  const load = useCallback(async () => {
    const request = ++serial.current;
    try {
      const rows = await forum.messages(lodge.id);
      const ids = rows.map((m) => m.id);
      await loadPhotos(ids);
      if (request !== serial.current) return;
      const id = rows.at(-1)?.id ?? "";
      const initial = last.current === null;
      const changed = last.current !== id;
      if (initial && fresh && draft?.reply) setReplyTo(rows.find((r) => r.id === draft.reply) ?? null);
      if (!initial && changed && !pinned.current && id) setUnseen(true);
      last.current = id;
      setMessages(rows);
      if (changed)
        void forum
          .markRead(lodge.id, userId)
          .then(() => badges.refresh())
          .catch(() => undefined);
      const [, shared] = await Promise.all([loadReactions(ids), cardsFor("lodge", mayCarryCard(rows))]);
      if (request === serial.current) setCards(shared);
    } catch (e) {
      if (request === serial.current) setNote((e as Error).message);
    }
  }, [lodge.id, userId, draft, fresh, setReplyTo, loadPhotos, loadReactions]);

  usePoll(load, 15_000);
  // a photo on its way when the room was opened again has arrived, as has a message sent just now
  const going = useRef(busy);
  useEffect(() => {
    if (going.current && !busy) void load();
    going.current = busy;
  }, [busy, load]);
  useLayoutEffect(() => {
    const el = thread.current;
    if (el && pinned.current) el.scrollTop = el.scrollHeight;
  }, [messages, cards, reactions, replyTo, photo, gif]);
  useEffect(() => {
    const el = thread.current;
    if (!el) return;
    const resize = new ResizeObserver(() => {
      if (pinned.current) el.scrollTop = el.scrollHeight;
    });
    resize.observe(el);
    const viewport = window.visualViewport;
    const root = document.documentElement;
    const fit = () => {
      if (!viewport || viewport.scale !== 1) return;
      root.style.setProperty("--room-height", viewport.height + "px");
      root.toggleAttribute("data-room-keyboard", window.innerHeight - viewport.height > 100);
    };
    fit();
    viewport?.addEventListener("resize", fit);
    return () => {
      resize.disconnect();
      viewport?.removeEventListener("resize", fit);
      root.style.removeProperty("--room-height");
      root.removeAttribute("data-room-keyboard");
    };
  }, []);

  // @name: offer members whose name starts with what was typed after the @
  const atWord = useMemo(() => /(?:^|\s)@([A-Za-z0-9._-][A-Za-z0-9 ._-]{0,30})$/.exec(text)?.[1] ?? null, [text]);
  useEffect(() => {
    if (!atWord) return;
    const t = setTimeout(
      () =>
        forum
          .mentionable(atWord)
          .then((rows) => setFound({ q: atWord, rows }))
          .catch(() => undefined),
      250,
    );
    return () => clearTimeout(t);
  }, [atWord]);
  const suggest = atWord && found?.q === atWord ? found.rows : [];

  const pick = (m: { id: string; name: string }) => {
    setText(text.replace(/@[A-Za-z0-9._-][A-Za-z0-9 ._-]{0,30}$/, `@${m.name} `));
    setMentions((ms) => (ms.some((x) => x.id === m.id) ? ms : [...ms, m]));
    setFound(null);
    focusEditor();
  };

  const body = withGif(text, gif);
  const problem = photo && !body ? null : messageProblem(body, FORUM_MAX);

  async function post() {
    if (problem || busy) return;
    setNote(null);
    const named = mentions.filter((m) => text.includes(`@${m.name}`)).map((m) => m.id);
    const left = await deliver(() => (photo ? sendChatPhoto({ dest: "lodge", target: lodge.id, file: photo, words: text, reply: replyTo?.id, tagged: named }) : forum.post(lodge.id, body, replyTo?.id ?? null, named.length ? named : null)));
    if (!left) return;
    // the room may have been left meanwhile, and its draft still has the words that went
    drafts.keep(draftKey, { text: left.text, reply: left.replyTo?.id, mentions: drafts.read(draftKey)?.mentions ?? [] });
    setMentions((current) => (current === mentions ? [] : current));
    pinned.current = true;
    setUnseen(false);
    setAway(false);
    onChanged();
  }

  const quiet = `${t.act} bg-transparent border-0 p-0 text-ink-4 hover:text-ink-1 cursor-pointer desk:opacity-0 desk:group-hover:opacity-100 focus-visible:opacity-100`;

  return (
    <div className="lodgeRoom">
      <div className="roomHead">
        <button type="button" onClick={onBack} className={miniBtn}>
          ‹ Lodges
        </button>
        <h2 className="display m-0 truncate text-ink-1" title={lodge.title}>
          {lodge.title}
        </h2>
        <button type="button" aria-expanded={details} onClick={() => setDetails(!details)} className={miniBtn}>
          Details
        </button>
        {onFeed && (
          <button type="button" aria-label="Back to Sync" className={miniBtn} onClick={onFeed}>
            Sync
          </button>
        )}
      </div>
      {details && (
        <div className="roomDetails">
          <strong className="text-ink-1">{lodge.title}</strong>
          {lodge.description && <p>{lodge.description}</p>}
          <div className="flex gap-2 items-center flex-wrap">
            Opened by <MemberLink id={lodge.created_by} name={lodge.creator_name} avatar={lodge.creator_avatar} size={18} /> ·{" "}
            <When iso={lodge.created_at} />
            <button
              type="button"
              aria-pressed={following}
              onClick={() =>
                forum
                  .follow(lodge.id, userId, !following)
                  .then(() => setFollowing(!following))
                  .catch((e) => setNote(e.message))
              }
              className={miniBtn}
            >
              {following ? "Following" : "Follow"}
            </button>
            {lodge.created_by !== userId && (
              <button
                type="button"
                onClick={() => {
                  setDetails(false);
                  setReporting({ user: lodge.created_by, message: null });
                }}
                className={miniBtn}
              >
                Report
              </button>
            )}
          </div>
        </div>
      )}
      {reporting && (
        <div className="roomDetails">
          {reporting.message && photos[reporting.message] && <div className="mb-2 text-tiny text-ink-3">The photo goes with your report.</div>}
          <ReportForm
            target={reporting.user}
            forumTopic={lodge.id}
            forumMessage={reporting.message}
            onDone={() => setReporting(null)}
          />
        </div>
      )}
      <div
        className="roomThread"
        ref={thread}
        role="region"
        tabIndex={0}
        aria-label="Lodge messages"
        onScroll={(e) => {
          const el = e.currentTarget;
          pinned.current = el.scrollHeight - el.clientHeight - el.scrollTop < 38;
          setAway(!pinned.current);
          if (pinned.current) setUnseen(false);
        }}
      >
        {messages === null ? (
          <Skeleton rows={3} bare />
        ) : messages.length === 0 ? (
          <Empty>Nobody has spoken yet. Say the first thing.</Empty>
        ) : (
          messages.map((m) => (
            <article key={m.id} className="group flex gap-2">
              <div className="shrink-0 pt-[2px]">
                <MemberLink id={m.user_id} name="" avatar={m.sender_avatar} size={28} online={m.sender_online} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="m-0 flex items-center gap-2 text-tiny">
                  <MemberLink id={m.user_id} name={m.sender_name} size={0} online={m.sender_online} />
                  <When iso={m.created_at} />
                </p>
                {m.reply_to && (
                  <p className="m-0 my-[2px] text-micro text-ink-4 border-l-2 border-line-ctrl pl-2 truncate">
                    {m.reply_sender_name ?? "Someone"}: {m.reply_body ? gifInLine(m.reply_body) : "message unavailable"}
                  </p>
                )}
                {photos[m.id] && (
                  <div className="my-1">
                    <ChatPhoto photo={photos[m.id]} link={links[photos[m.id].path]} name={m.mine ? "you" : m.sender_name} />
                  </div>
                )}
                {cards[m.id] ? (
                  <ShareCardView card={cards[m.id]} />
                ) : photos[m.id] && onlyPhoto(m.body) ? null : (
                  <WordsAndGif body={m.body} className="text-small text-ink-1 whitespace-pre-wrap break-words" />
                )}
                <div className="flex flex-wrap items-center gap-2 mt-[5px] text-micro text-ink-4">
                  <ReactionBoxes first list={reactions[m.id]} quick={() => quickOnes(reactions)} onReact={(key, on) => react(m.id, key, on)} />
                  <button
                    type="button"
                    onClick={() => {
                      setReplyTo(m);
                      focusEditor();
                    }}
                    className={`roomReply ${t.reach}`}
                  >
                    Reply
                  </button>
                  {m.mine ? (
                    <Confirm
                      label="Delete"
                      confirm="Delete?"
                      danger
                      className={`${quiet} hover:text-danger-text`}
                      onConfirm={() =>
                        forum
                          .remove(m.id)
                          .then(() => void load())
                          .then(onChanged)
                          .catch((e) => setNote(e.message))
                      }
                    />
                  ) : (
                    <button type="button" onClick={() => setReporting({ user: m.user_id, message: m.id })} className={quiet}>
                      Report
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))
        )}
      </div>
      <div className="roomEditor" ref={editor}>
        {away && (
          <button type="button" className="roomLatest" onMouseDown={(e) => e.preventDefault()} onClick={latest}>
            {unseen ? "New messages ↓" : "Latest ↓"}
          </button>
        )}
        {(failed ?? note) && (
          <div role="alert" className="mb-1 text-tiny text-danger-text">
            {failed ?? note}
          </div>
        )}
        {suggest.length > 0 && (
          <ul className="absolute bottom-full left-4 mb-1 z-10 m-0 p-0 list-none border border-line bg-menu-2 glass rounded-tile max-h-[25dvh] overflow-y-auto min-w-[200px]">
            {suggest.map((m) => (
              <li key={m.id}>
                <button
                  type="button"
                  onClick={() => pick(m)}
                  className="w-full text-left bg-transparent border-0 px-3 py-[0.4em] text-small text-ink-1 hover:bg-raised cursor-pointer"
                >
                  @{m.name}
                </button>
              </li>
            ))}
          </ul>
        )}
        <Composer
          multiline
          value={text}
          onChange={setText}
          onSend={post}
          max={FORUM_MAX}
          rows={2}
          sendLabel={replyTo ? "Reply" : "Send"}
          placeholder={replyTo ? "Write a reply…" : "Message this Lodge…"}
          problem={problem}
          busy={busy}
          photo={photo}
          onPhoto={takesPhotos ? setPhoto : undefined}
          gif={gif}
          onGif={setGif}
          replyTo={replyTo ? { name: replyTo.sender_name, body: gifInLine(replyTo.body).slice(0, 140) } : null}
          onCancelReply={() => {
            setReplyTo(null);
            focusEditor();
          }}
        />
      </div>
    </div>
  );
}
