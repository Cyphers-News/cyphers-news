"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { chat, friends } from "@/lib/community/api";
import type { ChatThread } from "@/lib/community/types";
import { useBadges } from "@/components/community/badges-store";
import { useSession } from "@/components/session-store";
import styles from "./SocialPanel.module.css";
import { gifInLine } from "@/lib/community/gifs";

type Friend = { id: string; name: string; avatar: string | null };

const ON_NOW_MS = 5 * 60 * 1000;

/**
 * The social panel: a little arrow on the right edge of every page, the
 * calculator included, that brings out the essentials (your chats and their
 * unread counts, your notifications and friend requests, who is on now)
 * and the ways to the Log, Lodges and Sync. The left-hand list is the whole
 * site; this is only the people. It lies over the page, goes back on its
 * arrow, its close button or Escape, and loads its lists only while it is
 * out. On the calculator every link is a full page load, as on the left.
 * Drawn as the Spine is: the same dark glass, its
 * section words in small capitals, the essentials as lit tiles in their
 * own lights (a glow that follows the pointer, a shine across on hover),
 * and the rest as the Spine's doors.
 */
export function SocialPanel({ fullLoads = false }: { fullLoads?: boolean }) {
  const [open, setOpen] = useState(false);
  const session = useSession();
  const b = useBadges();
  const signedIn = session.status === "in";
  const alerts = b.requests + b.phrase + b.forum + b.social;
  const unread = b.chat + alerts;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const [threads, setThreads] = useState<ChatThread[] | null>(null);
  const [on, setOn] = useState<Friend[] | null>(null);

  const load = useCallback(async () => {
    const [t, f] = await Promise.allSettled([chat.threads(false), friends.list("online", 40)]);
    setThreads(t.status === "fulfilled" ? t.value.slice(0, 6) : []);
    const since = Date.now() - ON_NOW_MS;
    setOn(
      f.status === "fulfilled"
        ? (f.value ?? []).filter((x) => !!x.last_active_at && Date.parse(x.last_active_at) >= since).map((x) => ({ id: x.id, name: x.display_name, avatar: x.avatar }))
        : [],
    );
  }, []);

  useEffect(() => {
    if (!open || !signedIn) return;
    let live = true;
    const run = () => {
      if (live && document.visibilityState === "visible") void load();
    };
    run();
    const t = setInterval(run, 60_000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [open, signedIn, load]);

  const close = () => setOpen(false);
  const link = (href: string, className: string, children: ReactNode, label?: string) =>
    fullLoads ? (
      <a href={href} className={className} aria-label={label} onClick={close}>
        {children}
      </a>
    ) : (
      <Link href={href as "/"} className={className} aria-label={label} onClick={close}>
        {children}
      </Link>
    );

  // the tiles' glow follows the pointer, as on the Spine's pack buttons
  const glow = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
  };

  const tile = (href: string, icon: ReactNode, label: string, light: string, n = 0, sub?: string) => (
    <span key={href} className={styles.tileWrap} style={{ "--light": light } as CSSProperties} onPointerMove={glow}>
      {link(
        href,
        styles.tile,
        <>
          {icon}
          <span className={styles.tileLabel}>{label}</span>
          {sub ? <span className={styles.tileSub}>{sub}</span> : null}
          {n > 0 ? <span className={`${styles.count} ${styles.tileCount}`}>{n > 99 ? "99+" : n}</span> : null}
        </>,
        n > 0 ? `${label}: ${n} new` : undefined,
      )}
    </span>
  );

  const row = (href: string, icon: ReactNode, label: string, n = 0, sub?: string) =>
    link(
      href,
      styles.item,
      <>
        {icon}
        <span className={styles.label}>
          {label}
          {sub ? <span className={styles.sub}>{sub}</span> : null}
        </span>
        {n > 0 ? <span className={styles.count}>{n > 99 ? "99+" : n}</span> : null}
      </>,
    );

  return (
    <>
      <button
        type="button"
        className={`${styles.tab} ${open ? styles.tabOn : ""}`}
        onClick={() => setOpen((x) => !x)}
        aria-expanded={open}
        aria-controls="social-panel"
        aria-label={open ? "Close the social panel" : unread ? `Social: ${unread} unread` : "Social"}
        title="Chats, notifications and who is on"
      >
        <span className={styles.arrow} aria-hidden="true">
          ‹
        </span>
        {unread > 0 && !open ? <span className={styles.dot} aria-hidden="true" /> : null}
      </button>

      <aside id="social-panel" aria-label="Social" aria-hidden={!open} className={`${styles.panel} ${open ? styles.panelOn : ""}`}>
        <div className={styles.head}>
          <span className={styles.title}>
            <span className={styles.titleDot} aria-hidden="true" />
            Social
          </span>
          <button type="button" onClick={close} aria-label="Close the social panel" className={styles.close}>
            ›
          </button>
        </div>

        <div className={styles.list}>
          {session.status === "out" ? (
            <p className={styles.note}>
              {link("/login", "", "Log in")} to see your chats, your notifications and which friends are on.
            </p>
          ) : null}

          {signedIn ? (
            <nav aria-label="Essentials" className={styles.group}>
              <p className={styles.groupTitle}>Essentials</p>
              <div className={styles.tiles}>
                {tile("/chat", <Glyph d={BUBBLE} big />, "Chat", "#a2ff57", b.chat)}
                {tile("/notifications", <Glyph d={BELL} big />, "Notifications", "#8fdcff", alerts, b.requests ? `${b.requests} request${b.requests === 1 ? "" : "s"}` : undefined)}
                {tile("/profile", <Glyph d={PERSON} big />, "Profile", "#ff8fc8")}
              </div>
            </nav>
          ) : null}

          {signedIn ? (
            <section aria-label="On now" className={styles.group}>
              <p className={styles.groupTitle}>On now</p>
              {on === null ? (
                <p className={styles.note}>Looking…</p>
              ) : on.length === 0 ? (
                <p className={styles.note}>None of your friends is on right now.</p>
              ) : (
                <div className={styles.faces}>
                  {on.map((f) => link(`/chat?with=${encodeURIComponent(f.id)}`, styles.face, <Face name={f.name} avatar={f.avatar} />, `Chat with ${f.name}`))}
                </div>
              )}
            </section>
          ) : null}

          {signedIn ? (
            <nav aria-label="Messages" className={styles.group}>
              <p className={styles.groupTitle}>Messages</p>
              {threads === null ? (
                <p className={styles.note}>Looking…</p>
              ) : threads.length === 0 ? (
                <p className={styles.note}>No chats yet. Press a friend above, or find people on Sync.</p>
              ) : (
                threads.map((t) => (
                  <span key={t.friend_id}>
                    {row(
                      `/chat?with=${encodeURIComponent(t.friend_id)}`,
                      <span className={styles.avatar}>
                        <Face name={t.display_name} avatar={t.avatar} />
                      </span>,
                      t.display_name,
                      t.unread,
                      t.last_body ? gifInLine(t.last_body) : undefined,
                    )}
                  </span>
                ))
              )}
            </nav>
          ) : null}

          <nav aria-label="Social pages" className={styles.group}>
            <p className={styles.groupTitle}>Social</p>
            {row("/log", <Glyph d={STAR} />, "Log")}
            {row("/log?tab=leaderboard", <Glyph d={TROPHY} />, "Leaders")}
            {row("/sync?lodge=all", <Glyph d={LODGE} />, "Lodges")}
            {row("/sync", <Glyph d={PEOPLE} />, "Sync")}
          </nav>
        </div>

        <div className={styles.foot}>
          {link("/chat", "", "Open Chat")}
          {link("/notifications", "", "All notifications")}
        </div>
      </aside>
    </>
  );
}

function Face({ name, avatar }: { name: string; avatar: string | null }) {
  // eslint-disable-next-line @next/next/no-img-element -- member pictures come from storage at any size; next/image would need every host listed
  return avatar ? <img src={avatar} alt="" loading="lazy" /> : <span aria-hidden="true">{(name.trim()[0] ?? "?").toUpperCase()}</span>;
}

function Glyph({ d, big }: { d: string; big?: boolean }) {
  return (
    <svg className={big ? styles.tileIcon : styles.icon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

const BUBBLE = "M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z";
const BELL = "M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0";
const PERSON = "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0";
const STAR = "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z";
const TROPHY = "M8 4h8v5a4 4 0 0 1-8 0zM8 6H4.5a3.5 3.5 0 0 0 3.6 4M16 6h3.5a3.5 3.5 0 0 1-3.6 4M12 13v4M8.5 21h7M10 17h4v4h-4z";
const LODGE = "M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6";
const PEOPLE = "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14a6.5 6.5 0 0 1 3.5 6";
