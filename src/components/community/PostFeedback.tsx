"use client";

import { EditText } from "./SyncActions";
import { syncDetails, type SyncDetails } from "@/lib/community/sync-details";
import { Repost } from "./Repost";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useIsAdmin } from "@/lib/admin-client";
import { namesFor } from "@/lib/community/profile-extras";
import { miniBtn } from "@/components/form-styles";
import { Icon } from "@/components/sync/SocialIcon";
import { gifInLine, withGif, type Gif } from "@/lib/community/gifs";
import { shrinkImage } from "@/lib/community/image";
import { PEEKS } from "@/lib/community/peeks";
import { previewFeedback, whyRefused, type Post } from "@/lib/community/posts";
import { sayEarned } from "@/lib/social/earned";
import { uploadPicture } from "@/lib/uploads/client";
import { CommentBox } from "./CommentBox";
import { CommentPeeks } from "./CommentPeeks";
import { bringIn } from "./in-sight";
import { WordsAndGif } from "./GifPick";
import { PhotoPress, usePicture } from "./PictureField";
import { ReactionBoxes } from "./ReactionBoxes";
import { ReportContent } from "./ReportContent";
import { SyncReactions } from "./SyncReactions";
import { Confirm, MemberLink, Skeleton, When } from "./ui";
import type { Me } from "./UpdatesSection";
import s from "./message.module.css";

type Reply = SyncDetails & {
  id: string;
  user_id: string;
  body: string;
  photo_url?: string | null;
  created_at: string;
  reply_to?: string | null;
  parent?: { name: string; body: string; photo?: boolean };
  /** When its reactions were asked for. */
  asked?: number;
  name: string;
  avatar: string | null;
};
const pageSize = 20;
/** How many of one member's comments earn under one post in a day. The database keeps the score; this only says so. */
const EARN_TIMES = 3;
/** Whether this database keeps photos on comments (20261223210000_social_round.sql). One that does not says so once, and is not asked again. */
let photosKept = true;

type Row = Omit<Reply, "name" | "avatar" | "parent" | "asked">;
/** A page of a post's comments, the newest first, and how many there are; and the ones they answer that are not on it. */
async function commentsOf(postId: string, offset: number): Promise<{ rows: Row[]; answered: Row[]; count: number | null }> {
  const sb = supabaseBrowser();
  const columns = () => "id,user_id,body,created_at,reply_to" + (photosKept ? ",photo_url" : "");
  const ask = () =>
    sb
      .from("sync_comments")
      .select(columns(), { count: "exact" })
      .eq("post_id", postId)
      .order("created_at", { ascending: false })
      .order("id")
      .range(offset, offset + pageSize - 1);
  let got = await ask();
  if (got.error?.code === "42703" && photosKept) {
    photosKept = false;
    got = await ask();
  }
  if (got.error) throw new Error("Could not load the comments. Please try again.");
  const rows = got.data as unknown as Row[];
  const missing = [...new Set(rows.flatMap((r) => (r.reply_to && !rows.some((x) => x.id === r.reply_to) ? [r.reply_to] : [])))];
  const answered = missing.length ? (await sb.from("sync_comments").select(columns()).eq("post_id", postId).in("id", missing)).data : [];
  return { rows, answered: (answered ?? []) as unknown as Row[], count: got.count };
}

type Trial = { liked: boolean; replies: Reply[] };
function readTrial(key: string): Trial {
  if (previewFeedback) {
    try {
      const data = JSON.parse(sessionStorage.getItem(key) ?? "null");
      if (typeof data?.liked === "boolean" && Array.isArray(data.replies)) return data;
    } catch {
      // In-memory review still works without browser storage.
    }
  }
  return { liked: false, replies: [] };
}

/**
 * The comments as they were last fetched here, the newest first, and when
 * that was asked for. `mine` is how many of them the member wrote in the last
 * day. `whole` is false until the list itself has come: before that, these
 * are the ones that peek and one just written.
 */
type Listed = { asked: number; rows: Reply[]; count: number; more: boolean; mine: number; whole: boolean };
const now = () => performance.now();
const lastDay = (rows: Reply[], userId: string) => rows.filter((r) => r.user_id === userId && Date.now() - Date.parse(r.created_at) < 86_400_000).length;

/** The small buttons on a comment, big enough for a thumb on a touch screen. */
const small = miniBtn + " pointer-coarse:min-h-10";
/** The bars at the foot of the open comments, cut like the one that opened them. */
const footBar =
  "flex-1 min-h-11 inline-flex items-center justify-center gap-2 rounded-ctrl border text-small font-semibold cursor-pointer disabled:opacity-60 disabled:cursor-default ";

