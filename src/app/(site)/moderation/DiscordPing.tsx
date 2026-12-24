"use client";

import { useState } from "react";
import { hintClass, miniBtn } from "@/components/form-styles";

/**
 * The Reports section's line about Discord pings: whether the webhook is
 * set on the host, and a button that sends one test message to it.
 */
export function DiscordPing({ ready }: { ready: boolean }) {
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);

  async function test() {
    setBusy(true);
    setSaid(null);
    try {
      const res = await fetch("/api/admin/report-ping-test", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      setSaid(res.ok ? { ok: true, text: "Sent. Check your Discord channel." } : { ok: false, text: body.error ?? "That didn't work." });
    } catch {
      setSaid({ ok: false, text: "The site could not be reached." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <span className={hintClass}>
        {ready
          ? "🔔 New reports and held pictures ping your Discord (no pictures or names, just what and why)."
          : "🔕 Discord pings are off: set DISCORD_REPORTS_WEBHOOK on Vercel to a Discord webhook link, then redeploy."}
      </span>
      {ready && (
        <button type="button" className={miniBtn} onClick={test} disabled={busy}>
          {busy ? "Sending…" : "Send a test ping"}
        </button>
      )}
      {said && (
        <span role="status" className={`text-tiny ${said.ok ? "text-ok-text" : "text-danger-text"}`}>
          {said.text}
        </span>
      )}
    </div>
  );
}
