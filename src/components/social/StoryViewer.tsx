"use client";
import { previewFeedback } from "@/lib/community/posts";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { inputClass, miniBtn } from "@/components/form-styles";
import { Avatar } from "@/components/ui";
import { PICTURE_REASONS } from "@/lib/community/picture-report";
import { timeAgo } from "@/lib/community/time";
import { STORY_SECONDS, markSeen, seenIds, stories, type StoryGroup, type Viewer } from "@/lib/social/stories";
import { StoryComments } from "./StoryComments";
import st from "./stories.module.css";

/** Small line icons for the viewer's buttons. */
function Glyph({ name }: { name: "play" | "pause" | "trash" | "flag" | "close" }) {
  const d = {
    play: "M8 5.5v13l10-6.5z",
    pause: "M8 5h3v14H8zM13 5h3v14h-3z",
    trash: "M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10.5 10.5v5M13.5 10.5v5",
    flag: "M6 21V4M6 4h10l-2 4 2 4H6",
    close: "M6 6l12 12M18 6L6 18",
  }[name];
  const filled = name === "play" || name === "pause";
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill={filled ? "currentColor" : "none"}
      stroke={filled ? "none" : "currentColor"}
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={d} />
    </svg>
  );
}

/** Where a member's stories start playing: the first one you haven't seen, else the first. */
function firstUnseen(g: StoryGroup): number {
  const seen = seenIds();
  const i = g.stories.findIndex((x) => !seen.has(x.id));
  return i < 0 ? 0 : i;
}

/**
 * A phone's keyboard covers the foot of the page without telling the layout,
 * and that is where the box for a comment is. While it is up the viewer
 * takes the part that can still be seen (stories.module.css, data-keyboard).
 */
function useRoomForKeyboard(ref: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const seen = window.visualViewport;
    const el = ref.current;
    if (!seen || !el) return;
    const fit = () => {
      el.toggleAttribute("data-keyboard", seen.scale === 1 && window.innerHeight - seen.height > 100);
      el.style.setProperty("--seen", `${seen.height}px`);
      el.style.setProperty("--from", `${seen.offsetTop}px`);
    };
    fit();
    seen.addEventListener("resize", fit);
    seen.addEventListener("scroll", fit);
    return () => {
      seen.removeEventListener("resize", fit);
      seen.removeEventListener("scroll", fit);
    };
  }, [ref]);
}

/**
 * The stories of one member after another, full screen. Each plays for a
 * few seconds (its bar along the top is the clock), then the next; after
 * the last of a member comes the next member, and after the last member the
 * viewer closes. Tap the left third to go back, the rest to go on; hold to
 * pause; arrow keys and Escape work too. Your own stories can be deleted
 * here, anyone else's reported. What members say under a story floats over
 * the picture (StoryComments).
 */
