"use client";

import { useCallback, useState, type FormEvent } from "react";
import { streams, type StreamNote } from "@/lib/social/streams";
import { inputClass, miniBtn } from "@/components/form-styles";
import { Avatar } from "@/components/ui";
import { usePoll } from "@/components/community/use-poll";
import s from "./social.module.css";

/**
 * Show notes for one stream: a shared checklist and a notes thread, for the
 * host and their accepted guests only (the database returns nothing to
 * anyone else). Checked again every five seconds while it is open, so the
 * crew see each other's changes without reloading.
 */
export function ShowNotes({ streamId, userId, isHost }: { streamId: string; userId: string; isHost: boolean }) {
  const [rows, setRows] = useState<StreamNote[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [item, setItem] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setRows(await streams.notes(streamId));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [streamId]);
  usePoll(load, 5_000);

  async function act(fn: () => Promise<unknown>) {
    setError(null);
    setBusy(true);
    try {
      await fn();
      await load();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  const add = (kind: "item" | "note", text: string, clear: () => void) => async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    if (await act(() => streams.addNote(streamId, kind, text.trim()))) clear();
  };

  const items = (rows ?? []).filter((r) => r.kind === "item");
  const thread = (rows ?? []).filter((r) => r.kind === "note");
  const mayDelete = (r: StreamNote) => isHost || r.author_id === userId;

  return (
    <div className={s.notes}>
      {error && <p className="m-0 text-small text-danger-text">{error}</p>}

      <div className="flex flex-col gap-2">
        <p className={s.eyebrow}>Checklist</p>
        {rows === null && <p className="m-0 text-small text-ink-3">Loading…</p>}
        {rows !== null && items.length === 0 && <p className="m-0 text-small text-ink-3">Nothing on the list yet: mics, the running order, links to show…</p>}
        <ul className="m-0 p-0 list-none flex flex-col gap-1">
          {items.map((r) => (
            <li key={r.id} className="flex items-start gap-2 text-small">
              <input
                type="checkbox"
                checked={r.done}
                disabled={busy}
                onChange={() => act(() => streams.toggle(r.id))}
                aria-label={r.body}
                className="mt-[3px] accent-[var(--ice)]"
              />
              <span className={`flex-1 ${r.done ? "line-through text-ink-3" : "text-ink-1"}`}>{r.body}</span>
              {mayDelete(r) && (
                <button type="button" aria-label="Delete" onClick={() => act(() => streams.removeNote(r.id))} className="bg-transparent border-0 p-0 text-ink-3 hover:text-ink-1 cursor-pointer">
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
        <form className="flex gap-2" onSubmit={add("item", item, () => setItem(""))}>
          <input className={`${inputClass} flex-1`} value={item} maxLength={500} onChange={(e) => setItem(e.target.value)} placeholder="Add to the checklist" aria-label="Add to the checklist" />
          <button type="submit" className={miniBtn} disabled={busy || !item.trim()}>
            Add
          </button>
        </form>
      </div>

      <div className="flex flex-col gap-2">
        <p className={s.eyebrow}>Notes</p>
        {rows !== null && thread.length === 0 && <p className="m-0 text-small text-ink-3">No notes yet. Ideas, questions, the plan for the open…</p>}
        <ul className="m-0 p-0 list-none flex flex-col gap-2">
          {thread.map((r) => (
            <li key={r.id} className="flex items-start gap-2">
              <Avatar src={r.author_avatar} name={r.author_name ?? "Member"} size={24} />
              <span className="flex-1 min-w-0 flex flex-col gap-[2px]">
                <span className="text-tiny text-ink-3">
                  <b className="text-ink-2 font-semibold">{r.author_name ?? "A member"}</b> ·{" "}
                  {new Date(r.created_at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                </span>
                <span className="text-small text-ink-1 whitespace-pre-wrap break-words">{r.body}</span>
              </span>
              {mayDelete(r) && (
                <button type="button" aria-label="Delete" onClick={() => act(() => streams.removeNote(r.id))} className="bg-transparent border-0 p-0 text-ink-3 hover:text-ink-1 cursor-pointer">
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
        <form className="flex flex-col gap-2" onSubmit={add("note", note, () => setNote(""))}>
          <textarea
            className={`${inputClass} min-h-[64px] resize-y`}
            value={note}
            maxLength={500}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Write a note for the crew"
            aria-label="Write a note for the crew"
          />
          <button type="submit" className={`${miniBtn} self-start`} disabled={busy || !note.trim()}>
            Post note
          </button>
        </form>
      </div>
    </div>
  );
}
