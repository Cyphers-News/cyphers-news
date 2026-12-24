"use client";

import dynamic from "next/dynamic";
import { EditText } from "./SyncActions";
import { PostFeedback } from "./PostFeedback";
import Link from "next/link";
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { roomBeside, splitGif, withGif, type Gif } from "@/lib/community/gifs";
import { previewFeedback, MAX_POST, posts as api, postsMissing, type Peeks, type Post } from "@/lib/community/posts";
import { addressIn, without, type Found } from "@/lib/links/in-words";
import { whyNot } from "@/lib/links/known";
import { sayEarned } from "@/lib/social/earned";
import { EarnsChip } from "./EarnsChip";
import { ChosenGif, GifButton, GifView } from "./GifPick";
import { bringIn, keepStill, typingIn } from "./in-sight";
import { MentionText, useMentions, PostText } from "./MentionText";
import type { Tag } from "@/lib/community/mentions";
import { miniBtn, primaryBtn } from "@/components/form-styles";
import { Avatar } from "@/components/ui";
import { Card } from "./ProfileCards";
import { LoadMore } from "./LoadMore";
import { Confirm, Empty, MemberLink, Notice, Skeleton, When } from "./ui";
import { Icon } from "../sync/SocialIcon";
import { asExtra, HeldView, onItsWay, useHeld, VideoButton } from "./ComposerExtra";
import { PictureButton, PicturePreview, usePicture } from "./PictureField";
import { isClip, PostExtra } from "./PostExtra";
import { PostSafety, QuotedPhoto, usePostReport } from "./PostSafety";

/*
 * Updates: what members are saying and showing. The same feed serves Sync
 * (everyone, with the composer, live), the member's own page (their latest,
 * with the composer) and another member's page (theirs, read only).
 */

const SocialReview = dynamic(() => import("../sync/SocialReview"), {
  loading: () => <Skeleton rows={2} lines={3} />,
});

/** How often a live feed looks for new posts. */
const LIVE_EVERY = 30_000;
/** How long the typing rests before a web address in it is taken to be finished. */
const RESTS = 1500;

/** A page that could not say what its posts carry, how they were taken or what was said (all fail quietly) leaves on them what the feed already knew: a video that is playing is not taken away, nor a comment half written. */
function withKnown(page: Post[], known: Post[]): Post[] {
  const by = new Map(known.flatMap((p) => [p, p.original]).flatMap((p) => (p ? [[p.id, p] as const] : [])));
  const keep = (p: Post): Post => ({ ...p, extra: p.extra ?? by.get(p.id)?.extra });
  return page.map((p) => {
    const had = by.get(p.id);
    return {
      ...keep(p),
      // what was pressed since the numbers that stay is still newer than they are
      asked: p.feedback && p.reactions ? p.asked : (had ?? p).asked,
      feedback: p.feedback ?? had?.feedback,
      reactions: p.reactions ?? had?.reactions,
      peeks: p.peeks ?? had?.peeks,
      lately: p.lately ?? had?.lately,
      ...(p.original && { original: keep(p.original) }),
    };
  });
}

/** The signed-in member, for the composer's picture. */
export type Me = { name: string; avatar: string | null };