/**
 * Under a post: its reactions, its comments, and passing it on. The
 * newest two comments show by themselves (CommentPeeks.tsx), and there is
 * always a line to write one on (CommentBox.tsx). A press opens them all.
 * `alone` is a post by itself on the page: its comments are open already.
 */
export function PostFeedback({ post, userId, me = null, alone = false }: { post: Post; userId: string; me?: Me | null; alone?: boolean }) {
  const key = "cyphers.preview.feedback." + userId + "." + post.id;
  const [trial, setTrial] = useState(() => readTrial(key));
  function updateTrial(next: Trial) {
    setTrial(next);
    try {
      sessionStorage.setItem(key, JSON.stringify(next));
    } catch {
      setError("Preview storage unavailable. Refreshing will reset this post.");
    }
  }
  const admin = useIsAdmin();
  const button = useRef<HTMLButtonElement>(null);
  const words = useRef<HTMLTextAreaElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(alone);
  const [loading, setLoading] = useState(alone);
  /** What is being saved: "remove", "comment", or the id of the comment an answer is going to. */
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  /** Why a comment was not taken, and which box it is still in: "comment", or the id of the one it answers. */
  const [refused, setRefused] = useState<{ box: string; why: string } | null>(null);
  const [said, setSaid] = useState("");
  const [draft, setDraft] = useState("");
  const [listed, setListed] = useState<Listed | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [answer, setAnswer] = useState("");
  const photo = usePicture();
  const answerPhoto = usePicture();
  const [gif, setGif] = useState<Gif | null>(null);
  const [answerGif, setAnswerGif] = useState<Gif | null>(null);
  const [photos, setPhotos] = useState(photosKept && !previewFeedback);
  const [reporting, setReporting] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);

  // whichever was asked for last knows best: the page this post came with, or what was fetched here
  const since = post.asked ?? 0;
  const own = listed && listed.asked > since ? listed : null;
  const stats = previewFeedback
    ? { liked: trial.liked, likes: Number(trial.liked), comments: trial.replies.length }
    : post.feedback && { ...post.feedback, ...(own && { comments: own.count }) };
  const peeks = (previewFeedback ? trial.replies : (own?.rows ?? post.peeks ?? listed?.rows ?? [])).slice(0, PEEKS);
  const replies = previewFeedback ? trial.replies : (listed?.rows ?? []);
  // neither may have seen them all, so the higher one is nearer
  const mine = Math.max(listed?.mine ?? 0, post.lately?.filter((id) => id === userId).length ?? 0);
  // the list was left empty, and somebody has written since: that one peeks, and the list opens anew
  const emptied = !!listed?.whole && !listed.rows.length && !!stats?.comments;
  const opened = open && (loading || !emptied);
  const here = opened && (previewFeedback || (!!listed?.whole && !emptied));

  /** Counts the times they were asked for, so that a slow answer does not take the place of a later one. */
  const turn = useRef(0);
  async function load(offset = 0) {
    if (previewFeedback) return;
    const call = ++turn.current;
    const asked = now();
    const { rows, answered, count } = await commentsOf(post.id, offset);
    setPhotos(photosKept);
    const context = [...rows, ...answered];
    const [authors, details] = await Promise.all([
      namesFor([...new Set(context.map((r) => r.user_id))]),
      syncDetails(
        rows.map((r) => r.id),
        true,
      ),
    ]);
    // they were asked for again meanwhile
    if (call !== turn.current) return;
    const page = rows.map((r) => {
      const parent = context.find((x) => x.id === r.reply_to);
      return {
        parent: parent ? { name: authors.get(parent.user_id)?.name ?? "A member", body: parent.body, photo: !!parent.photo_url } : undefined,
        ...r,
        ...details.get(r.id),
        asked,
        name: authors.get(r.user_id)?.name ?? "A member",
        avatar: authors.get(r.user_id)?.avatar ?? null,
      };
    });
    setListed((had) => {
      // one whose reactions did not come this time keeps those it had
      const known = page.map((r) => {
        const was = !details.has(r.id) && had?.rows.find((p) => p.id === r.id);
        return was ? { ...r, reactions: was.reactions, edited_at: was.edited_at, asked: was.asked } : r;
      });
      const all = offset && had ? [...had.rows, ...known.filter((r) => !had.rows.some((p) => p.id === r.id))] : known;
      return { asked, rows: all, count: count ?? all.length, more: offset + rows.length < (count ?? 0), mine: lastDay(all, userId), whole: true };
    });
  }
  /** Fetches the comments, or the ones after those that are here. */
  async function look(offset = 0) {
    try {
      await load(offset);
    } catch (e) {
      setError((e as Error).message);
      if (!listed?.whole) setOpen(false);
    } finally {
      setLoading(false);
    }
  }

  // the bar that was pressed went with the peeks: the keyboard goes on in the list that took their place
  const byBar = useRef(false);
  useEffect(() => {
    if (here && byBar.current && document.activeElement === document.body) list.current?.focus({ preventScroll: true });
    byBar.current = false;
  }, [here]);
  const first = useEffectEvent(() => void look());
  useEffect(() => {
    if (!alone) return;
    const t = setTimeout(() => first());
    return () => clearTimeout(t);
  }, [alone]);

  if (!stats) return null;
  const { comments } = stats;
  const sb = supabaseBrowser();
  /** One thing at a time. Resolves to whether it worked; what went wrong is said where the press was. */
  async function run(what: string, action: () => Promise<void>, wrong: (why: string) => void = setError): Promise<boolean> {
    if (busy) return false;
    setBusy(what);
    setError("");
    setRefused(null);
    setSaid("");
    try {
      await action();
      return true;
    } catch (e) {
      wrong(e instanceof Error ? e.message : "Could not save that change. Please try again.");
      return false;
    } finally {
      setBusy(null);
    }
  }
  /** Opens them all in their place. The ones that peek stay until the list is here, so nothing goes blank. */
  function show(offset = 0) {
    setOpen(true);
    setError("");
    setLoading(!previewFeedback);
    void look(offset);
  }
  /** From the foot of a long list, back to the post it belongs to. */
  function hide() {
    setOpen(false);
    requestAnimationFrame(() => {
      button.current?.focus({ preventScroll: true });
      button.current?.scrollIntoView({ block: "nearest" });
    });
  }
  /** `taken` is the box's own part in it, as the words leave it; `to` is the comment this one answers. */
  async function send(taken: () => void, to?: Reply) {
    if (previewFeedback) {
      const reply = {
        id: crypto.randomUUID(),
        user_id: userId,
        body: withGif(draft, gif),
        created_at: new Date().toISOString(),
        name: "You",
        avatar: null,
      };
      updateTrial({ ...trial, replies: [reply, ...trial.replies] });
      setDraft("");
      setGif(null);
      return taken();
    }
    const body = to ? withGif(answer, answerGif) : withGif(draft, gif);
    const picture = to ? answerPhoto : photo;
    // checked, cleaned and moderated on the server before it is stored, as a post's is
    const stored = picture.file && (await uploadPicture("comment", (await shrinkImage(picture.file, 1600)).blob));
    const { data, error } = await sb
      .from("sync_comments")
      .insert({ post_id: post.id, body, reply_to: to?.id ?? null, ...(stored && { photo_url: stored.url }) })
      .select("id,created_at")
      .single();
    // a photo nothing uses, here or on a comment that is removed, goes in the nightly clean-up (api/cron/pictures)
    if (error) throw new Error(error.code === "P0001" || /jwt|permission denied|fetch|load failed|network/i.test(error.message) ? whyRefused(error, { press: "Send" }) : "Could not post your comment. Please try again.");
    sayEarned(data.created_at);
    const written: Reply = {
      ...(data as { id: string; created_at: string }),
      user_id: userId,
      body,
      photo_url: stored ? stored.url : null,
      reply_to: to?.id ?? null,
      parent: to && { name: to.name, body: to.body, photo: !!to.photo_url },
      name: me?.name ?? "You",
      avatar: me?.avatar ?? null,
    };
    const asked = now();
    const put = () => {
      setListed((had) => ({ asked, rows: [written, ...(had?.whole ? had.rows : peeks)], count: comments + 1, more: !!had?.more, mine: mine + 1, whole: !!had?.whole }));
      setSaid("Your comment is up.");
      taken();
      if (to) return stopAnswering();
      setDraft("");
      setGif(null);
      photo.drop();
    };
    // seen at once, an answer as well: on top of what is here already, right under the line to write on
    const line = () => document.getElementById("comments-" + post.id);
    bringIn(to ? document.getElementById("answer-" + to.id) : line(), put, line);
    // an answer's own box is gone: the keyboard goes on at the top of the list, where the answer now is
    if (to && document.activeElement === document.body) list.current?.focus({ preventScroll: true });
    // then the list as the database has it. It is up whether or not that can be fetched just now
    void load().catch(() => undefined);
  }
  const sending = (taken: () => void, to?: Reply) => run(to?.id ?? "comment", () => send(taken, to), (why) => setRefused({ box: to?.id ?? "comment", why }));
  function stopAnswering() {
    setTarget(null);
    setAnswer("");
    setAnswerGif(null);
    answerPhoto.drop();
  }
  async function remove(id: string) {
    if (previewFeedback) return updateTrial({ ...trial, replies: trial.replies.filter((r) => r.id !== id) });
    const { error } = await sb.from("sync_comments").delete().eq("id", id);
    if (error) throw new Error("Could not remove this comment.");
    if (target === id) stopAnswering();
    await load();
  }
  const find = post.extra?.kind === "find" ? post.extra.card : null;
  const answering = !!answer || !!answerPhoto.file || !!answerGif;
  /** Under one's own post only an answer to somebody else earns, and three in a day are paid for under any. */
  const earns = (to?: Reply) => !previewFeedback && (post.user_id !== userId || (!!to && to.user_id !== userId)) && mine < EARN_TIMES;
  return (
    <div className="flex flex-col gap-3 border-t border-line-soft pt-3">
      <div className={s.bar}>
        {previewFeedback ? (
          <ReactionBoxes post list={trial.liked ? [{ key: "heart", count: 1, mine: true }] : []} onReact={async (_, liked) => updateTrial({ ...trial, liked })} />
        ) : (
          <SyncReactions id={post.id} userId={userId} counts={post.reactions} like={stats} since={since} />
        )}
        <button
          ref={button}
          type="button"
          // with nothing to open yet, it is the place to write the first one
          aria-expanded={comments ? opened : undefined}
          aria-label={comments ? `Comments ${comments}` : "Comment"}
          title={!comments ? "Write a comment" : opened ? "Hide the comments" : "Show the comments"}
          className={s.quiet + " scroll-mt-4"}
          onClick={() => (!comments ? words.current?.focus() : opened ? setOpen(false) : show())}
        >
          <Icon name="bubble" fill={opened && !!comments} />
          {comments > 0 && <span className={s.count}>{comments}</span>}
        </button>
        {!previewFeedback && <Repost post={post} userId={userId} />}

        {previewFeedback && (
          <span className="text-tiny text-ink-3">
            Preview · Only you can see these reactions and comments
          </span>
        )}
      </div>
      {/* said where it is news: not to the finder, and not on a find its own finder shared */}
      {find && find.user_id !== userId && find.user_id !== post.user_id && (
        <p className="m-0 text-tiny text-ink-3">A like also puts a ❤️ on the find for {find.name ?? "its finder"}.</p>
      )}
      {error && (
        <p role="alert" className="m-0 text-small text-danger-text">
          {error}
        </p>
      )}
      <CommentBox
        id={"comments-" + post.id}
        field={words}
        label="Write a comment"
        // without a picture beside it, on somebody's own page, the line is a phone's narrowest
        placeholder={me ? "Write a comment" : "Comment…"}
        words={draft}
        setWords={setDraft}
        picture={photo}
        photos={photos}
        gif={gif}
        setGif={setGif}
        me={me}
        earns={earns() ? "comment" : null}
        sendLabel={previewFeedback ? "Add locally" : "Send"}
        busy={!!busy}
        sending={busy === "comment"}
        refused={refused?.box === "comment" ? refused.why : null}
        onSend={(taken) => sending(taken)}
      />
      <p role="status" className="sr-only">
        {said}
      </p>
      {!here && comments > 0 && (alone && loading ? <Skeleton rows={Math.min(comments, 3)} /> : (
        <CommentPeeks
          rows={peeks}
          total={comments}
          opening={opened}
          onOpen={() => {
            byBar.current = true;
            show();
          }}
        />
      ))}
      {here && (
        <div ref={list} tabIndex={-1} role="region" aria-label="Comments" className="flex flex-col gap-3 outline-none empty:hidden">
          {replies.map((r) => (
            <div key={r.id} className="rounded-ctrl bg-well p-3">
              <div className="flex flex-wrap items-center gap-2 text-small">
                <MemberLink id={r.user_id} name={r.name} avatar={r.avatar} size={28} />
                <When iso={r.created_at} className="text-tiny text-ink-4" />
                {r.edited_at && <span className="text-tiny text-ink-3">Edited</span>}
                {editing !== r.id && (
                  <span className="ml-auto flex gap-2">
                    {r.user_id === userId && !previewFeedback && (
                      <button type="button" className={small} onClick={() => setEditing(r.id)}>
                        Edit
                      </button>
                    )}
                    {(r.user_id === userId || post.user_id === userId || admin) && (
                      <Confirm
                        label="Remove"
                        confirm="Remove comment?"
                        className={small + " text-danger-text hover:text-danger-text"}
                        onConfirm={() => run("remove", () => remove(r.id)).then(() => undefined)}
                      />
                    )}
                  </span>
                )}
              </div>
              {r.reply_to && (
                <blockquote className="mx-0 my-2 border-l-2 border-primary pl-3 text-small text-ink-2">
                  {r.parent ? (
                    <>
                      <strong className="text-primary">Replying to {r.parent.name}</strong>
                      <span className="block line-clamp-2 break-words">
                        {r.parent.photo && "📷 "}
                        {gifInLine(r.parent.body) || (r.parent.photo && "Photo")}
                      </span>
                    </>
                  ) : (
                    "Original comment unavailable"
                  )}
                </blockquote>
              )}
              {editing === r.id ? (
                <EditText
                  comment
                  id={r.id}
                  body={r.body}
                  photo={!!r.photo_url}
                  onCancel={() => setEditing(null)}
                  onSaved={(body, edited_at) => {
                    const asked = now();
                    setListed((had) => had && { ...had, asked, rows: had.rows.map((x) => (x.id === r.id ? { ...x, body, edited_at } : x)) });
                    setEditing(null);
                  }}
                />
              ) : (
                <WordsAndGif body={r.body} className="mt-2 break-words whitespace-pre-wrap leading-relaxed" />
              )}
              {r.photo_url && <PhotoPress src={r.photo_url} by={r.name} />}
              {!previewFeedback && (
                <div className={s.bar + " mt-2"}>
                  <SyncReactions
                    id={r.id}
                    userId={userId}
                    counts={r.reactions}
                    since={r.asked}
                    lead={
                      <button
                        id={"reply-" + r.id}
                        type="button"
                        className={s.box}
                        disabled={!!busy || (answering && target !== r.id)}
                        aria-expanded={target === r.id}
                        onClick={() => setTarget(r.id)}
                      >
                        Reply
                      </button>
                    }
                  />
                  {r.user_id !== userId && (
                    <button
                      type="button"
                      aria-label={`Report the comment by ${r.name}`}
                      aria-expanded={reporting === r.id}
                      className={`${s.act} ${s.corner} h-7 bg-transparent border-0 px-2 text-tiny text-ink-4 hover:text-danger-text focus-visible:text-danger-text cursor-pointer`}
                      onClick={() => setReporting(reporting === r.id ? null : r.id)}
                    >
                      Report
                    </button>
                  )}
                </div>
              )}
              {reporting === r.id && (
                <div className="mt-2">
                  <ReportContent kind="comment" target={r.id} onDone={() => setReporting(null)} />
                </div>
              )}
              {target === r.id && (
                <div className="mt-3">
                  <CommentBox
                    id={"answer-" + r.id}
                    label={"Reply to " + r.name}
                    placeholder={"Reply to " + r.name + "…"}
                    words={answer}
                    setWords={setAnswer}
                    picture={answerPhoto}
                    photos={photos}
                    gif={answerGif}
                    setGif={setAnswerGif}
                    earns={earns(r) ? "reply" : null}
                    sendLabel="Send reply"
                    busy={!!busy}
                    sending={busy === r.id}
                    refused={refused?.box === r.id ? refused.why : null}
                    onSend={(taken) => sending(taken, r)}
                    onCancel={() => {
                      stopAnswering();
                      document.getElementById("reply-" + r.id)?.focus({ preventScroll: true });
                    }}
                  />
                </div>
              )}
            </div>
          ))}
          {(listed?.more || replies.length > PEEKS + 1) && (
            <div className="flex flex-wrap gap-2">
              {listed?.more && (
                <button type="button" className={footBar + "border-line-lime bg-lime-soft text-primary hover:border-line-lime-strong"} disabled={loading} onClick={() => show(replies.length)}>
                  {loading ? "Loading…" : "Older comments"}
                </button>
              )}
              {replies.length > PEEKS + 1 && (
                <button type="button" className={footBar + "border-line-ctrl bg-raised text-ink-2 hover:border-line-ctrl-strong hover:text-ink-1"} onClick={hide}>
                  Hide comments
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
