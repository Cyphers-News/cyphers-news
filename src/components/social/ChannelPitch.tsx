"use client";
import { previewNotice } from "@/lib/social/preview-notices";
import { useState } from "react";
import { youtubeId } from "@/lib/social/streams";
import { inputClass, labelClass, primaryBtn } from "@/components/form-styles";
import s from "./social.module.css";
export function ChannelPitch({ userId }: { userId: string }) {
  const [preview, setPreview] = useState<{ title: string; url: string; time: string; about: string } | null>(null);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  return (
    <form
      className={s.glass + " grid gap-4 p-5"}
      onChange={() => {
        setPreview(null);
        setSent(false);
        setError("");
      }}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const get = (name: string) => String(data.get(name) || "").trim();
        const id = youtubeId(get("url"));
        const date = new Date(get("time"));
        if (!id || !get("url").includes("/")) return setError("Paste the YouTube link for a specific scheduled stream.");
        if (!(date.getTime() > Date.now())) return setError("Choose a future time.");
        if (!get("title") || !get("about")) return setError("Enter a title and a short pitch.");
        setPreview({
          title: get("title"),
          url: "https://www.youtube.com/watch?v=" + id,
          time: date.toLocaleString(),
          about: get("about"),
        });
      }}
    >
      <p className="m-0 text-ink-2">
        Host on your own channel and pitch a place on the Cyphers schedule. No Cyphers slot needed.
      </p>
      <label className={labelClass}>
        Show title
        <input name="title" className={inputClass} maxLength={90} required placeholder="The numbers behind the music" />
      </label>
      <label className={labelClass}>
        Scheduled YouTube stream
        <input name="url" className={inputClass} required placeholder="https://www.youtube.com/live/…" />
      </label>
      <label className={labelClass}>
        Start time (your local time)
        <input name="time" type="datetime-local" className={inputClass} required />
      </label>
      <label className={labelClass}>
        Your pitch
        <textarea
          name="about"
          className={inputClass}
          maxLength={600}
          required
          placeholder="What will people see when they tune in?"
        />
      </label>
      <p className="m-0 text-small text-ink-2">Local preview only. Nothing is sent to moderators.</p>
      {error && <p role="alert">{error}</p>}
      <button className={primaryBtn}>Preview pitch</button>
      {preview && (
        <div role="status" className="grid gap-2 break-words">
          <strong>{preview.title}</strong>
          <span>{preview.time} · Your YouTube channel</span>
          <span>{preview.about}</span>
          <a href={preview.url} target="_blank" rel="noopener noreferrer">
            Check stream link ↗
          </a>
          <button
            className={primaryBtn}
            disabled={sent}
            type="button"
            onClick={() => {
              previewNotice(
                userId,
                "stream_submitted",
                preview.title,
                undefined,
                [preview.time, preview.url, preview.about].join("\n"),
              );
              setSent(true);
            }}
          >
            {sent ? "Pitch preview added to your local notifications" : "Test pitch locally"}
          </button>
        </div>
      )}
    </form>
  );
}
