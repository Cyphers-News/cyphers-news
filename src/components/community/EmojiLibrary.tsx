"use client";
import { useLayoutEffect, useRef, useState } from "react";
import { isEmoji } from "@/lib/community/is-emoji";

// Loaded on demand. Unicode emoji-test 18.0, see /emoji-license.txt, without the nine that came new in it: phones and computers have no picture for those yet.
type Library = Record<string, string[][]>;
/** Words people search for that are not an emoji's name, and the one they mean. */
const MEANT: Record<string, string> = { "100": "hundred points", heart: "red heart", laugh: "face with tears of joy", lol: "face with tears of joy", sob: "loudly crying face", tada: "party popper", thumbsup: "thumbs up", "+1": "thumbs up", mindblown: "exploding head" };
/**
 * Every emoji there is, in a dialog: search, a category, or paste one. For
 * reactions on Sync and in chats: `mine` are the ones the viewer gave already.
 * `choose` gets the emoji; the caller closes the dialog.
 */
export function EmojiLibrary({ mine, choose, dismiss }: {
  mine: readonly string[];
  choose: (emoji: string) => void;
  dismiss: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [data, setData] = useState<Library>();
  const [failed, setFailed] = useState(false);
  const [group, setGroup] = useState("");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(96);
  // a layout effect: closed before it leaves the page, so the focus goes back to what opened it
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    // straight to typing or pasting; on a phone the keyboard would cover the emoji
    if (matchMedia("(pointer: fine)").matches) search.current?.focus();
    import("@/lib/community/emoji.json").then(({ default: library }) => setData(library), () => setFailed(true));
    return () => el.close();
  }, []);
  // shut first: while it is open nothing behind it can take the focus the caller hands back
  function leave() {
    dialog.current?.close();
    dismiss();
  }
  function reset() {
    setLimit(96);
    if (grid.current) grid.current.scrollTop = 0;
  }
  const q = query.trim().toLowerCase();
  const terms = q.split(/\s+/);
  const rows = data ? (group ? data[group] : Object.values(data).flat()) : [];
  /** 0 for the one that is called just that, 1 with those words in its name, 2 with a part of them, 3 for the rest. */
  const far = ([e, title]: string[]) => {
    const name = title.toLowerCase();
    if (e === q || name === q || name === MEANT[q]) return 0;
    if (!terms.every(t => name.includes(t))) return 3;
    const words = name.split(/[^\p{L}\p{N}]+/u);
    return terms.every(t => words.includes(t)) ? 1 : 2;
  };
  const matches = q ? [0, 1, 2].flatMap(n => rows.filter(row => far(row) === n)) : rows;
  const paste = isEmoji(q) && q !== "\u{1f9e0}";
  return (
    <dialog ref={dialog} className="syncEmojiLibrary" aria-label="Choose a reaction"
      onCancel={leave} onClick={e => { if (e.target === e.currentTarget) leave(); }}
      // Sync listens for Escape as well and would take the library away while it is still open
      onKeyDown={e => { if (e.key === "Escape" && !e.nativeEvent.isComposing) leave(); }}>
      <div>
        <header>
          <strong>Choose a reaction</strong>
          <button type="button" aria-label="Close reactions" onClick={leave}>×</button>
        </header>
        <input ref={search} type="search" aria-label="Search or paste an emoji" placeholder="Search or paste an emoji" maxLength={80}
          value={query} onChange={e => { setQuery(e.target.value); setGroup(""); reset(); }}
          onKeyDown={e => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (paste || matches.length === 1) choose(paste ? q : matches[0][0]);
            }
          }} />
        <select aria-label="Emoji category" value={group} onChange={e => { setGroup(e.target.value); setQuery(""); reset(); }}>
          <option value="">All emoji</option>
          {Object.keys(data ?? {}).map(g => <option key={g}>{g}</option>)}
        </select>
        {failed && <p>The list failed to load. Paste an emoji above or refresh to retry.</p>}
        {!data && !failed && <p role="status">Loading emoji…</p>}
        {data && !matches.length && !paste && <p role="status">No matches. Try another name or paste an emoji.</p>}
        <div ref={grid} className="syncEmojiGrid" onScroll={e => {
          const el = e.currentTarget;
          if (el.scrollHeight - el.scrollTop - el.clientHeight < 120 && limit < matches.length) setLimit(limit + 96);
        }}>
          {(paste && !matches.length ? [[q, q]] : matches.slice(0, limit)).map(([emoji, name]) =>
            <button type="button" key={emoji} title={name} aria-label={name} aria-pressed={mine.includes(emoji)}
              onClick={() => choose(emoji)}>{emoji}</button>
          )}
          {matches.length > limit && <button type="button" onClick={() => setLimit(limit + 96)}>Show more</button>}
        </div>
      </div>
    </dialog>
  );
}