export function UpdatesFeed({
  preview = false,
  postId,
  userId,
  author = null,
  compose = false,
  limit = 20,
  title,
  moreHref,
  card = true,
  me = null,
  live = false,
  tag = null,
  text = null,
  empty,
}: {
  userId: string;
  preview?: boolean;
  postId?: string;
  /** Only this member's updates; null for everyone's. */
  author?: string | null;
  compose?: boolean;
  limit?: number;
  title?: string;
  /** Where "All updates" goes, when the list is cut short. */
  moreHref?: string;
  /** Wrapped in a Card (profile pages) or bare (Sync). */
  card?: boolean;
  me?: Me | null;
  /** Look for new posts every half minute and put them on top. */
  live?: boolean;
  /** Only the posts carrying this hashtag (lower case, no #). */
  tag?: string | null;
  /** Only the posts containing these words. */
  text?: string | null;
  /** What an empty list says, instead of the usual line. */
  empty?: string;
}) {
  const [rows, setRows] = useState<Post[] | null>(preview ? [{
    id: "guide", user_id: "guide", author_name: "Cyphers Desktop", author_avatar: "/res/cyphers-glitch.png",
    body: "Start with a phrase in the calculator. Share your find in Log, then bring the conversation here.",
    photo_url: null, created_at: "", feedback: { likes: 0, liked: false, comments: 0 },
  }] : null);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hasMore, setHasMore] = useState(false);

  /** Apply a page: the first replaces, a later one appends. Errors land in the notice; a missing table in its own note. */
  const apply = useCallback(
    (before: string | null) => (page: Post[]) => {
      setRows((cur) => (before ? [...new Map([...(cur ?? []), ...page].map((p) => [p.id, p])).values()] : page));
      setHasMore(page.length === limit);
      setError(null);
    },
    [limit],
  );
  /** Comments that came after their posts. A page fetched again meanwhile has newer ones. */
  const later = useCallback((asked: number, found: Peeks) => {
    keepStill(() => setRows((cur) => cur && cur.map((p) => (p.asked === asked ? { ...p, ...found.get(p.id) } : p))));
  }, []);
  const fail = useCallback((e: Error) => {
    if (postsMissing(e.message)) setMissing(true);
    else setError(e.message);
    setRows((cur) => cur ?? []);
  }, []);

  /** The newest page once more: whatever is new goes on top, and what had been read further down stays. */
  const renew = useEffectEvent((page: Post[]) => {
    const latest = new Set(page.map((p) => p.id));
    // a video starts from the beginning when it is moved in the page, and a field loses the cursor
    const settled = !!document.querySelector('li[id^="post-"] iframe') || !!typingIn();
    if (page.length === limit && rows?.length && !rows.some((p) => latest.has(p.id))) {
      // so much has come in since that this page and what is here no longer meet: from the top again, unless somebody is in the middle of something
      if (!settled) apply(null)(page);
      return;
    }
    keepStill(() =>
      setRows((cur) => {
        if (!cur) return page;
        const next = [
          ...withKnown(page, cur),
          ...(page.length < limit
            ? []
            : cur.filter(
                (p) =>
                  !latest.has(p.id) &&
                  (p.feed_at ?? p.created_at) < (page[page.length - 1].feed_at ?? page[page.length - 1].created_at),
              )),
        ];
        if (!settled) return next;
        // so meanwhile what is on the page keeps its place, and only new posts come on top
        const [by, here] = [new Map(next.map((p) => [p.id, p])), new Set(cur.map((p) => p.id))];
        return [...next.filter((p) => !here.has(p.id)), ...cur.flatMap((p) => by.get(p.id) ?? [])];
      }),
    );
  });

  /** What the posts here were asked for: somebody who comes back to the page asks the same again (it was kept alive behind the next one), and is still as far down as they were. */
  const answers = useRef("");
  useEffect(() => {
    if (preview) return;
    let alive = true;
    const asked = JSON.stringify([postId, author, limit, tag, text, userId]);
    api
      .list({ postId, author, limit, tag, text, viewer: userId, later })
      .then((page) => {
        if (!alive) return;
        if (answers.current === asked) {
          renew(page);
          setError(null);
          return;
        }
        answers.current = asked;
        apply(null)(page);
      })
      .catch((e: Error) => alive && fail(e));
    return () => {
      alive = false;
    };
  }, [preview, postId, author, limit, tag, text, userId, later, apply, fail]);

  // live: the first page again every so often, and whatever is new goes on top
  useEffect(() => {
    if (!live || preview) return;
    const tick = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        renew(await api.list({ author, limit, tag, text, viewer: userId }));
      } catch {
        // the next tick tries again
      }
    };
    const t = setInterval(() => void tick(), LIVE_EVERY);
    window.addEventListener("cyphers:sync-shared", tick);
    return () => {
      clearInterval(t);
      window.removeEventListener("cyphers:sync-shared", tick);
    };
  }, [preview, live, author, limit, tag, text, userId]);

  async function more(before: string | null) {
    if (busy) return;
    setBusy(true);
    try {
      apply(before)(await api.list({ author, before, limit, tag, text, viewer: userId, later }));
    } catch (e) {
      fail(e as Error);
    } finally {
      setBusy(false);
    }
  }

  // Local Sync review never mounts the live publish/delete controls.
  if (!preview && previewFeedback && !card) {
    if (error || missing) return <Notice tone="bad">{error || "Could not load posts."}</Notice>;
    if (!rows) return <Skeleton rows={2} lines={3} />;
    return (
      <SocialReview
        postId={postId}
        key={userId}
        userId={userId}
        me={me}
        posts={rows}
        author={author}
        tag={tag}
        text={text}
        empty={empty}
        more={
          hasMore ? () => void more(rows[rows.length - 1]?.feed_at ?? rows[rows.length - 1]?.created_at ?? null) : undefined
        }
        loading={busy}
      />
    );
  }

  const body = (
    <div className="flex flex-col gap-3">
      {compose && !missing && (
        <PostComposer userId={userId} me={me} onPosted={(p) => setRows((cur) => [p, ...(cur ?? []).filter((x) => x.id !== p.id)])} />
      )}
      {missing ? (
        <Notice>
          Updates switch on once the posts table is added: supabase/migrations/20261213190000_posts_and_links.sql.
        </Notice>
      ) : error ? (
        <Notice tone="bad">{error}</Notice>
      ) : rows === null ? (
        <Skeleton rows={3} lines={3} />
      ) : rows.length === 0 ? (
        <Empty>
          {empty ??
            (author
              ? author === userId
                ? "You have not posted an update yet."
                : "No updates yet."
              : "Nobody has posted yet. Say something.")}
        </Empty>
      ) : (
        <ul className="m-0 p-0 list-none flex flex-col gap-3">
          {rows.map((p) => (
            <PostCard
              key={p.id}
              post={p}
              userId={userId}
              me={me}
              alone={!!postId}
              onEdited={(body, edited_at, mentions) =>
                setRows((cur) => cur?.map((x) => (x.id === p.id ? { ...x, body, edited_at, mentions } : x)) ?? null)
              }
              onRemoved={() => setRows((cur) => (cur ?? []).filter((x) => x.id !== p.id))}
              onError={setError}
            />
          ))}
        </ul>
      )}
      {rows &&
        rows.length > 0 &&
        hasMore &&
        (moreHref ? (
          <Link href={moreHref as never} className="self-start text-small text-ink-2 hover:text-primary">
            All updates
          </Link>
        ) : (
          <LoadMore
            onClick={() => void more(rows[rows.length - 1]?.feed_at ?? rows[rows.length - 1]?.created_at ?? null)}
            busy={busy}
            hasMore={hasMore}
          />
        ))}
    </div>
  );

  if (!card) return body;
  return <Card title={title ?? "Updates"}>{body}</Card>;
}

