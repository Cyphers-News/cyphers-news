"use client";

import { previewFeedback } from "@/lib/community/posts";
import { useState } from "react";
import { inputClass, miniBtn } from "@/components/form-styles";
import { CONTENT_LABEL, CONTENT_REASONS, reportContent, type ContentKind } from "@/lib/community/content-report";
import { Notice } from "./ui";

/** Report an update, a headline note, a published phrase, a profile's name and links, or a film, segment or comment in Movies: why, and an optional note. */
export function ReportContent({ kind, target, onDone }: { kind: ContentKind; target: string; onDone: () => void }) {
  const [reason, setReason] = useState(CONTENT_REASONS[0][0]);
  const [detail, setDetail] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);

  async function send() {
    if (previewFeedback) {
      setNote({ tone: "ok", text: "Local test complete. No report was sent." });
      return;
    }
    setBusy(true);
    setNote(null);
    try {
      const text = await reportContent(kind, target, reason, detail.trim() || null);
      setNote({ tone: "ok", text });
      setTimeout(onDone, 1400);
    } catch (e) {
      setNote({ tone: "bad", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="border border-line bg-menu-2 p-3 flex flex-col gap-2 text-small">
      <p className="microcap m-0">Report {CONTENT_LABEL[kind]}</p>
      <label className="flex flex-col gap-1">
        <span className="text-tiny text-ink-3">Why</span>
        <select value={reason} onChange={(e) => setReason(e.target.value)} className={inputClass}>
          {CONTENT_REASONS.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-tiny text-ink-3">Anything else (optional)</span>
        <textarea
          value={detail}
          onChange={(e) => setDetail(e.target.value)}
          rows={2}
          maxLength={500}
          className={`${inputClass} resize-y`}
        />
      </label>
      {previewFeedback && (
        <p className="m-0 text-small text-ink-2">Local preview only. Use the live site to contact moderators.</p>
      )}
      <div className="flex gap-2">
        <button type="button" onClick={send} disabled={busy} className={miniBtn}>
          {busy ? "Sending…" : previewFeedback ? "Test report" : "Send report"}
        </button>
        <button type="button" onClick={onDone} className={miniBtn}>
          Cancel
        </button>
      </div>
      {note && <Notice tone={note.tone}>{note.text}</Notice>}
    </div>
  );
}
