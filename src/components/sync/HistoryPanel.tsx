"use client";

import { useCalc } from "@/components/calc/store";
import { miniBtn } from "@/components/form-styles";
import { historySync, useHistorySync } from "@/components/community/history-sync";
import { Confirm } from "@/components/community/ui";
import { Panel } from "@/components/community/Panel";

/** The calculator's history, saved to the account and shared with every device: its state and its three controls, in one card. */
export function HistoryPanel() {
  const sync = useHistorySync();
  const s = useCalc();
  const working = sync.status === "saving" || sync.status === "loading";
  const dot = sync.status === "synced" ? "bg-primary shadow-glow" : working ? "bg-warn-1 animate-pulse" : sync.status === "off" ? "bg-ink-4" : "bg-danger-text";

  return (
    <Panel
      id="history"
      label="History sync"
      action={
        sync.lastAt ? <span className="num text-micro text-ink-4">last {new Date(sync.lastAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</span> : undefined
      }
    >
      <p className="m-0 flex items-center gap-2 text-small text-ink-1">
        <span aria-hidden="true" className={`inline-block w-[8px] h-[8px] rounded-full ${dot}`} />
        {sync.message || "Not syncing"}
      </p>
      <dl className="m-0 grid grid-cols-2 gap-2">
        <div className="surface-tile px-3 py-2">
          <dt className="microcap">In the calculator</dt>
          <dd className="m-0 num text-value text-ink-1">{s.history.length}</dd>
        </div>
        <div className="surface-tile px-3 py-2">
          <dt className="microcap">Saved to you</dt>
          <dd className="m-0 num text-value text-ink-1">{sync.savedCount ?? "–"}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <label className="inline-flex items-center gap-[0.5em] text-small text-ink-2 cursor-pointer">
          <input type="checkbox" checked={sync.auto} onChange={(e) => historySync.setAuto(e.target.checked)} className="accent-primary" />
          Automatic
        </label>
        <button type="button" onClick={() => void historySync.now()} disabled={working} className={miniBtn}>
          Sync now
        </button>
        <Confirm label="Clear saved copy" confirm="Clear the saved copy?" danger onConfirm={() => historySync.clearSaved()} />
      </div>
      <p className="m-0 text-tiny text-ink-4 leading-[1.4]">Your history follows your account: the same phrases on every device. Signing in merges, never replaces. Up to 2,000 phrases.</p>
    </Panel>
  );
}
