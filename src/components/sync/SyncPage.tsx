"use client";

import { primaryBtn } from "../form-styles";
import { Icon } from "./SocialIcon";
import { LodgesStrip } from "../chat/LodgesStrip";
import { Lodges } from "../lodges/Lodges";
import { MemberHead } from "@/components/nav/MemberHead";
import design from "@/components/nav/member.module.css";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { members } from "@/lib/community/api";

import { useOwnParams } from "@/components/own-params";
import { SearchPill } from "@/components/community/SearchPill";
import { cleanTag } from "@/lib/community/hashtags";
import { UpdatesFeed, type Me } from "@/components/community/UpdatesSection";
import { StoriesRail } from "@/components/social/StoriesRail";
import { Suggestions } from "./Suggestions";
import { SyncBoards } from "./SyncBoards";
import { PeopleFound, TrendingTags } from "./SyncFind";
import styles from "./sync.module.css";

/**
 * Sync, all on one page (sync.module.css): the name, with
 * Stories in a glass strip beside it, level with it (under it on a phone),
 * then the live feed of updates with the composer at its head and people
 * the Leaderboard over people you may know in a slim column beside it
 * (everyone on now first; two short rows above the feed where the page is
 * narrow). That column has a small
 * line counting who is on now, your friends and unread chat, and a Friends
 * tab with the friends list and its member search. The history sync is in Settings › Your data. Messages and
 * notifications have their own pages, Chat and Notifications: the old
 * ?tab=chat and ?with= links go there, and ?tab=forum to the Lodges, on Sync. ?by= narrows the feed to one member;
 * ?tab=friends, ?tab=members, ?friends= and #friends open the friends list, and
 * ?tab=history goes to Settings.
 */