/**
 * The box at the top of the feed: your picture, a plain line to type on, and
 * a picture, a video or a link to add. A web address in the words is taken
 * out of them, and one from YouTube, X or Instagram becomes a card under them
 * (ComposerExtra.tsx).
 */
function PostComposer({ userId, me, onPosted }: { userId: string; me: Me | null; onPosted: (p: Post) => void }) {
  const [text, setText] = useState("");
  const mentions = useMentions(text);
  const picture = usePicture();
  const [gif, setGif] = useState<Gif | null>(null);
  const extra = useHeld();
  const { held } = extra;
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  /** What there is to say about the post that just went. */
  const [said, setSaid] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const pasted = useRef(false);
  const caret = useRef<number | null>(null);

  const toWords = () => box.current?.focus({ preventScroll: true });
  const quiet = () => {
    setProblem(null);
    setSaid(null);
  };

  /** Take an address out of the words and look at it. */
  function take(found: Found) {
    if (held && held.kind !== "field") {
      // one that can't be shared anyway is no reason to take the other off
      const no = whyNot(new URL(found.address));
      return setProblem(no ? `${no} Take this address out of the words.` : "One link or video in a post. Take that one off first, or take this address out of the words.");
    }
    if (held?.kind === "field" && held.address.trim())
      return setProblem("One link in a post. Put the first one right or take it off, or take this address out of the words.");
    const cut = without(text, found);
    const at = box.current?.selectionStart ?? text.length;
    caret.current = at <= found.start ? Math.min(at, cut.at) : Math.max(cut.at, at - (text.length - cut.text.length));
    quiet();
    setText(cut.text);
    void extra.look(found.address);
  }
  // the words changed under the typing: the caret stays where it was in them
  useLayoutEffect(() => {
    if (caret.current !== null && document.activeElement === box.current) box.current?.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  }, [text]);

  // an address is finished when it was pasted, when a space comes after it, or when the typing rests
  const found = busy ? null : addressIn(text);
  const finished = found && /\s/.test(text[found.end] ?? "");
  const taking = useRef(take);
  useEffect(() => {
    taking.current = take;
  });
  useEffect(() => {
    // a paste counts for the words it brought, not for an address typed after them
    const now = finished || pasted.current;
    pasted.current = false;
    if (!found) return;
    const t = setTimeout(() => taking.current(found), now ? 0 : RESTS);
    return () => clearTimeout(t);
    // the words are what it goes by: `found` is read from them afresh each time
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, busy, held?.kind]);

  // a chosen GIF makes the box taller: Post stays on the screen
  useEffect(() => {
    if (gif) box.current?.closest(".surface-card")?.scrollIntoView({ block: "nearest" });
  }, [gif]);

  async function post() {
    if (busy) return;
    // an address still in the words, or in its field, goes first: the post waits for its card
    if (found) return take(found);
    if (held?.kind === "field" && held.address.trim()) return void extra.add(held.address);
    // the button is off while it sends, and the browser then forgets the keyboard was on it
    const keyed = !!document.activeElement?.matches(":focus-visible");
    setBusy(true);
    quiet();
    try {
      const clip = held?.kind === "clip" ? held.clip : null;
      const p = await api.create(userId, withGif(text, gif), clip?.poster ?? picture.file, mentions.tags, asExtra(held));
      // one with a card that could not be read back has the time of this device on it, not the database's
      sayEarned(asExtra(held) ? api.timeOf(p.id) : p.created_at);
      const put = () => {
        onPosted(p);
        // what was typed meanwhile stays
        setText((now) => (now.startsWith(text) ? now.slice(text.length).trimStart() : now));
        mentions.select([]);
        setGif(null);
        picture.drop();
        extra.drop();
      };
      bringIn(box.current?.closest(".surface-card"), put, () => document.getElementById("post-" + p.id));
      if (clip && (p.extra?.kind === "clip" ? p.extra.card?.state : clip.state) !== "up")
        setSaid("Your video is up for you. Everybody else can watch it once a moderator has had a look.");
    } catch (e) {
      const why = (e as Error).message;
      // a video's picture is taken from the video: there is no photo to choose again
      setProblem(held?.kind === "clip" && /picture could not be approved/i.test(why) ? "A picture from this video could not be approved. Take the video off and choose another one." : why);
    } finally {
      setBusy(false);
      if (keyed) requestAnimationFrame(() => document.activeElement === document.body && toWords());
    }
  }

  const room = roomBeside(gif, MAX_POST);
  const over = text.length > room;
  const filming = held?.kind === "sending" || held?.kind === "clip";
  const empty = !text.trim() && !picture.file && !gif && !asExtra(held);
  const wrong = problem ?? extra.problem ?? picture.problem;

  return (
    <div className="surface-card p-4 flex gap-3 scroll-mb-24 desk:scroll-mb-4">
      {me && (
        <span className="shrink-0 pt-[2px]">
          <Avatar src={me.avatar} name={me.name} size={40} />
        </span>
      )}
      <div className="flex-1 min-w-0 flex flex-col gap-2">
        <MentionText mentions={mentions}
          ref={box}
          value={text}
          setValue={(next) => {
            quiet();
            setText(next);
          }}
          onPaste={() => {
            pasted.current = true;
          }}
          rows={3}
          maxLength={MAX_POST + 50}
          placeholder="Share a thought, photo or @mention…"
          aria-label="Your update"
          id="post-update"
          className="w-full bg-transparent border-0 p-0 pt-[0.35em] text-ink-1 text-[1rem] leading-[1.5] outline-none resize-y [field-sizing:content] max-h-[45vh] placeholder:text-ink-4 min-h-[5em]"
        />
        <PicturePreview picture={picture} />
        {gif && (
          <ChosenGif
            gif={gif}
            busy={busy}
            onDrop={() => {
              setGif(null);
              if (matchMedia("(pointer: fine)").matches) toWords();
            }}
          />
        )}
        <HeldView extra={extra} disabled={busy} done={toWords} />
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-line-soft">
          {/* a video brings its own picture, so it goes with neither; and a GIF goes with words alone */}
          {!filming && !gif && <PictureButton picture={picture} disabled={busy} />}
          {!held && !picture.file && !gif && <VideoButton extra={extra} disabled={busy} />}
          {!held && !gif && (
            <button type="button" disabled={busy} onClick={() => extra.field()} className={`${miniBtn} pointer-coarse:min-h-10`}>
              + Link
            </button>
          )}
          {!held && !picture.file && <GifButton gif={gif} disabled={busy} onChoose={setGif} />}
          <span className={`num text-micro ${over ? "text-danger-text" : "text-ink-4"}`}>
            {text.length}/{room}
          </span>
          {wrong && (
            <span role="alert" className="text-tiny text-danger-text">
              {wrong}
            </span>
          )}
          <span className="ml-auto flex items-center gap-2">
            <EarnsChip what="post" />
            <button type="button" onClick={() => void post()} disabled={busy || empty || over || onItsWay(held)} className={primaryBtn}>
              {busy ? "Posting…" : "Post"}
            </button>
          </span>
        </div>
        {/* to the eye the post itself says it, right below */}
        <p role="status" className="sr-only">
          {said}
        </p>
      </div>
    </div>
  );
}

