"use client";

import { previewFeedback } from "@/lib/community/posts";
import { useState } from "react";
import { inputClass, miniBtn } from "@/components/form-styles";
import { PICTURE_REASONS, reportPicture, type PictureKind } from "@/lib/community/picture-report";
import { Notice } from "./ui";

export interface ReportablePicture {
  kind: PictureKind;
  url: string;
  label: string;
  post?: string | null;
}

/** Report a member's picture: which one (when there is a choice), why, and an optional note. */
export function ReportPicture({
  target,
  pictures,
  onDone,
}: {
  target: string;
  pictures: ReportablePicture[];
  onDone: () => void;
}) {
  const [which, setWhich] = useState(0);
  const [reason, setReason] = useState(PICTURE_REASONS[0][0]);
  const [detail, setDetail] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const pic = pictures[which];

  async function send() {
    if (!pic) return;
    if (previewFeedback) {
      setNote({ tone: "ok", text: "Local test complete. No report was sent." });
      return;
    }
    setBusy(true);
    setNote(null);
    try {
      const text = await reportPicture(target, pic.kind, pic.url, reason, detail.trim() || null, pic.post ?? null);
      setNote({ tone: "ok", text });
      setTimeout(onDone, 1400);
    } catch (e) {
      setNote({ tone: "bad", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  if (!pic) return null;
  return (
    <div className="border border-line bg-menu-2 p-3 flex flex-col gap-2 text-small">
      <p className="microcap m-0">Report picture</p>
      {pictures.length > 1 && (
        <label className="flex flex-col gap-1">
          <span className="text-tiny text-ink-3">Which picture</span>
          <select value={which} onChange={(e) => setWhich(Number(e.target.value))} className={inputClass}>
            {pictures.map((p, i) => (
              <option key={p.url} value={i}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="flex flex-col gap-1">
        <span className="text-tiny text-ink-3">Why</span>
        <select value={reason} onChange={(e) => setReason(e.target.value)} className={inputClass}>
          {PICTURE_REASONS.map(([k, l]) => (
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
