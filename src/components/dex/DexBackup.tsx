"use client";

import { useRef, useState } from "react";
import { ListSyncNote } from "@/components/ListSyncNote";
import { useSession } from "@/components/session-store";
import { dexSync, logSync } from "@/lib/account-lists/lists";
import { useListSync } from "@/lib/account-lists/sync";
import { miniBtn } from "@/components/form-styles";
import { LOG_MAX, log, nowLocal } from "@/components/log/log-store";
import { dex } from "./dex-store";
import d from "./dex.module.css";

/** Hands a JSON file to the browser to save. */
function saveFile(json: string, name: string) {
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Where the sightings and the caught numbers are kept, in one line when both say the same
 * (saved to the account, or this browser only), and each its own line
 * otherwise, so a problem with either still shows.
 */
function KeptNote() {
  const { status } = useSession();
  const a = useListSync(logSync);
  const b = useListSync(dexSync);
  if (status === "loading") return null;
  if (status !== "in") return <ListSyncNote sync={logSync} thing="your numbers" />;
  if (a.status === "synced" && b.status === "synced") return <span>Saved to your account: you’ll find both on any device you log in on.</span>;
  return (
    <>
      <ListSyncNote sync={logSync} thing="your sightings" />
      <ListSyncNote sync={dexSync} thing="your caught numbers" />
    </>
  );
}

/**
 * The foot of My numbers: every way to keep a copy (the sightings out and in, the
 * caught numbers out) and where each list is kept, on one quiet line. These
 * were two boxes of their own, one in the Log's side column and one under
 * the cards; folded here, nothing gone.
 */
export function DexBackup() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState<string | null>(null);

  const flash = (text: string) => {
    setNote(text);
    window.setTimeout(() => setNote((n) => (n === text ? null : n)), 3000);
  };

  const importLog = async (file: File) => {
    try {
      const { added, skipped } = log.importJson(await file.text());
      flash(skipped ? `${added} came in, ${skipped} left out: your list is full (${LOG_MAX.toLocaleString()}).` : added === 1 ? "1 sighting came in." : `${added} sightings came in.`);
    } catch {
      flash("That file does not hold any sightings.");
    }
  };

  return (
    <footer className={d.backup} aria-label="Keep a copy">
      <span className="microcap">Keep a copy</span>
      <button type="button" className={miniBtn} onClick={() => saveFile(log.exportJson(), `my-sightings-${nowLocal().slice(0, 10)}.json`)} title={`Your sightings as a file. The list holds up to ${LOG_MAX.toLocaleString()}: save a copy now and then.`}>
        Save my sightings
      </button>
      <button type="button" className={miniBtn} onClick={() => fileRef.current?.click()} title="Bring in a file of sightings you saved before">
        Import sightings
      </button>
      <button type="button" className={miniBtn} onClick={() => saveFile(dex.exportJson(), "my-caught-numbers.json")} title="Your caught numbers as a file of your own">
        Save my caught numbers
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void importLog(f);
          e.target.value = "";
        }}
      />
      <span role="status" className="text-ink-2">
        {note}
      </span>
      <span className="basis-full flex flex-wrap gap-x-3 gap-y-1 text-ink-4">
        <KeptNote />
      </span>
    </footer>
  );
}