export function StoryViewer({
  groups,
  start,
  story: first,
  onClose,
  onChanged,
}: {
  groups: StoryGroup[];
  start: number;
  /** The story to open with (a link from the bell); without it, the first you haven't seen. */
  story?: string;
  onClose: () => void;
  /** Something changed in the database (a story deleted): load the rail again. */
  onChanged: () => void;
}) {
  const [gi, setGi] = useState(start);
  const [si, setSi] = useState(() => {
    const at = first ? groups[start].stories.findIndex((x) => x.id === first) : -1;
    return at < 0 ? firstUnseen(groups[start]) : at;
  });
  const [round, setRound] = useState(0); // bumps to replay the same story from its start
  const [holding, setHolding] = useState(false);
  const [paused, setPaused] = useState(false);
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [panel, setPanel] = useState<null | "report" | "delete" | "views">(null);
  const [reason, setReason] = useState(PICTURE_REASONS[0][0]);
  const [detail, setDetail] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [talking, setTalking] = useState(false); // somebody types a comment or reads the list
  const overlay = useRef<HTMLDivElement>(null);
  useRoomForKeyboard(overlay);

  const group = groups[gi];
  const story = group.stories[si];
  const waiting = Boolean(story.photo_url) && loadedId !== story.id;
  const stopped = holding || paused || panel !== null || waiting || talking;

  const [failedPhoto, setFailedPhoto] = useState("");
  // Wait for a real frame in a visible tab. Preloads, skips and broken images do not count.
  useEffect(() => {
    if (waiting || failedPhoto === story.id || story.held || story.id.startsWith("sample-")) return;
    let timer: ReturnType<typeof setTimeout>;
    function visible() {
      clearTimeout(timer);
      if (document.hidden) return;
      timer = setTimeout(() => {
        if (document.hidden) return;
        markSeen(story);
        if (!story.mine && !previewFeedback) void stories.opened(story.id).catch(() => undefined);
      }, 350);
    }
    visible();
    document.addEventListener("visibilitychange", visible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [story, waiting, failedPhoto]);

  // the page behind doesn't scroll while a story is up, and focus starts on Close
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = before;
    };
  }, []);

  const reset = useCallback(() => {
    setPanel(null);
    setNote(null);
    setDetail("");
    setPaused(false);
  }, []);

  const next = useCallback(() => {
    reset();
    if (si + 1 < group.stories.length) setSi(si + 1);
    else if (gi + 1 < groups.length) {
      setGi(gi + 1);
      setSi(firstUnseen(groups[gi + 1]));
    } else onClose();
  }, [si, gi, group, groups, onClose, reset]);

  const back = useCallback(() => {
    reset();
    if (si > 0) setSi(si - 1);
    else if (gi > 0) {
      setGi(gi - 1);
      setSi(groups[gi - 1].stories.length - 1);
    } else setRound((r) => r + 1);
  }, [si, gi, groups, reset]);

  const jump = (to: number) => {
    reset();
    setGi(to);
    setSi(firstUnseen(groups[to]));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (panel) setPanel(null);
        else onClose();
      } else if (panel) return;
      else if (e.key === "ArrowRight") next();
      else if (e.key === "ArrowLeft") back();
      else if (e.key === " ") {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, back, onClose, panel]);

  async function sendReport() {
    if (previewFeedback) {
      setNote("Local test complete. No report was sent.");
      setPanel(null);
      return;
    }
    setBusy(true);
    try {
      setNote(await stories.report(story.id, reason, detail.trim() || null));
      setPanel(null);
    } catch (e) {
      setNote((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await stories.remove(story.id);
      onChanged();
      onClose();
    } catch (e) {
      setNote((e as Error).message);
      setPanel(null);
    } finally {
      setBusy(false);
    }
  }

  const hold = {
    onPointerDown: () => setHolding(true),
    onPointerUp: () => setHolding(false),
    onPointerLeave: () => setHolding(false),
    onPointerCancel: () => setHolding(false),
  };

  return (
    <div ref={overlay} className={`${st.wrap} ${st.overlay}`} role="dialog" aria-modal="true" aria-label={`${group.name}'s story`}>
      <div className={st.stage}>
        <button
          type="button"
          className={st.side}
          onClick={() => jump(gi - 1)}
          disabled={gi === 0}
          aria-label="Previous member's stories"
        >
          ‹
        </button>

        <div data-owner={story.mine} className={`${st.frame} ${story.photo_url ? "" : st.ground}`} data-bg={story.photo_url ? undefined : story.bg}>
          {story.photo_url ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={story.photo_url} alt="" aria-hidden="true" className={st.photoBack} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                key={story.id}
                src={story.photo_url}
                alt={story.body ? `Photo: ${story.body}` : `A photo from ${group.name}`}
                className={st.photo}
                onLoad={() => { setFailedPhoto(""); setLoadedId(story.id); }}
                onError={() => { setFailedPhoto(story.id); setLoadedId(story.id); }}
                draggable={false}
              />
            </>
          ) : (
            <p className={`${st.words} m-0`} data-long={(story.body ?? "").length > 70 || undefined}>{story.body}</p>
          )}

          <div className={st.bars} aria-hidden="true">
            {group.stories.map((x, i) => (
              <span key={x.id} className={st.bar}>
                {i < si && <span className={`${st.fill} ${st.full}`} />}
                {i === si && (
                  <span
                    key={`${x.id}-${round}`}
                    className={`${st.fill} ${st.run} ${stopped ? st.paused : ""}`}
                    style={{ "--dur": `${STORY_SECONDS}s` } as CSSProperties}
                    onAnimationEnd={next}
                  />
                )}
              </span>
            ))}
          </div>

          <div className={st.top}>
            {(() => {
              const who = (
                <>
                  <Avatar src={group.avatar} name={group.name} size={34} />
                  <span className={st.who}>
                    <span className={st.whoName}>{group.mine ? "Your story" : group.name}</span>
                    <span className={st.meta}>
                      <time dateTime={story.created_at}>{timeAgo(story.created_at)}</time>
                      {story.audience === "friends" && <span className={st.pill}>Friends</span>}
                    </span>
                  </span>
                </>
              );
              return group.mine ? (
                <span className={st.author}>{who}</span>
              ) : (
                <Link href={`/members/${group.userId}` as never} className={st.author}>
                  {who}
                </Link>
              );
            })()}
            <button
              type="button"
              className={st.icon}
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? "Play" : "Pause"}
            >
              <Glyph name={paused ? "play" : "pause"} />
            </button>
            {group.mine ? (
              <button
                type="button"
                className={st.icon}
                onClick={() => setPanel(panel === "delete" ? null : "delete")}
                aria-label="Delete this story"
              >
                <Glyph name="trash" />
              </button>
            ) : (
              <button
                type="button"
                className={st.icon}
                onClick={() => setPanel(panel === "report" ? null : "report")}
                aria-label="Report this story"
              >
                <Glyph name="flag" />
              </button>
            )}
            <button ref={closeRef} type="button" className={st.icon} onClick={onClose} aria-label="Close">
              <Glyph name="close" />
            </button>
          </div>

          {story.held && group.mine && (
            <p className={`${st.note} m-0`}>Hidden from everyone else while a moderator checks it.</p>
          )}
          {note && !(story.held && group.mine) && (
            <p className={`${st.note} m-0`} role="status">
              {note}
            </p>
          )}

          <button type="button" className={st.tapBack} onClick={back} aria-label="Previous story" {...hold} />
          <button type="button" className={st.tapOn} onClick={next} aria-label="Next story" {...hold} />

          <StoryComments
            key={`comments-${story.id}`}
            story={story}
            ready={!waiting}
            away={panel !== null}
            onHold={setTalking}
            onLeave={onClose}
            caption={story.photo_url && story.body ? <p className={`${st.caption} m-0`} data-long={story.body.length > 120 || story.body.split("\n").length > 4 || undefined}>{story.body}</p> : null}
            heart={!story.mine && !story.held && !waiting && failedPhoto !== story.id && !panel && <StoryHeart key={story.id} id={story.id} />}
            views={
              story.mine && !story.held && !panel && (
                <button type="button" className={st.viewButton} onClick={() => setPanel("views")}>
                  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7" fill="none">
                    <path d="M2 12Q12 -3 22 12Q12 27 2 12Z" /><circle cx="12" cy="12" r="3" />
                  </svg>
                  Seen by
                </button>
              )
            }
          />
          {panel === "views" && story.mine && <Viewers key={story.id} id={story.id} expires={story.expires_at} close={() => setPanel(null)} />}
          {panel === "delete" && (
            <div className={st.panel}>
              <p className="m-0">Delete this story? It comes down for everyone straight away.</p>
              <div className="flex gap-2">
                <button type="button" className={miniBtn} onClick={() => void remove()} disabled={busy}>
                  {busy ? "Deleting…" : "Delete"}
                </button>
                <button type="button" className={miniBtn} onClick={() => setPanel(null)}>
                  Keep it
                </button>
              </div>
            </div>
          )}
          {panel === "report" && (
            <div className={st.panel}>
              <p className="microcap m-0">Report story</p>
              <label className="flex flex-col gap-1">
                <span className="text-tiny text-ink-3">Why</span>
                <select value={reason} onChange={(e) => setReason(e.target.value)} className={inputClass}>
                  {PICTURE_REASONS.map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-tiny text-ink-3">Anything else (optional)</span>
                <textarea
                  value={detail}
                  onChange={(e) => setDetail(e.target.value)}
                  rows={2}
                  maxLength={500}
                  className={`${inputClass} resize-y`}
                />
              </label>
              <div className="flex gap-2">
                <button type="button" className={miniBtn} onClick={() => void sendReport()} disabled={busy}>
                  {busy ? "Sending…" : previewFeedback ? "Test report locally" : "Send report"}
                </button>
                <button type="button" className={miniBtn} onClick={() => setPanel(null)}>
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          className={st.side}
          onClick={() => jump(gi + 1)}
          disabled={gi + 1 >= groups.length}
          aria-label="Next member's stories"
        >
          ›
        </button>
      </div>
    </div>
  );
}

function HeartIcon({ filled = true }: { filled?: boolean }) {
  return (
    <svg aria-hidden="true" width="1em" height="1em" viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      <path d="M12 21 3.6 12.7C-1.9 6.9 6.2-.9 12 5.5 17.8-.9 25.9 6.9 20.4 12.7Z" />
    </svg>
  );
}

function StoryHeart({ id }: { id: string }) {
  const local = previewFeedback || id.startsWith("sample-");
  const [liked, setLiked] = useState<boolean | null>(local ? false : null);
  const [busy, setBusy] = useState(!local);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (local) return;
    let active = true;
    stories.heart(id, null).then(value => {
      if (active) setLiked(value);
    }).catch(() => {
      if (active) setFailed(true);
    }).finally(() => {
      if (active) setBusy(false);
    });
    return () => { active = false; };
  }, [id, local, attempt]);

  async function toggle() {
    if (busy) return;
    setFailed(false);
    if (local) return setLiked(!liked);
    setBusy(true);
    if (liked === null) return retry(n => n + 1);
    try {
      setLiked(await stories.heart(id, !liked));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  if (liked === null && !busy && !failed) return null;
  const label = failed ? "Retry" : liked ? "Unlike story" : "Like story";
  return (
    <button type="button" className={st.viewButton + " " + st.heartButton}
      aria-label={label} aria-pressed={liked ?? false} aria-busy={busy}
      title={label + " · Only the author sees your heart"} disabled={busy}
      onKeyDown={event => { if (event.key === " ") event.stopPropagation(); }}
      onClick={toggle}>
      {failed && <span role="status">Retry</span>}
      <HeartIcon filled={!!liked} />
    </button>
  );
}

function Viewers({ id, expires, close }: { id: string; expires: string; close: () => void }) {
  const [rows, setRows] = useState<Viewer[] | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    const result = id.startsWith("sample-") ? Promise.resolve([]) : stories.viewers(id);
    result.then((v) => { if (active) setRows(v); }).catch(() => { if (active) setError(true); });
    const timer = setTimeout(() => { active = false; setRows([]); }, Math.max(0, Date.parse(expires) - Date.now()));
    return () => { active = false; clearTimeout(timer); };
  }, [id, attempt, expires]);
  const hearts = rows?.filter(v => v.heart).length ?? 0;
  return (
    <section className={st.panel} aria-label="Story viewers">
      <div className="flex items-center justify-between">
        <b>Seen by {rows && rows.length}{hearts > 0 && <span className="text-pink-300"> · {hearts} {hearts === 1 ? "heart" : "hearts"}</span>}</b>
        <button type="button" className={miniBtn} onClick={close}>Done</button>
      </div>
      {error ? <button className={miniBtn} onClick={() => { setError(false); setAttempt(a => a + 1); }}>Couldn’t load viewers. Retry</button>
        : !rows ? <span role="status">Loading viewers…</span>
        : !rows.length ? <span>No views recorded yet.</span>
        : <div className="max-h-[42dvh] overflow-y-auto overscroll-contain">
          {rows.map(v => <Link key={v.id} href={`/members/${v.id}` as never} className="flex items-center gap-3 py-2 text-ink-1">
            <Avatar src={v.avatar} name={v.name || "Member"} size={34} />
            <span className="truncate">{v.name || "Member"}</span>
            {v.heart && <span role="img" aria-label="Liked your story" className="text-pink-300"><HeartIcon /></span>}
          </Link>)}
        </div>}
    </section>
  );
}
