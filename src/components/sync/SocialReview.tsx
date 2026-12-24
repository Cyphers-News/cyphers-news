"use client";
import { MentionText, useMentions } from "../community/MentionText";

import {framePhoto} from "@/lib/uploads/frame-photo";

import { shrinkImage } from "@/lib/community/image";
import { previewNotice } from "@/lib/social/preview-notices";

import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import type { FriendRow } from "@/lib/community/types";
import { isOnline } from "@/lib/community/time";
import { friends } from "@/lib/community/api";
import { tagsIn } from "@/lib/community/hashtags";
import { Avatar } from "@/components/ui";
import { Confirm } from "@/components/community/ui";
import type { Me } from "@/components/community/UpdatesSection";
import { Icon } from "./SocialIcon";
import { Thread, Quote } from "./SocialThread";
import { readReview, readActivity, webLink, type Activity, type Entry, type Review } from "./social-review";
import s from "./review.module.css";

const channels = [
  ["Latest", "pulse"],
  ["Friends", "people"],
  ["My threads", "bubble"],
  ["Saved", "saved"],
] as const;
type Channel = (typeof channels)[number][0];
type Props = {
  userId: string;
  me: Me | null;
  postId?: string;
  posts: Entry[];
  author: string | null;
  tag: string | null;
  text: string | null;
  empty?: string;
  more?: () => void;
  loading: boolean;
};
export default function SocialReview({ postId, userId, posts, me, author, tag, text, empty, more, loading }: Props) {
  const key = "cyphers.sync.review.2." + userId;
  const [store, setStore] = useState(() => readReview(key));
  const [warn, setWarn] = useState("");
  const [channel, setChannel] = useState<Channel>("Latest");
  const [contacts, setContacts] = useState<FriendRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [quote, setQuote] = useState<Entry | null>(null);
  const ids = new Set(contacts?.map((row) => row.id));
  const [pick, setPick] = useState<string | null>(null);
  const home = !postId && !author && !tag && !text;
  useEffect(() => {
    let active = true;
    friends
      .list("online")
      .then((rows) => {
        if (active) {
          setContacts(rows);
          setFailed(false);
        }
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [channel]);
  function save(next: Review) {
    setStore(next);
    try {
      sessionStorage.setItem(key, JSON.stringify(next));
      setWarn("");
    } catch {
      setWarn("This tab is low on space. New changes will be lost on refresh. Remove a photo to free up space.");
    }
  }
  const actor = { id: userId, name: me?.name || "A member" };
  function update(id: string, a: Activity) {
    const entry = entries.find((item) => item.p.id === id);
    if (entry) {
      if (!entry.a.repostedAt && a.repostedAt) previewNotice(entry.p.user_id, "sync_repost", id, actor);
      if (entry.a.reaction === undefined && a.reaction !== undefined) previewNotice(entry.p.user_id, "sync_like", id, actor);
      if ((a.notes?.length ?? 0) > (entry.a.notes?.length ?? 0)) previewNotice(entry.p.user_id, "sync_comment", id, actor);
    }
    save({ ...store, activity: { ...store.activity, [id]: a } });
  }
  function remove(id: string) {
    const activity = { ...store.activity };
    delete activity[id];
    save({ entries: store.entries.filter((e) => e.id !== id), activity });
  }
  const local = store.entries.filter(
    (p) =>
      (!postId || p.id === postId) &&
      (!author || author === p.user_id) &&
      (!tag || tagsIn(p.body).includes(tag)) &&
      (!text || p.body.toLowerCase().includes(text.toLowerCase())),
  );
  const entries = [...local, ...posts].map((p) => ({ p, a: readActivity(store, userId, p.id) }));
  const visible = entries.filter(
    ({ p, a }) =>
      channel === "Latest" ||
      (channel === "Friends"
        ? ids.has(p.user_id)
        : channel === "Saved"
          ? a.saved
          : p.user_id === userId || a.notes?.length || a.repostedAt),
  );
  // Lift the original rather than copying it, keeping one discussion and one set of reactions.
  if (home && (channel === "Latest" || channel === "My threads")) {
    const time = ({ p, a }: (typeof entries)[number]) => a.repostedAt ?? Date.parse(p.created_at);
    visible.sort((left, right) => time(right) - time(left));
  }
  const count = entries.filter(({ a }) => a.saved).length;
  return (
    <div className={s.shell}>
      {home && (
        <nav aria-label="Sync feeds" className={s.tabs}>
          {channels.map(([name, icon]) => (
            <button
              key={name}
              aria-pressed={channel === name}
              onClick={() => {
                setChannel(name);
                setPick(null);
              }}
            >
              <Icon name={icon} />
              {name}
              {name === "Saved" && count > 0 && <small>{count}</small>}
            </button>
          ))}
        </nav>
      )}
      <div className={s.notice}>
        <i />
        Local preview <span>Feed actions stay here. Chat and Stories are live.</span>
      </div>
      {warn && <p role="alert">{warn}</p>}
      {channel === "Friends" && !!contacts?.length && (
        <nav className={s.contacts} aria-label="Private chats">
          {contacts.map((f) => (
            <Link key={f.id} href={`/chat?with=${f.id}` as never}>
              <Avatar name={f.display_name} src={f.avatar} size={34} />
              <span>
                {f.display_name}
                <small>{isOnline(f.last_active_at) ? "Online · " : ""}Message ↗</small>
              </span>
            </Link>
          ))}
        </nav>
      )}
      {home && (
        <div hidden={channel !== "Latest"}>
          <Composer
            quote={quote}
            clearQuote={() => setQuote(null)}
            userId={userId}
            me={me}
            onAdd={(p) => {
              if (p.quote && quote) previewNotice(quote.user_id, "sync_quote", quote.id, actor);
              save({ ...store, entries: [p, ...store.entries] });
              setPick(p.id);
              setQuote(null);
            }}
          />
        </div>
      )}
      {channel === "Friends" && failed ? (
        <p role="alert">Couldn’t load friends. Switch to Latest and try again.</p>
      ) : channel === "Friends" && !contacts ? (
        <p role="status">Checking your friends…</p>
      ) : !visible.length ? (
        <div className={s.empty}>
          <strong>
            {channel === "Saved"
              ? "Keep a post for later"
              : channel === "Friends"
                ? "No recent posts from friends"
                : channel === "My threads"
                  ? "Your conversations start here"
                  : (empty ?? "No posts yet")}
          </strong>
          {channel !== "Latest" && (
            <>
              <p>
                {channel === "Saved"
                  ? "Tap the bookmark on a post to find it here."
                  : channel === "My threads"
                    ? "Posts you write, repost or comment on will appear here."
                    : "Only people on your friends list appear here."}
              </p>
              <button onClick={() => setChannel("Latest")}>Browse latest</button>
            </>
          )}
        </div>
      ) : null}
      {visible.map(({ p, a }) => (
        <Thread
          key={p.id}
          entry={p}
          canRepost={p.user_id !== userId}
          friend={ids.has(p.user_id)}
          original={p.quote ? entries.find(({ p: e }) => e.id === p.quote)?.p : undefined}
          onQuote={
            home
              ? () => {
                  setChannel("Latest");
                  setQuote({ ...p });
                }
              : undefined
          }
          activity={a}
          me={me}
          show={!!postId || pick === p.id || channel === "My threads"}
          change={(next) => update(p.id, next)}
          remove={p.local ? <Confirm label="Delete" confirm="Delete preview?" danger onConfirm={() => remove(p.id)} /> : null}
        />
      ))}
      {more && (
        <button className={s.restore} disabled={loading} onClick={more}>
          {loading ? "Loading…" : "Load older posts"}
        </button>
      )}
    </div>
  );
}

function Composer({
  userId,
  me,
  onAdd,
  quote,
  clearQuote,
}: {
  quote: Entry | null;
  clearQuote: () => void;
  userId: string;
  me: Me | null;
  onAdd: (entry: Entry) => void;
}) {
  const [body, setBody] = useState("");
  const mentions = useMentions(body);
  const [active, setActive] = useState(false);
  const [mode, setMode] = useState<"poll" | "link" | "photo" | null>(null);
  const [options, setOptions] = useState(["", ""]);
  const [url, setUrl] = useState("");
  const [photo, setPhoto] = useState("");
  const [problem, setProblem] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const choices = options.map((x) => x.trim());
  const duplicate = new Set(choices.map((x) => x.toLowerCase())).size !== choices.length;
  useEffect(() => {
    if (quote) {
      box.current?.focus({ preventScroll: true });
      box.current?.scrollIntoView({ block: "center" });
    }
  }, [quote]);
  async function attach(file?: File) {
    if (!file) return;
    if (file.size > 2000000 || !/^image\/(png|jpeg|gif|webp)$/.test(file.type)) {
      setProblem("Choose a JPG, PNG, GIF or WebP under 2 MB.");
      return;
    }
    const r = new FileReader();
    r.onload = () => {
      setPhoto(String(r.result));
      setMode("photo");
      setProblem("");
    };
    r.onerror = () => setProblem("Unable to read that file.");
    try {
      const framed=await framePhoto(file,"post");if(!framed)return;
      r.readAsDataURL((await shrinkImage(framed, 1600)).blob);
    } catch (e) {
      setProblem((e as Error).message);
    }
  }
  const valid =
    mode === "poll"
      ? body.trim() && !duplicate && choices.every(Boolean)
      : mode === "link"
        ? webLink(url)
        : body.trim() || (mode === "photo" && photo) || quote;
  function add() {
    if (!valid) return;
    onAdd({
      id: crypto.randomUUID(),
      user_id: userId,
      body: body.trim(),
      mentions: mentions.tags,
      author_name: me?.name ?? "You",
      author_avatar: me?.avatar ?? null,
      created_at: new Date().toISOString(),
      photo_url: mode === "photo" ? photo : null,
      local: true,
      choices: mode === "poll" ? choices : undefined,
      quote: quote?.id,
      url: mode === "link" ? webLink(url)?.href : undefined,
    });
    setMode(null);
    setBody("");
    mentions.select([]);
    setOptions(["", ""]);
    setUrl("");
    setPhoto("");
    setActive(false);
    setProblem("");
  }
  const open = active || !!quote || !!mode || !!body;
  return (
    <section
      className={s.compose}
      onPaste={(e) => {
        const file = e.clipboardData.files[0];
        if (file) {
          e.preventDefault();
          attach(file);
        }
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        if (e.dataTransfer.files.length) {
          e.preventDefault();
          attach(e.dataTransfer.files[0]);
        }
      }}
      aria-label="Create a local preview post"
    >
      <div className={s.line}>
        <Avatar name={me?.name ?? "You"} src={me?.avatar} size={38} />
        <MentionText mentions={mentions}
          rows={open ? 2 : 1}
          ref={box}
          placeholder={
            mode === "poll" ? "Ask a question…" : quote ? "Add your take…" : "Share a thought, link or screenshot…"
          }
          maxLength={1000}
          value={body}
          onFocus={() => setActive(true)}
          aria-label="Your update"
          setValue={setBody}
        />
        {open && (
          <button
            className={s.quiet}
            aria-label="Clear draft"
            onClick={() => {
              clearQuote();
              setMode(null);
              setBody("");
              mentions.select([]);
              setActive(false);
              setPhoto("");
              setUrl("");
              setOptions(["", ""]);
              setProblem("");
            }}
          >
            <Icon name="x" />
          </button>
        )}
      </div>
      {mode === "poll" && (
        <div className={s.fields}>
          {options.map((o, i) => (
            <div key={i} className={s.line}>
              <input
                value={o}
                aria-label={`Choice ${i + 1}`}
                placeholder={`Choice ${i + 1}`}
                maxLength={60}
                onChange={(e) => setOptions(options.map((v, j) => (j === i ? e.target.value : v)))}
              />
              {options.length > 2 && (
                <button aria-label={`Remove choice ${i + 1}`} onClick={() => setOptions(options.filter((_, j) => i !== j))}>
                  <Icon name="x" />
                </button>
              )}
            </div>
          ))}
          {options.length < 4 && <button onClick={() => setOptions([...options, ""])}>＋ Add choice</button>}
          {duplicate && choices.every(Boolean) && <small>Use different choices.</small>}
        </div>
      )}
      {quote && <Quote post={quote} cancel={clearQuote} />}
      {mode === "link" && (
        <div className={s.line}>
          <input
            autoFocus
            aria-label="Website URL"
            type="url"
            placeholder="https://"
            value={url}
            maxLength={2048}
            onChange={(e) => setUrl(e.target.value)}
          />
          {url && !valid && <small>Use an http or https link.</small>}
        </div>
      )}
      <input
        type="file"
        hidden
        ref={input}
        accept="image/jpeg,image/webp,image/png,image/gif"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          attach(file);
        }}
      />
      {problem && <p role="alert">{problem}</p>}
      {mode === "photo" && photo && (
        <div className={s.line}>
          <img className={s.photo} alt="Local attachment" src={photo} />
          <button
            onClick={() => {
              setMode(null);
              setPhoto("");
            }}
          >
            Remove
          </button>
        </div>
      )}
      <div className={s.tools}>
        <button onClick={() => input.current?.click()}>
          <Icon name="image" />
          Photo
        </button>
        <button
          aria-pressed={mode === "poll"}
          onClick={() => {
            setMode(mode === "poll" ? null : "poll");
            box.current?.focus();
          }}
        >
          <Icon name="poll" />
          Poll
        </button>
        <button aria-pressed={mode === "link"} onClick={() => setMode(mode === "link" ? null : "link")}>
          <Icon name="link" />
          Link
        </button>
        <button className={s.submit} disabled={!valid} onClick={add}>
          Post
          <Icon name="send" size={15} />
        </button>
      </div>
    </section>
  );
}
