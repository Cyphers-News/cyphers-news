"use client";
import { previewFeedback } from "@/lib/community/posts";

import { useState } from "react";
import { members } from "@/lib/community/api";
import { REPORT_ACTIONS, REPORT_REASONS } from "@/lib/community/types";
import { inputClass, miniBtn } from "@/components/form-styles";
import { Notice } from "./ui";

/** Report a member, with the message or forum post it is about attached when there is one. */
export function ReportForm({
  target,
  message,
  forumTopic,
  forumMessage,
  onDone,
}: {
  target: string;
  message?: string | null;
  forumTopic?: string | null;
  forumMessage?: string | null;
  onDone: () => void;
}) {
  const [reason, setReason] = useState(REPORT_REASONS[0][0]);
  const [action, setAction] = useState(REPORT_ACTIONS[0][0]);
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
      await members.report(target, reason, detail.trim() || null, {
        message: message ?? null,
        action,
        forumTopic: forumTopic ?? null,
        forumMessage: forumMessage ?? null,
      });
      setNote({ tone: "ok", text: "Reported. A moderator will look at it." });
      setTimeout(onDone, 1400);
    } catch (e) {
      setNote({ tone: "bad", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="border border-line bg-menu-2 p-3 flex flex-col gap-2 text-small">
      <p className="microcap m-0">Report</p>
      <label className="flex flex-col gap-1">
        <span className="text-tiny text-ink-3">Why</span>
        <select value={reason} onChange={(e) => setReason(e.target.value)} className={inputClass}>
          {REPORT_REASONS.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-tiny text-ink-3">What you would like done</span>
        <select value={action} onChange={(e) => setAction(e.target.value)} className={inputClass}>
          {REPORT_ACTIONS.map(([k, l]) => (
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
      <div className="flex gap-2">
        <button type="button" onClick={send} disabled={busy} className={miniBtn}>
          {busy ? "Sending…" : previewFeedback ? "Test report locally" : "Send report"}
        </button>
        <button type="button" onClick={onDone} className={miniBtn}>
          Cancel
        </button>
      </div>
      {note && <Notice tone={note.tone}>{note.text}</Notice>}
    </div>
  );
}
