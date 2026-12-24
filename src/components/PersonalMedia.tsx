"use client";
import { StoryRing } from "./social/StoryRing";
import { usePathname } from "next/navigation";
import { framePhoto } from "@/lib/uploads/frame-photo";
import { checkPhoto } from "@/lib/uploads/photo-header";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSession } from "./session-store";
import { Avatar } from "./ui";
import { miniBtn } from "./form-styles";

type Kind = "wallpaper" | "video";
function media(key: string, change?: Blob | null) {
  return new Promise<Blob | null>((resolve, reject) => {
    const open = indexedDB.open("cyphers-personal-media", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("files");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction("files", change === undefined ? "readonly" : "readwrite");
      const store = tx.objectStore("files");
      const op = change === undefined ? store.get(key) : change === null ? store.delete(key) : store.put(change, key);
      tx.oncomplete = () => {
        db.close();
        resolve(change === undefined ? (op.result ?? null) : change);
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}

function useFile(key: string | null) {
  const [file, setFile] = useState<{ key: string; url: string; clip: boolean } | null>(null);
  useEffect(() => {
    if (!key) return;
    let active = true,
      url = "",
      version = 0;
    const read = () => {
      const current = ++version;
      media(key)
        .then((blob) => {
          if (!active || current !== version) return;
          if (url) URL.revokeObjectURL(url);
          url = blob ? URL.createObjectURL(blob) : "";
          setFile({ key, url, clip: !!blob?.type.startsWith("video/") });
        })
        .catch(() => {});
    };
    read();
    window.addEventListener(key, read);
    return () => {
      active = false;
      window.removeEventListener(key, read);
      if (url) URL.revokeObjectURL(url);
    };
  }, [key]);
  return file?.key === key ? file : null;
}
export function PersonalBackground({ children }: { children: ReactNode }) {
  const { userId } = useSession();
  useEffect(() => {
    const host = window as Window & { cyphersFrameAvatar?: (file: File) => Promise<File | null> };
    host.cyphersFrameAvatar = (file) => framePhoto(file, "avatar");
    return () => {
      delete host.cyphersFrameAvatar;
    };
  }, []);
  const path = usePathname();
  const file = useFile(userId ? "wallpaper:" + userId : null);
  useEffect(() => {
    const root = document.documentElement;
    if (!file?.url) return;
    const { url, clip } = file;
    root.setAttribute("data-wallpaper", "");
    const stop = clip ? mountLoop(url) : null;
    if (!clip) root.style.setProperty("--personal-wallpaper", 'url("' + url + '")');
    return () => {
      stop?.();
      root.removeAttribute("data-wallpaper");
      root.style.removeProperty("--personal-wallpaper");
    };
  }, [file, path]);
  return children;
}

function mountLoop(url: string) {
  const video = document.createElement("video");
  video.className = "personalLoop";
  video.setAttribute("aria-hidden", "true");
  video.loop = video.muted = video.playsInline = video.disablePictureInPicture = true;
  video.preload = "metadata";
  video.src = url;
  (document.querySelector(".site") ?? document.body).append(video);
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const bar = document.querySelector("#siteTopBar");
  const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
  let stopped = false;
  const update = () => {
    if (stopped || document.hidden || motion.matches || saveData || bar?.hasAttribute("data-page")) {
      video.pause();
    } else {
      void video.play().catch(() => {});
    }
  };
  const observer = new MutationObserver(update);
  if (bar) observer.observe(bar, { attributes: true, attributeFilter: ["data-page"] });
  motion.addEventListener("change", update);
  document.addEventListener("visibilitychange", update);
  update();
  let last = video.getVideoPlaybackQuality?.();
  const timer = window.setInterval(() => {
    if (!last || video.paused) return;
    const next = video.getVideoPlaybackQuality();
    const frames = next.totalVideoFrames - last.totalVideoFrames;
    if (frames >= 20 && next.droppedVideoFrames - last.droppedVideoFrames > frames * 0.1) {
      stopped = true;
      video.pause();
      clearInterval(timer);
    }
    last = next;
  }, 3000);
  return () => {
    clearInterval(timer);
    observer.disconnect();
    document.removeEventListener("visibilitychange", update);
    motion.removeEventListener("change", update);
    video.pause();
    video.removeAttribute("src");
    video.load();
    video.remove();
  };
}

async function prepare(file: File, kind: Kind) {
  if (file.size > 12 * 1024 * 1024) throw Error("Choose a file under 12 MB.");
  if (kind === "video" || file.type.startsWith("video/")) {
    if (kind === "wallpaper" && file.size > 8 * 1024 * 1024) throw Error("Choose a clip up to 8 MB.");
    if (!/^video\/(mp4|webm)$/.test(file.type)) throw Error("Choose an MP4 or WebM clip.");
    const v = document.createElement("video");
    const url = URL.createObjectURL(file);
    try {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(Error("This clip took too long to load.")), 15000);
        v.muted = true;
        v.playsInline = true;
        v.preload = "metadata";
        v.onloadedmetadata = () => {
          if (kind === "wallpaper" && (Math.max(v.videoWidth, v.videoHeight) > 1280 || Math.min(v.videoWidth, v.videoHeight) > 720)) {
            clearTimeout(timer);
            reject(Error("Choose a 720p or smaller clip."));
            return;
          }
          v.preload = "auto";
        };
        v.onloadeddata = () => {
          clearTimeout(timer);
          resolve();
        };
        v.onerror = () => {
          clearTimeout(timer);
          reject(Error("Your browser can’t play this clip."));
        };
        v.src = url;
      });
      if (!v.videoWidth || !Number.isFinite(v.duration) || v.duration <= 0 || v.duration > 10)
        throw Error("Choose a video up to 10 seconds long.");
      return file;
    } finally {
      v.removeAttribute("src");
      v.load();
      URL.revokeObjectURL(url);
    }
  }
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw Error("Choose a JPG, PNG or WebP photo.");
  await checkPhoto(file, false);
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 2560 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject()), "image/jpeg", 0.91));
}