export function SyncPage({ userId, preview = false }: { userId: string; preview?: boolean }) {
  const params = useOwnParams();
  const router = useRouter();
  const pathname = usePathname();
  const withId = params.get("with");
  const by = params.get("by");
  const tab = params.get("tab");
  const topic = params.get("topic");
  const [me, setMe] = useState<Me | null>(null);
  const [people, setPeople] = useState(false);
  const [friendsOpen, setFriendsOpen] = useState(false);

  // one search for people, posts and #tags; a typed #tag is that tag's posts, as ?tag= is
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setQ(typed.trim().slice(0, 80)), 300);
    return () => clearTimeout(t);
  }, [typed]);
  const typedTag = q.startsWith("#") ? cleanTag(q) : null;
  const words = q && !q.startsWith("#") ? q : null;
  const tag = typedTag ?? (q ? null : cleanTag(params.get("tag") ?? ""));

  useEffect(() => {
    if (preview) return;
    let alive = true;
    members
      .profile(userId)
      .then((p) => alive && p && setMe({ name: p.display_name, avatar: p.avatar }))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [userId, preview]);

  const setParams = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(params.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (v === null || v === "") next.delete(k);
        else next.set(k, v);
      }
      const qs = next.toString();
      router.replace((qs ? `${pathname}?${qs}` : pathname) as never, { scroll: false });
    },
    [params, pathname, router],
  );

  // old links: chat and a conversation are the Chat page, the forum tab is the Lodges page, the other tabs are panels
  // on this page. The server sends a full load on before anything draws (sync/page.tsx); this catches a move made
  // within the site, a beat later so the router has settled.
  useEffect(() => {
    if (!tab && !withId) return;
    const t = setTimeout(() => {
      if (tab === "chat" || withId) {
        router.replace((withId ? `/chat?with=${encodeURIComponent(withId)}` : "/chat") as never);
        return;
      }
      if (tab === "forum") {
        router.replace(`/sync?lodge=${encodeURIComponent(topic || "all")}` as never);
        return;
      }
      if (tab === "history") {
        router.replace("/settings#data" as never);
        return;
      }
      if (tab === "friends" || tab === "members") {
        setFriendsOpen(true);
        setTimeout(() => document.getElementById("friends")?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
        if (tab === "members") setTimeout(() => document.getElementById("find-members")?.focus({ preventScroll: true }), 50);
      }
      setParams({ tab: null, topic: null });
    }, 0);
    return () => clearTimeout(t);
  }, [tab, topic, withId, router, setParams]);

  // ?friends= (where the server sends the old ?tab=friends and ?tab=members) opens the Friends tab, then drops out of the address
  const openFriends = params.get("friends");
  useEffect(() => {
    if (!openFriends) return;
    const t = setTimeout(() => {
      setFriendsOpen(true);
      setParams({ friends: null });
      setTimeout(() => {
        document.getElementById("friends")?.scrollIntoView({ behavior: "smooth", block: "start" });
        if (openFriends === "find") document.getElementById("find-members")?.focus({ preventScroll: true });
      }, 80);
    }, 0);
    return () => clearTimeout(t);
  }, [openFriends, setParams]);

  // a link to #friends (a friend request's notice) opens the list
  useEffect(() => {
    const fromHash = () => {
      if (window.location.hash !== "#friends") return;
      setFriendsOpen(true);
      setTimeout(() => document.getElementById("friends")?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
    };
    const t = setTimeout(fromHash, 0);
    window.addEventListener("hashchange", fromHash);
    return () => {
      clearTimeout(t);
      window.removeEventListener("hashchange", fromHash);
    };
  }, []);

  const [focusComposer, setFocusComposer] = useState(false);
  useEffect(() => {
    if (!focusComposer || by || words || tag) return;
    const focus = () => {
      const box = document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Your update"]');
      if (!box) return false;
      box.focus({ preventScroll: true });
      box.scrollIntoView({ block: "center" });
      setFocusComposer(false);
      return true;
    };
    const observer = new MutationObserver(() => {
      if (focus()) observer.disconnect();
    });
    observer.observe(document.body, { subtree: true, childList: true });
    const frame = requestAnimationFrame(() => {
      if (focus()) observer.disconnect();
    });
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [focusComposer, by, words, tag]);
  const postId = params.get("post");
  if (postId && /^[a-f0-9-]{36}$/i.test(postId))
    return (
      <div className={design.workspace}>
        <MemberHead page="sync">
          <button
            type="button"
            className="surface-card px-4 py-2 text-ink-1 cursor-pointer"
            onClick={() => setParams({ post: null })}
          >
            ‹ Back to feed
          </button>
        </MemberHead>
        <div className="max-w-[780px] w-full mx-auto">
          <UpdatesFeed
            key={postId}
            postId={postId}
            userId={userId}
            card={false}
            me={me}
            empty="This post is no longer available."
          />
        </div>
      </div>
    );
  const lodge = params.get("lodge");
  const openLodge = (id: string | null) => setParams({ lodge: id });
  if (lodge && lodge !== "all")
    return <Lodges userId={userId} lodgeId={lodge} onOpen={(id) => openLodge(id ?? "all")} onFeed={()=>openLodge(null)} />;
  if (lodge)
    return (
      <div className={design.workspace}>
        <MemberHead page="sync">
          <button type="button" className="surface-card px-4 py-2 text-ink-1 cursor-pointer" onClick={() => openLodge(null)}>
            ‹ Back to feed
          </button>
        </MemberHead>
        <section className="surface-card p-4 desk:p-6 flex flex-col gap-4 min-w-0">
          <Lodges userId={userId} lodgeId={lodge === "all" ? null : lodge} onOpen={(id) => openLodge(id ?? "all")} />
        </section>
      </div>
    );
  return (
    <div className={design.workspace}>
      {/* the name, with Stories beside it, level with it */}
      <div className={styles.topWrap}>
        <MemberHead page="sync">
          {!by && (
            <div className={styles.headSide}>
              <div className={`${styles.card} ${styles.headStories}`}>
                <StoriesRail userId={userId} inHead preview={preview} />
              </div>
            </div>
          )}
        </MemberHead>
      </div>

      {!preview && !by && <LodgesStrip current={null} onOpen={openLodge} />}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={primaryBtn}
          onClick={() => {
            setTyped("");
            setQ("");
            if (by || tag) setParams({ by: null, tag: null });
            setFocusComposer(true);
          }}
        >
          <Icon name="plus" size={16} />
          New post
        </button>
        {/* search, and the tags trending this week (the row stays away until there are some) */}
        {!by && (
          <div className="flex flex-1 min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
            <SearchPill
              value={typed}
              onChange={setTyped}
              placeholder="Find a member, @username, post or #tag"
              label="Search people, posts and hashtags"
              className="min-w-0 flex-[1_1_320px] max-w-[520px]"
            />
            {!preview && <TrendingTags
              active={tag}
              onPick={(t) => {
                setTyped("");
                setParams({ tag: t });
              }}
            />}
          </div>
        )}
      </div>
      {words && !by && <PeopleFound q={typed.trim() === words ? words : ""} />}
      {/* the feed, with people you may know beside it (above it where the page is narrow) */}
      <div className={styles.body}>
        <div className={preview ? undefined : styles.cols}>
          <div className={styles.feed}>
            {by && (
              <p className="m-0 flex items-center gap-2 text-small text-ink-3">
                One member&apos;s updates.
                <button
                  type="button"
                  onClick={() => setParams({ by: null })}
                  className="bg-transparent border-0 p-0 text-ink-2 hover:text-primary underline cursor-pointer"
                >
                  Show everyone
                </button>
              </p>
            )}
            {tag && !by && (
              <p className="m-0 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="display text-[clamp(1.6rem,3vw,2.2rem)] leading-[0.95] text-ink-1">#{tag}</span>
                <span className="text-small text-ink-3">Every post with this tag.</span>
                <button
                  type="button"
                  onClick={() => {
                    setTyped("");
                    setParams({ tag: null });
                  }}
                  className="bg-transparent border-0 p-0 text-small text-ink-2 hover:text-primary underline cursor-pointer"
                >
                  Show everyone
                </button>
              </p>
            )}
            {words && !by ? (
              <UpdatesFeed
                key={`find:${words}`}
                userId={userId}
                text={words}
                card={false}
                me={me}
                empty={`No posts say “${words}”.`}
              />
            ) : tag && !by ? (
              <UpdatesFeed
                key={`tag:${tag}`}
                userId={userId}
                tag={tag}
                card={false}
                me={me}
                live
                empty={`No posts carry #${tag} yet.`}
              />
            ) : (
              <UpdatesFeed
                key={by ?? "all"}
                preview={preview}
                userId={userId}
                author={by}
                compose={!by || by === userId}
                card={false}
                me={me}
                live
              />
            )}
          </div>
          {!preview && !by && (
            <aside className={styles.side} aria-label="The Leaderboard, and people you may know">
              <SyncBoards userId={userId} />
              <button
                type="button"
                className={styles.peopleToggle}
                aria-expanded={people || friendsOpen}
                onClick={() => {
                  setPeople(!(people || friendsOpen));
                  setFriendsOpen(false);
                }}
              >
                {people || friendsOpen ? "Hide people −" : "Find people & friends ＋"}
              </button>
              <div className={people || friendsOpen ? undefined : styles.collapsed}>
                <Suggestions
                  userId={userId}
                  friends={friendsOpen}
                  onFriends={(open) => {
                    setPeople(true);
                    setFriendsOpen(open);
                  }}
                />
              </div>
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}
