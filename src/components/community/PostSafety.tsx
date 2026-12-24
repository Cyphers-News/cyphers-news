"use client";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useSession } from "../session-store";
import type { Post } from "@/lib/community/posts";
import { ReportContent } from "./ReportContent";
import { isClip } from "./PostExtra";
import { ReportPicture } from "./ReportPicture";
import s from "./post-safety.module.css";

const hidden = new Set<string>();
const eventName = "cyphers:photo-visibility";
function subscribe(fn: () => void) {
  window.addEventListener(eventName, fn);
  return () => window.removeEventListener(eventName, fn);
}
function isHidden(key: string) {
  try {
    return hidden.has(key) || sessionStorage.getItem(key) === "1";
  } catch {
    return hidden.has(key);
  }
}
function change(key: string, hide: boolean) {
  if (hide) hidden.add(key);
  else hidden.delete(key);
  try {
    if (hide) sessionStorage.setItem(key, "1");
    else sessionStorage.removeItem(key);
  } catch {}
  window.dispatchEvent(new Event(eventName));
}

function photoKey(userId: string, post: Post) {
  return "cyphers.hide-photo." + userId + "." + post.id;
}

export function usePostReport(post: Post, quoted = false) {
  const { userId, status } = useSession();
  const [panel, setPanel] = useState<"menu" | "post" | "photo" | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (panel !== "menu") return;
    function outside(e: Event) {
      if (!root.current?.contains(e.target as Node)) setPanel(null);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setPanel(null);
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [panel]);
  if (status === "loading" || !userId || userId === post.user_id) {
    return { flag: null, reportForm: null };
  }
  const key = photoKey(userId, post);
  // a video is reported with its post, which names it for the moderators; its photo_url is only its still
  const film = isClip(post);
  const what = film ? "video" : "picture";
  const label = quoted ? `Quoted ${what} options` : post.photo_url ? `Post and ${what} options` : "Report post";
  function close() {
    setPanel(null);
    trigger.current?.focus();
  }
  return {
    flag: (
      <div className={s.anchor} ref={root}>
        <button
          type="button"
          ref={trigger}
          className={s.flag}
          aria-label={label}
          title={label}
          aria-expanded={panel !== null}
          onClick={() => setPanel(panel ? null : post.photo_url ? "menu" : "post")}
        >
          <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 21V4c5-4 9 4 15 0v10c-6 4-10-4-15 0" />
          </svg>
        </button>
        {panel === "menu" && (
          <div className={s.dropdown}>
            {!quoted && <button type="button" onClick={() => setPanel("post")}>Report post</button>}
            {(quoted || !film) && <button type="button" onClick={() => {
              change(key, true);
              setPanel(film ? "post" : "photo");
            }}>Report {what}</button>}
            <button type="button" onClick={() => {
              change(key, !isHidden(key));
              close();
            }}>{isHidden(key) ? "Show" : "Hide"} {what}</button>
          </div>
        )}
      </div>
    ),
    reportForm: panel === "post" ? (
      <ReportContent kind="post" target={post.id} onDone={close} />
    ) : panel === "photo" && post.photo_url ? (
      <ReportPicture
        target={post.user_id}
        pictures={[{ kind: "post", url: post.photo_url, label: "Post photo", post: post.id }]}
        onDone={close}
      />
    ) : null,
  };
}

type PhotoProps = { post: Post; children: ReactNode };

export function QuotedPhoto({ post, children }: PhotoProps) {
  const { flag, reportForm } = usePostReport(post, true);
  return (
    <div className={s.quoted}>
      {flag}
      {reportForm}
      <PostSafety post={post}>{children}</PostSafety>
    </div>
  );
}

export function PostSafety({ post, children }: PhotoProps) {
  if (!post.photo_url) return null;
  return <PhotoSafety post={post}>{children}</PhotoSafety>;
}

function PhotoSafety({ post, children }: PhotoProps) {
  const { userId, status } = useSession();
  const key = photoKey(userId ?? "", post);
  const hide = useSyncExternalStore(
    subscribe,
    () => isHidden(key),
    () => true,
  );
  if (status === "loading") return null;
  if (!userId || userId === post.user_id || !hide) return children;
  return <button type="button" className={s.show} onClick={() => change(key, false)}>Show {isClip(post) ? "video" : "picture"}</button>;
}