export function MediaPicker({ kind }: { kind: Kind }) {
  const { userId } = useSession();
  const key = userId ? kind + ":" + userId : null;
  const activeFile = useFile(key);
  const active = activeFile?.url;
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(file: File | null) {
    if (!key) return;
    setBusy(true);
    setError("");
    try {
      if (file && kind === "wallpaper" && !file.type.startsWith("video/")) {
        file = await framePhoto(file, "wallpaper");
        if (!file) return;
      }
      await media(key, file ? await prepare(file, kind) : null);
      window.dispatchEvent(new Event(key));
      if (window.parent !== window) {
        try {
          window.parent.dispatchEvent(new Event(key));
        } catch {
          /* Cross-origin embed */
        }
      }
    } catch (e) {
      setError(
        e instanceof Error && e.name === "Error" ? e.message : "Couldn’t save this file. Try a smaller one or check browser storage.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (!key) return null;
  if (kind === "wallpaper")
    return (
      <div className="wallPicker">
        <div className="flex flex-wrap items-center gap-3">
          <h3 className="m-0 display text-[2rem] text-ink-1">Site background</h3>
          {active && <span className="text-small text-primary">{activeFile?.clip ? "Video" : "Photo"} active</span>}
          {active && (
            <button type="button" className={miniBtn + " ml-auto"} disabled={busy} onClick={() => void save(null)}>
              Remove background
            </button>
          )}
        </div>
        <div className="wallActions">
          {(["photo", "video"] as const).map((mode) => (
            <label key={mode}>
              <input
                className="sr-only"
                type="file"
                disabled={busy}
                aria-label={mode === "photo" ? "Choose photo" : "Choose looping video"}
                accept={mode === "photo" ? "image/jpeg,image/png,image/webp" : "video/mp4,video/webm"}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void save(f);
                }}
              />
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" width="26" height="26">
                <rect x="2" y="3" width="20" height="18" rx="4" />
                {mode === "photo" ? (
                  <>
                    <circle cx="8" cy="9" r="2" />
                    <path d="m3 18 5-5 3 3 5-6 6 7" />
                  </>
                ) : (
                  <path d="M10 8v8l6-4Z" fill="currentColor" />
                )}
              </svg>
              <span>
                <strong>{mode === "photo" ? "Choose photo" : "Choose looping video"}</strong>
                <small>{mode === "photo" ? "JPG, PNG or WebP · 12 MB" : "MP4 or WebM · 720p · 10s · 8 MB"}</small>
              </span>
            </label>
          ))}
        </div>
        <p role="status" className="m-0 text-small text-ink-2">
          {busy ? "Preparing background…" : "Private to this browser. Videos loop silently and pause with reduced motion."}
        </p>
        {error && (
          <span role="alert" className="text-danger-text">
            {error}
          </span>
        )}
      </div>
    );
  return (
    <div className="flex flex-wrap gap-3 items-center">
      <div className="flex-[1_1_240px]">
        <strong className="text-ink-1">Video avatar</strong>
        <p className="text-small m-0 mt-1 text-ink-2">
          Muted loop on your profile. MP4 or WebM, up to 10 seconds and 12 MB. Local preview only.
        </p>
      </div>
      <input
        ref={input}
        type="file"
        className="hidden"
        aria-label="Profile video"
        accept="video/mp4,video/webm"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void save(file);
        }}
      />
      <button type="button" disabled={busy} className={miniBtn} onClick={() => input.current?.click()}>
        {busy ? "Saving…" : active ? "Change video" : "Choose video"}
      </button>
      {active && (
        <button type="button" className={miniBtn} disabled={busy} onClick={() => void save(null)}>
          Use photo
        </button>
      )}
      {error && (
        <span role="alert" className="text-danger-text">
          {error}
        </span>
      )}
    </div>
  );
}

export function ProfileAvatar({ id, src, name }: { id: string; src: string | null; name: string }) {
  const { userId } = useSession();
  const url = useFile(userId === id ? "video:" + id : null)?.url;
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!url || !v) return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    const update = () => {
      if (!visible || document.hidden || motion.matches) v.pause();
      else void v.play().catch(() => {});
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    observer.observe(v);
    motion.addEventListener("change", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", update);
      v.pause();
    };
  }, [url]);
  return <StoryRing author={id} name={name}>{url ? (
    <video
      ref={ref}
      width={112}
      height={112}
      className="block rounded-full object-cover w-[112px] h-[112px]"
      src={url}
      muted
      loop
      playsInline
      aria-label={name + " video avatar"}
    />
  ) : (
    <Avatar src={src} name={name} size={112} />
  )}</StoryRing>;
}
