"use client";

import Link from "next/link";
import { PageHead } from "@/components/community/ui";
import { useBirth, birthComplete } from "@/components/astro/birth-store";
import { useSaved } from "@/lib/reports/saved";

/** The assistant's room: what it will read, and that it is not switched on yet. */
export function AssistantView() {
  const b = useBirth();
  const reports = useSaved();
  const ready = [
    { ok: birthComplete(b), label: "Birth details", where: "/astrology" },
    { ok: !!b.name.trim(), label: "Full name", where: "/personal-gematria" },
    { ok: reports.length > 0, label: `Saved Reports (${reports.length})`, where: "/legacy/reports" },
  ];
  return (
    <div className="flex flex-col gap-4 max-w-[760px]">
      <PageHead kicker="Your material" title="Assistant">
        <p className="m-0 text-small text-ink-3 max-w-[34em]">A reader who knows your chart, your numbers and your saved reports, and answers questions about them in plain words.</p>
      </PageHead>
      <section className="border border-line bg-panel p-3 flex flex-col gap-2 text-small">
        <p className="microcap m-0">Not switched on yet</p>
        <p className="m-0 text-ink-2">The assistant opens once it has a home to run in. Like everything else here it will be free. Everything it reads is already here and stays in this browser until you choose to share it.</p>
        <ul className="m-0 p-0 list-none flex flex-col gap-1">
          {ready.map((r) => (
            <li key={r.label} className="flex items-center gap-2">
              <span className={`inline-block w-[0.6em] h-[0.6em] ${r.ok ? "bg-primary" : "bg-well border border-line-ctrl"}`} aria-hidden />
              <span className={r.ok ? "text-ink-1" : "text-ink-3"}>{r.label}</span>
              {!r.ok && (
                <Link href={r.where as never} className="text-tiny text-ink-4 hover:text-primary">
                  add
                </Link>
              )}
            </li>
          ))}
        </ul>
      </section>
      <form onSubmit={(e) => e.preventDefault()} className="flex gap-2">
        <input disabled placeholder="Ask about your chart, a number, a phrase…" className="flex-1 bg-well border border-line text-ink-4 text-small px-[0.8em] py-[0.5em] opacity-60" />
        <button type="button" disabled className="bg-btn border border-line text-ink-4 text-small px-[1em] opacity-60 cursor-not-allowed">
          Ask
        </button>
      </form>
    </div>
  );
}
