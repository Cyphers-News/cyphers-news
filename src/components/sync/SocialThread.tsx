"use client";
import { PostText } from "../community/MentionText";
import { PostSafety, QuotedPhoto, usePostReport } from "../community/PostSafety";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { piecesOf } from "@/lib/community/hashtags";
import { MemberLink, When, Confirm } from "@/components/community/ui";
import { Avatar } from "@/components/ui";
import type { Me } from "@/components/community/UpdatesSection";
import { Icon } from "./SocialIcon";
import { reactions, webLink, type Note, type Activity, type Entry } from "./social-review";
import s from "./review.module.css";

export function Quote({ post, cancel }: { post?: Entry; cancel?: () => void }) {
  return (
    <blockquote className={s.quote}>
      {cancel && (
        <button aria-label="Remove quote" onClick={cancel}>
          <Icon name="x" />
        </button>
      )}
      {post ? (
        <>
          <strong>{post.author_name}</strong>
          <p>{post.body ? <PostText {...post} /> : post.url || (post.photo_url ? "Photo" : "Quoted post")}</p>
          {post.photo_url && (
            <QuotedPhoto post={post}>
              <img src={post.photo_url} alt="Quoted attachment" />
            </QuotedPhoto>
          )}
        </>
      ) : (
        "Original post unavailable"
      )}
    </blockquote>
  );
}
function content(body: string) {
  return body.split(/(https?:\/\/[^\s<>]+)/gi).map((part, i) => {
    const url = i % 2 ? webLink(part) : null;
    return url ? (
      <a key={i} href={url.href} target="_blank" rel="noopener noreferrer nofollow ugc">
        {part}
      </a>
    ) : (
      piecesOf(part).map((piece, j) =>
        typeof piece === "string" ? (
          piece
        ) : (
          <Link key={i + "-" + j} href={`/sync?tag=${piece.tag}` as never}>
            #{piece.raw}
          </Link>
        ),
      )
    );
  });
}
export function Thread({
  entry: p,
  friend,
  canRepost,
  original,
  onQuote,
  activity: a,
  me,
  show,
  change,
  remove,
}: {
  entry: Entry;
  friend: boolean;
  canRepost: boolean;
  original?: Entry;
  onQuote?: () => void;
  activity: Activity;
  me: Me | null;
  show: boolean;
  change: (a: Activity) => void;
  remove: ReactNode;
}) {
  const [open, setOpen] = useState(show);
  const [share, setShare] = useState<"above" | "below" | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [tray, setTray] = useState(false);
  const [draft, setDraft] = useState("");
  const [parent, setParent] = useState<string | null>(null);
  const [full, setFull] = useState(false);
  const [large, setLarge] = useState(false);
  const text = useRef<HTMLTextAreaElement>(null);
  const notes = a.notes ?? [];
  const current = a.reaction === undefined ? null : reactions[a.reaction];
  const { flag, reportForm } = usePostReport(p);
  const long = p.body.length > 360 || p.body.split("\n").length > 7;
  const add = (n: Note) => {
    change({ ...a, notes: [...notes, n] });
    setOpen(true);
  };
  const react = (i: number) => {
    change({ ...a, reaction: i === a.reaction ? undefined : i });
    setTray(false);
  };
  const target = notes.find((n) => n.id === parent);
  function respond(id?: string) {
    setParent(id ?? null);
    setOpen(true);
    requestAnimationFrame(() => text.current?.focus());
  }
  const note = (n: Note) => (
    <div className={s.note} key={n.id}>
      <div className={s.line}>
        <Avatar src={me?.avatar} name={me?.name ?? "You"} size={26} />
        <b>You</b>
        <When iso={n.at} />
      </div>
      <p>{content(n.body)}</p>
      <div className={s.noteTools}>
        <button onClick={() => respond(n.id)}>Reply</button>
        <button
          aria-pressed={!!n.heart}
          onClick={() => change({ ...a, notes: notes.map((v) => (v.id === n.id ? { ...v, heart: !n.heart } : v)) })}
        >
          <Icon name="heart" size={14} fill={n.heart} />
          {n.heart ? "Liked" : "Like"}
        </button>
        <Confirm
          label="Remove"
          confirm="Remove?"
          danger
          onConfirm={() => {
            change({
              ...a,
              notes: notes.filter((v) => v.id !== n.id).map((v) => (v.parent === n.id ? { ...v, parent: n.parent } : v)),
            });
            if (parent === n.id) setParent(null);
          }}
        />
      </div>
    </div>
  );
  function branch(root: Note, depth = 0): ReactNode {
    const children = notes.filter((n) => n.parent === root.id);
    return (
      <div className={s.branch} key={root.id}>
        {note(root)}
        {children.length > 0 && (
          <div className={depth < 2 ? s.indent : undefined}>{children.map((n) => branch(n, depth + 1))}</div>
        )}
      </div>
    );
  }
  return (
    <article id={"post-" + p.id} className={s.post}>
      {a.repostedAt && (
        <div className={s.reposted} role="status">
          <Icon name="repost" size={16} /> You reposted <When iso={new Date(a.repostedAt).toISOString()} />
          <button onClick={() => change({ ...a, repostedAt: undefined })}>Undo</button>
        </div>
      )}
      <div className={s.head}>
        <MemberLink id={p.user_id} name={p.author_name} avatar={p.author_avatar} size={40} />
        <When iso={p.created_at} />
        {p.local && <small>Preview</small>}
        <span className={s.grow} />
        {friend && (
          <Link className={s.message} href={`/chat?with=${p.user_id}` as never}>
            Message ↗
          </Link>
        )}
        {remove}
        <button
          className={s.bookmark}
          aria-label={a.saved ? "Unsave post" : "Save post"}
          title={a.saved ? "Remove from saved posts" : "Save post"}
          aria-pressed={!!a.saved}
          onClick={() => change({ ...a, saved: !a.saved })}
        >
          <Icon name="saved" fill={!!a.saved} size={20} />
        </button>
        {flag}
      </div>
      {reportForm}
      {p.body && (
        <div>
          <p className={s.copy + " " + (long && !full ? s.limit : "")}><PostText {...p} plain={content} /> </p>
          {long && (
            <button className={s.read} onClick={() => setFull(!full)}>
              {full ? "Show less" : "Read more"}
            </button>
          )}
        </div>
      )}
      <PostSafety post={p}>
        {p.photo_url && (
          <button
            className={s.picture}
            aria-expanded={large}
            aria-label={large ? "Reduce photo" : "Expand photo"}
            onClick={() => setLarge(!large)}
          >
            <img alt="Post attachment" src={p.photo_url} loading="lazy" />
          </button>
        )}
      </PostSafety>
      {p.choices && (
        <div className={s.poll}>
          {p.choices.map((v, i) => (
            <button key={i} aria-pressed={a.vote === i} onClick={() => change({ ...a, vote: a.vote === i ? undefined : i })}>
              <span>{v}</span>
              {a.vote !== undefined && <b>{a.vote === i ? "✓ 100%" : "0%"}</b>}
            </button>
          ))}
          <small>{a.vote === undefined ? "Vote for one option" : "1 local vote · Tap again to undo"}</small>
        </div>
      )}
      {p.quote && <Quote post={original} />}
      {p.url && webLink(p.url) && (
        <a className={s.link} href={webLink(p.url)?.href} target="_blank" rel="noopener noreferrer nofollow ugc">
          <Icon name="link" />
          <span>
            {webLink(p.url)?.hostname}
            <small>{p.url}</small>
          </span>
          ↗
        </a>
      )}
      <div className={s.actions}>
        <div
          className={s.react}
          onKeyDown={(e) => {
            if (e.key === "Escape") setTray(false);
          }}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setTray(false);
          }}
        >
          <button aria-pressed={!!current} onClick={() => react(a.reaction ?? 0)}>
            {current ? (
              <>
                <span>{current[0]}</span>
                {a.reaction === 0 ? "Liked" : current[1]}
              </>
            ) : (
              <>
                <Icon name="heart" />
                Like
              </>
            )}
          </button>
          <button aria-label="Choose reaction" aria-expanded={tray} onClick={() => setTray(!tray)}>
            <Icon name="down" size={15} />
          </button>
          {tray && (
            <div className={s.tray} role="group" aria-label="Reactions">
              {reactions.map(([glyph, label], i) => (
                <button
                  key={label}
                  title={label}
                  aria-label={label}
                  aria-pressed={a.reaction === i}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => react(i)}
                >
                  {glyph}
                </button>
              ))}
            </div>
          )}
        </div>
        <button aria-expanded={open} onClick={() => (open ? setOpen(false) : respond())}>
          <Icon name="bubble" />
          {open ? "Hide" : "Comment"}
          {notes.length > 0 && <b>{notes.length}</b>}
        </button>
        {(canRepost || onQuote) && (
          <div
            className={s.reply}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) setShare(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setShare(null);
                trigger.current?.focus();
              }
            }}
          >
            <button
              ref={trigger}
              aria-expanded={!!share}
              aria-pressed={!!a.repostedAt}
              onClick={(e) => {
                e.currentTarget.focus({ preventScroll: true });
                setShare(
                  share
                    ? null
                    : window.innerHeight - e.currentTarget.getBoundingClientRect().bottom < 175
                      ? "above"
                      : "below",
                );
              }}
            >
              <Icon name="repost" />
              {a.repostedAt ? "Reposted" : "Repost"}
              <Icon name="down" size={14} />
            </button>
            {share && (
              <div
                role="group"
                aria-label="Repost options"
                className={s.shareMenu}
                data-side={share}
                onMouseDown={(e) => e.preventDefault()}
              >
                {canRepost && (
                  <button
                    onClick={(e) => {
                      const post = e.currentTarget.closest("article");
                      setShare(null);
                      trigger.current?.focus({ preventScroll: true });
                      change({ ...a, repostedAt: a.repostedAt ? undefined : Date.now() });
                      if (!a.repostedAt) requestAnimationFrame(() => post?.scrollIntoView({ block: "nearest" }));
                    }}
                  >
                    <Icon name="repost" />
                    {a.repostedAt ? "Undo repost" : "Repost"}
                  </button>
                )}
                {onQuote && (
                  <button
                    onClick={() => {
                      setShare(null);
                      onQuote();
                    }}
                  >
                    <Icon name="quote" size={16} />
                    Quote
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
      {open && (
        <div className={s.discussion}>
          {notes.filter((n) => !n.parent).map((n) => branch(n))}
          {target && (
            <div className={s.line}>
              <span className={s.ellipsis}>Replying to “{target.body}”</span>
              <button aria-label="Cancel reply" onClick={() => setParent(null)}>
                <Icon name="x" />
              </button>
            </div>
          )}
          <form
            className={s.line}
            onSubmit={(e) => {
              e.preventDefault();
              if (!draft.trim()) return;
              add({ id: crypto.randomUUID(), body: draft.trim(), at: new Date().toISOString(), parent: target?.id });
              setDraft("");
              setParent(null);
            }}
          >
            <Avatar name={me?.name ?? "You"} src={me?.avatar} size={30} />
            <textarea rows={2}
              ref={text}
              aria-label="Write a comment"
              placeholder={target ? "Write a reply…" : "Join the conversation…"}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={500}
            />
            <button className={s.submit} disabled={!draft.trim()} aria-label="Add locally">
              <Icon name="send" />
            </button>
          </form>
        </div>
      )}
    </article>
  );
}
