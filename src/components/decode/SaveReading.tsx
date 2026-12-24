"use client";

import Link from "next/link";
import { useState } from "react";
import type { Report } from "@/lib/reports/common";
import { saved } from "@/lib/reports/saved";

/**
 * Keeps a gematria reading: it lands in Gematria › Reports (and in Legacy's
 * Reports, with everything else). Made only when pressed, so the reading is
 * the one on the page at that moment.
 */
export function SaveReading({ make, what }: { make: () => Report | null; what: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={() => {
          const r = make();
          if (!r) return;
          saved.add(r);
          setDone(true);
        }}
        className="rounded-full border-0 px-4 py-[8px] text-tiny font-bold uppercase tracking-[0.1em] text-[#06100a] bg-primary cursor-pointer shadow-glow-button hover:-translate-y-px transition-transform"
      >
        ◆ Save this reading
      </button>
      {done ? (
        <span className="text-tiny text-ok-text" role="status">
          Saved ✓{" "}
          <Link href="/gematria/reports" className="text-ok-text! underline underline-offset-4">
            Open Gematria reports →
          </Link>
        </span>
      ) : (
        <span className="text-tiny text-ink-4">Keeps {what} in Gematria › Reports.</span>
      )}
    </div>
  );
}
