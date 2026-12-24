"use client";
import { MentionText, useMentions } from "./MentionText";
import type { Tag } from "@/lib/community/mentions";
import { whyRefused } from "@/lib/community/posts";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { inputClass, miniBtn, primaryBtn } from "../form-styles";
import { roomBeside, splitGif, withGif } from "@/lib/community/gifs";
import { ChosenGif, GifButton } from "./GifPick";

export function EditText({
  id,
  body,
  initialTags,
  comment = false,
  photo = false,
  onSaved,
  onCancel,
}: {
  id: string;
  body: string;
  initialTags?: Tag[];
  comment?: boolean;
  photo?: boolean;
  onSaved: (body: string, edited: string, tags: Tag[]) => void;
  onCancel: () => void;
}) {
  const [was] = useState(() => splitGif(body));
  const [text, setText] = useState(was.words);
  const [gif, setGif] = useState(was.gif);
  const next = withGif(text, gif);
  const most = comment ? 500 : 1000;
  const over = next.length - most;
  const mentions = useMentions(text, initialTags);
  const sameTags = comment || (mentions.tags.length === (initialTags?.length ?? 0) &&
    mentions.tags.every((tag, i) => tag.id === initialTags?.[i].id && tag.start === initialTags[i].start));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save() {
    setBusy(true);
    try {
      const { data, error } = await supabaseBrowser()
        .from(comment ? "sync_comments" : "posts")
        .update({ body: next, ...(comment ? {} : { mentions: mentions.tags }) })
        .eq("id", id)
        .select("body,edited_at")
        .single();
      if (error) {
        setError(error.code === "P0001" ? whyRefused(error, { press: "Save changes" }) : "Couldn't save this edit. Refresh and try again.");
        return;
      }
      onSaved(data.body, data.edited_at, mentions.tags);
    } catch {
      setError("Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="w-full grid gap-2 my-2"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <MentionText mentions={comment ? undefined : mentions}
        autoFocus
        value={text}
        disabled={busy}
        aria-label={comment ? "Edit comment" : "Edit post"}
        rows={4}
        maxLength={roomBeside(gif, most)}
        setValue={setText}
        className={inputClass + " resize-y"}
      />
      {gif && <ChosenGif gif={gif} busy={busy} onDrop={() => setGif(null)} />}
      {(over > 0 || error) && (
        <p role="alert" className="m-0 text-danger-text">
          {over > 0 ? `Too long with the GIF, by ${over}.` : error}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {/* a photo or a GIF, as where it was written */}
        {(!photo || gif) && (
          <span className="mr-auto">
            <GifButton gif={gif} disabled={busy} onChoose={setGif} />
          </span>
        )}
        <button type="button" className={miniBtn + " pointer-coarse:min-h-10"} disabled={busy} onClick={onCancel}>
          Cancel
        </button>
        <button className={primaryBtn + " whitespace-nowrap"} disabled={busy || over > 0 || (!photo && !next) || (text.trim() === was.words && gif === was.gif && sameTags)}>
          {busy ? "Saving…" : "Save changes"}
        </button>
      </div>
    </form>
  );
}
