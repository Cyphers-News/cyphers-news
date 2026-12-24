"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { NumberEmblems } from "@/components/almanac/NumberEmblems";
import { alertClass, hintClass, inputClass, primaryBtn, secondaryBtn } from "@/components/form-styles";
import { useSession } from "@/components/session-store";
import { Icon } from "@/components/sync/SocialIcon";
import { MAX_POST, posts, whyRefused } from "@/lib/community/posts";
import type { CypherTagRow, PhraseRow } from "@/lib/community/types";
import { CYPHER_BY_NAME } from "@/lib/cyphers/engine";
import { sayEarned } from "@/lib/social/earned";
import { supabaseBrowser } from "@/lib/supabase/client";
import { EarnsChip } from "./EarnsChip";
import { MentionText, useMentions } from "./MentionText";
import s from "./chart.module.css";

/** A find on its way to Sync: one a member published (`id`), or a phrase from the database, which has none and goes as it reads here. */
export type SharedFind = { id: string | null; phrase: string; cipher: string | null; value: number | null; tags?: CypherTagRow[]; by?: string | null; mine?: boolean };

/** A published phrase's row as a find to send. `owner`: whose it is, on a member's own page, where the rows leave it out. */
export const findOf = (r: PhraseRow, userId: string, owner?: string | null): SharedFind => ({ id: r.submission_id, phrase: r.phrase, cipher: r.cipher, value: r.value, tags: r.tags, by: r.contributor_name ?? owner, mine: !!userId && r.user_id === userId });

/** The box on a find that opens ShareFind, with the mark Sync's own reposts wear. `label` writes the words out where there is room (a wide page). */
export function SendToSync({ phrase, onPress, label = false }: { phrase: string; onPress: () => void; label?: boolean }) {
  return (
    <button type="button" onClick={onPress} aria-haspopup="dialog" aria-label={`Send “${phrase}” to Sync`} title="Send to Sync" className={s.sendFind}>
      <Icon name="repost" size={16} />
      {label && <span className={s.sendWords}>Send to Sync</span>}
    </button>
  );
}

/** The database's own words for a refusal; ours only where it could not answer. */
function whyNot(e: { code?: string; message: string }): string {
  if (e.code === "PGRST202") return "Sending to Sync is not switched on yet.";
  return whyRefused(e);
}

/**
 * Send a find to Sync: the find as a card, a few words of your own if you
 * like, then Post. A published find goes by its id, so the post keeps its
 * finder's name and its likes reach them; a phrase from the database goes as
 * a card. Whoever opens it keeps it where a list that refreshes cannot take
 * it away with the words half typed.
 */
