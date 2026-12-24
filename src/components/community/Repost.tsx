"use client";
import { MentionText, useMentions } from "./MentionText";
import { EarnsChip } from "./EarnsChip";
import { useRef, useState } from "react";
import Link from "next/link";
import { inputClass, miniBtn, primaryBtn } from "../form-styles";
import { Icon } from "../sync/SocialIcon";
import { MAX_POST, posts, whyRefused, type Post } from "@/lib/community/posts";
import { sayEarned } from "@/lib/social/earned";
import { supabaseBrowser } from "@/lib/supabase/client";
import s from "./message.module.css";

export function Repost({ post, userId }: { post: Post; userId: string }) {
  /** The side of the button its menu hangs from, while it is open. */
  const [menu, setMenu] = useState<"left-0" | "right-0" | null>(null);
  const [quote, setQuote] = useState(false);
  const [draft, setDraft] = useState("");
  const mentions = useMentions(draft);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [published, setPublished] = useState("");
  const [change, setChange] = useState<{ base: Post; value: boolean } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const active = change?.base === post ? change.value : !!post.reposted;
  async function save(withQuote: boolean) {
    if (busy) return;
    setBusy(true);
    setError("");
    setMenu(null);
    try {
      const sb = supabaseBrowser();
      if (withQuote) {
        const { data, error } = await sb.rpc("sync_quote", { original_id: post.id, words: draft.trim(), tags: mentions.tags });
        // the database says why; only when the original went does it have no words for it
        if (error || !data) throw new Error(error && (error.code === "P0001" || !error.code || /jwt|permission denied/i.test(error.message)) ? whyRefused(error, { press: "Post quote" }) : "Couldn’t publish the quote. Check the original is still available.");
        sayEarned(posts.timeOf(String(data)));
        setPublished(data);
        setDraft("");
        mentions.select([]);
        setQuote(false);
      } else {
        const table = sb.from("sync_shares");
        const { error } = await (active
          ? table.delete().eq("post_id", post.id).eq("user_id", userId).is("quote_id", null)
          : table.insert({ post_id: post.id }));
        if (error) throw new Error("Couldn’t update this repost. Refresh and try again.");
        setChange({ base: post, value: !active });
      }
      window.dispatchEvent(new Event("cyphers:sync-shared"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t update this post.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div
        className={`relative ${s.corner}`}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setMenu(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setMenu(null);
            trigger.current?.focus();
          }
        }}
      >
        <button
          ref={trigger}
          type="button"
          disabled={busy}
          aria-expanded={!!menu}
          aria-pressed={active}
          aria-label={active ? "Reposted" : "Repost"}
          title={active ? "You reposted this" : "Repost or quote"}
          className={s.quiet}
          onClick={(event) => {
            event.currentTarget.focus();
            // it goes out to the left, unless the button stands at the left edge itself: on a second row of a small phone
            const room = event.currentTarget.getBoundingClientRect().right > 170;
            setMenu(menu ? null : room ? "right-0" : "left-0");
          }}
        >
          <Icon name="repost" />
        </button>
        {menu && (
          <div className={`${menu} absolute top-full mt-1 z-20 grid min-w-36 rounded-tile bg-page-base border border-line-ctrl shadow-xl p-1 text-small text-ink-1`}>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              className="flex items-center gap-2 rounded-ctrl p-3 cursor-pointer hover:bg-raised hover:text-primary"
              onClick={() => void save(false)}
            >
              <Icon name="repost" />
              {active ? "Undo repost" : "Repost"}
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              className="flex items-center gap-2 rounded-ctrl p-3 cursor-pointer hover:bg-raised hover:text-primary"
              onClick={() => {
                setMenu(null);
                setQuote(true);
                setPublished("");
                setError("");
              }}
            >
              <Icon name="quote" />
              Quote
            </button>
          </div>
        )}
      </div>
      {quote && (
        <form
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.trim()) void save(true);
          }}
        >
          <MentionText mentions={mentions}
            autoFocus
            aria-label="Quote post"
            placeholder="Add your take…"
            className={inputClass}
            maxLength={MAX_POST}
            rows={3}
            value={draft}
            disabled={busy}
            setValue={setDraft}
          />
          <div className="flex items-center gap-2 justify-end">
            <button
              type="button"
              className={miniBtn + " pointer-coarse:min-h-10"}
              disabled={busy}
              onClick={() => {
                setQuote(false);
                setDraft("");
                mentions.select([]);
                setError("");
                trigger.current?.focus();
              }}
            >
              Cancel
            </button>
            <EarnsChip what="quote" />
            <button className={primaryBtn} disabled={busy || !draft.trim()}>
              {busy ? "Posting…" : "Post quote"}
            </button>
          </div>
        </form>
      )}
      {published && (
        <Link className="text-primary text-small justify-self-start" href={`/sync?post=${published}` as never}>
          View quote ↗
        </Link>
      )}
      {error && (
        <span role="alert" className="text-danger-text text-small">
          {error}
        </span>
      )}
    </>
  );
}