/** One update: who, when, the words, the picture, and what it carries. The author can delete it. */
function PostCard({
  post,
  userId,
  me,
  alone,
  onEdited,
  onRemoved,
  onError,
}: {
  post: Post;
  userId: string;
  me: Me | null;
  /** The only post on the page. */
  alone: boolean;
  onEdited: (body: string, edited: string, mentions: Tag[]) => void;
  onRemoved: () => void;
  onError: (m: string) => void;
}) {
  const { flag, reportForm } = usePostReport(post);
  const mine = post.user_id === userId;
  const [edit, setEdit] = useState(false);
  const { words, gif } = splitGif(post.body);
  const { original } = post;
  const quoted = original && splitGif(original.body);
  return (
    <li id={"post-" + post.id} className="group surface-card p-4 flex flex-col gap-3">
      {post.shared_by && (
        <div className="flex items-center gap-2 text-small text-primary">
          <Icon name="repost" size={16} />
          {post.shared_by === userId ? "You" : (post.shared_name ?? "A member")} reposted{" "}
          {post.feed_at && <When iso={post.feed_at} />}
        </div>
      )}
      <div className="flex items-center gap-2">
        <div className="flex flex-1 min-w-0 flex-wrap items-center gap-2 font-semibold">
          <MemberLink id={post.user_id} name={post.author_name} avatar={post.author_avatar} size={38} />
          <When iso={post.created_at} className="text-tiny text-ink-4 font-normal" />
          {post.edited_at && <span className="text-tiny font-normal text-ink-3">Edited</span>}
          {mine && !edit && (
            <button type="button" onClick={() => setEdit(true)} className={miniBtn + " ml-auto"}>
              Edit
            </button>
          )}
          {mine && !edit && (
            <Confirm
              label="Delete"
              confirm="Delete?"
              danger
              className="bg-transparent border-0 p-0 text-tiny font-normal text-ink-4 hover:text-danger-text cursor-pointer desk:opacity-0 desk:group-hover:opacity-100 focus-visible:opacity-100"
              onConfirm={() =>
                api
                  .remove(post)
                  .then(onRemoved)
                  .catch((e) => onError((e as Error).message))
              }
            />
          )}
        </div>
        {flag}
      </div>
      {reportForm}
      {edit ? (
        <EditText
          id={post.id}
          body={post.body}
          initialTags={post.mentions}
          photo={!!post.photo_url || !!post.extra}
          onCancel={() => setEdit(false)}
          onSaved={(body, at, tags) => {
            onEdited(body, at, tags);
            setEdit(false);
          }}
        />
      ) : (
        <>
          {words && (
            <p className="m-0 text-[0.95rem] text-ink-1 whitespace-pre-wrap break-words leading-[1.55]">
              <PostText {...post} body={words} />
            </p>
          )}
          {gif && <GifView gif={gif} />}
        </>
      )}
      {post.photo_url && !isClip(post) && (
        <PostSafety post={post}>
          <a href={post.photo_url} target="_blank" rel="noopener noreferrer" className="self-start">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={post.photo_url}
              alt=""
              loading="lazy"
              className="max-h-[520px] w-auto max-w-full rounded-tile border border-line-soft"
            />
          </a>
        </PostSafety>
      )}
      <Carried post={post} userId={userId} />
      {/* every post has something in it: this one has a card that could not be read */}
      {!post.body && !post.photo_url && !post.extra && !original && (
        <p className="m-0 text-small text-ink-3">What this post carries could not be loaded. Reload the page to see it.</p>
      )}
      {original && (
        <blockquote className="m-0 p-4 rounded-tile border border-line-ctrl bg-well flex flex-col gap-2">
          <Link href={`/sync?post=${original.id}` as never} className="text-primary font-semibold hover:underline">
            {original.author_name} ↗
          </Link>
          {quoted?.words && <p className="m-0 text-small whitespace-pre-wrap break-words"><PostText {...original} body={quoted.words} /></p>}
          {quoted?.gif && <GifView gif={quoted.gif} />}
          {isClip(original) && original.photo_url ? (
            <QuotedPhoto post={original}>
              <PostExtra post={original} userId={userId} compact />
            </QuotedPhoto>
          ) : (
            <>
              {original.photo_url && (
                <QuotedPhoto post={original}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={original.photo_url}
                    alt="Quoted attachment"
                    loading="lazy"
                    className="max-h-60 max-w-full object-contain rounded-tile self-start"
                  />
                </QuotedPhoto>
              )}
              <PostExtra post={original} userId={userId} compact />
            </>
          )}
        </blockquote>
      )}
      <PostFeedback key={userId} post={post} userId={userId} me={me} alone={alone} />
    </li>
  );
}

/** What a post carries. A video can be hidden by whoever does not want to see it, as a photo can. */
function Carried({ post, userId }: { post: Post; userId: string }) {
  const card = <PostExtra post={post} userId={userId} />;
  return isClip(post) && post.photo_url ? <PostSafety post={post}>{card}</PostSafety> : card;
}