export function ShareFind({ find, onClose }: { find: SharedFind; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const seeIt = useRef<HTMLAnchorElement>(null);
  const downOutside = useRef(false);
  const session = useSession();
  const here = usePathname();
  const [words, setWords] = useState("");
  const mentions = useMentions(words);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [post, setPost] = useState("");

  useEffect(() => {
    const el = box.current;
    if (!el || el.open) return;
    el.showModal();
    // straight to the words, except where that would throw a keyboard over the find
    if (window.matchMedia("(pointer: fine)").matches) input.current?.focus();
  }, []);
  useEffect(() => {
    if (post) seeIt.current?.focus();
  }, [post]);

  // every way out goes through the dialog's own close: it hands the focus back to the button that opened it
  const close = () => box.current?.close();

  async function send(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const what = find.id ? { find: find.id } : { card: { phrase: find.phrase, cipher: find.cipher, value: find.value } };
      const { data, error } = await supabaseBrowser().rpc("sync_post", { words: words.trim(), tags: mentions.tags, ...what });
      if (error || !data) {
        setError(error ? whyNot(error) : "Sync gave no answer. Look there before you post it again.");
        return;
      }
      setPost(String(data));
      window.dispatchEvent(new Event("cyphers:sync-shared"));
      sayEarned(posts.timeOf(String(data)));
    } catch (err) {
      setError(whyNot(err as Error));
    } finally {
      setBusy(false);
    }
  }

  const colour = find.cipher ? CYPHER_BY_NAME.get(find.cipher)?.colour : undefined;
  const tint = colour ? ({ "--c": colour } as CSSProperties) : undefined;
  const digits = String(find.value ?? "").length;

  return (
    <dialog
      ref={box}
      aria-labelledby="send-find-title"
      className={s.rulesDialog}
      onClose={onClose}
      onPointerDown={(e) => {
        downOutside.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        // a press beside it closes it, unless that would throw away what was typed
        if (e.target === e.currentTarget && downOutside.current && (post || !words.trim())) close();
        downOutside.current = false;
      }}
    >
      <form className={s.rulesInner} onSubmit={send}>
        <header className={s.rulesHead}>
          <div className="min-w-0">
            <p className="microcap m-0 text-ink-4">{find.id ? "A find from the Log" : "From the phrase database"}</p>
            <h2 id="send-find-title" className={`display ${s.rulesTitle}`}>
              {post ? "Sent" : "Send to Sync"}
            </h2>
          </div>
          <button type="button" aria-label="Close" className={s.rulesX} onClick={close}>
            ✕
          </button>
        </header>

        <div className={s.findCard} style={tint}>
          <span className={`${s.tile} ${digits >= 5 ? s.tileXs : digits === 4 ? s.tileSm : ""}`} style={tint}>
            {find.value ?? "–"}
          </span>
          <span className={s.body}>
            <span className={s.findPhrase}>{find.phrase}</span>
            <span className="text-tiny text-ink-3">
              {find.cipher && <span style={{ color: colour }}>{find.cipher}</span>}
              {find.cipher && " · "}
              {find.id ? (find.mine ? "your find" : find.by ? `found by ${find.by}` : "from the Log") : "from the phrase database"}
            </span>
          </span>
          <NumberEmblems plain value={find.value} also={find.tags?.map((t) => t.value)} phrase={find.phrase} size={30} className={s.findMarks} />
        </div>

        {session.status === "out" ? (
          <div className="flex flex-wrap items-center justify-end gap-3">
            <p className="m-0 mr-auto basis-full desk:basis-auto text-ink-2">Log in to send finds to Sync.</p>
            <Link href="/signup" className={`${secondaryBtn} min-h-11`}>
              Join free
            </Link>
            <Link href={`/login?next=${encodeURIComponent(here)}` as never} className={`${primaryBtn} ${s.sendGo} min-h-11`}>
              Log in
            </Link>
          </div>
        ) : (
          <>
            {!post && (
              // the list of members to tag opens over the buttons, so here it is solid
              <div className="flex flex-col gap-2 [&_.bg-menu-2]:bg-page-base">
                <MentionText
                  ref={input}
                  mentions={mentions}
                  value={words}
                  setValue={setWords}
                  disabled={busy}
                  maxLength={MAX_POST}
                  rows={3}
                  aria-label="Say something about it, if you like"
                  placeholder="Say something about it…"
                  className={`${inputClass} text-[16px] resize-y`}
                />
                {find.id && !find.mine && find.by && <p className={`${hintClass} m-0`}>Likes on your post count for {find.by} too.</p>}
              </div>
            )}
            {error && (
              <p role="alert" className={`${alertClass} m-0`}>
                {error}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-end gap-3 max-[400px]:gap-2" aria-live="polite">
              {post ? (
                <>
                  <p className="m-0 mr-auto basis-full desk:basis-auto text-ink-1">On Sync now.</p>
                  <button type="button" className={`${secondaryBtn} min-h-11`} onClick={close}>
                    Done
                  </button>
                  <Link ref={seeIt} href={`/sync?post=${post}` as never} className={`${primaryBtn} ${s.sendGo} min-h-11`}>
                    See it on Sync
                  </Link>
                </>
              ) : (
                <>
                  <button type="button" className={`${secondaryBtn} min-h-11 max-[400px]:px-[0.9em]`} onClick={close}>
                    Cancel
                  </button>
                  <span className="flex items-center gap-2">
                    <EarnsChip what="find" />
                    <button type="submit" className={`${primaryBtn} ${s.sendGo} min-h-11 min-w-[7em]`} disabled={busy}>
                      {busy ? "Posting…" : "Post"}
                    </button>
                  </span>
                </>
              )}
            </div>
          </>
        )}
      </form>
    </dialog>
  );
}
