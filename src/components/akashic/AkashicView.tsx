"use client";

import { useMemo, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Tabs } from "@/components/community/ui";
import { AstroStrip } from "@/components/astro/AstroStrip";
import { BirthCard } from "@/components/astro/BirthForm";
import { birthComplete, useBirthOf, useHydrated } from "@/components/astro/birth-store";
import { ReportView } from "@/components/reports/ReportView";
import { akashicReport } from "@/lib/reports/builders";
import { PastLives } from "./PastLives";
import { SoulProfile } from "./SoulProfile";

type Tab = "energy" | "lives" | "chart";

/**
 * The Akashic Records: your soul energy profile (kept in your own words from
 * your Records work or a reading), the past lives you sense on Earth's
 * timeline, and the older reading the chart and the name give. They are
 * Legacy's main page now (`bare`: under Legacy's own head, without the
 * astrology strip); /akashic-records forwards there.
 */
export function AkashicView({ bare = false }: { bare?: boolean }) {
  // ?tab=lives or ?tab=chart opens on that tab; read the same way on the server and in the browser
  // (Next keeps the page alive between visits, so a later link with a new ?tab= still moves it)
  const askedRaw = useSearchParams().get("tab");
  const asked: Tab = askedRaw === "lives" || askedRaw === "chart" ? askedRaw : "energy";
  const [tab, setTab] = useState<Tab>(asked);
  const [seen, setSeen] = useState(asked);
  // only while this page is the one showing: a hidden kept-alive copy sees other pages' addresses
  // too, and switching tabs there would unmount Past lives and lose a half-typed life
  const path = usePathname();
  const [home] = useState(path);
  if (path === home && asked !== seen) {
    setSeen(asked);
    setTab(asked);
  }
  const ready = useHydrated();
  const pick = (t: Tab) => {
    setTab(t);
    const url = new URL(window.location.href);
    if (t === "energy") url.searchParams.delete("tab");
    else url.searchParams.set("tab", t);
    // null state: Next folds this into its router, so useSearchParams sees the change
    window.history.replaceState(null, "", url);
  };
  const tabs = (
    <Tabs
      label="Akashic Records"
      value={tab}
      onChange={pick}
      items={[
        { key: "energy", label: "Soul energy", tint: "#9cc8ff" },
        { key: "lives", label: "Past lives", tint: "#ffd447" },
        { key: "chart", label: "From your chart", tint: "#a2ff57" },
      ]}
    />
  );
  return (
    <div className="flex flex-col gap-4 max-w-[1180px]">
      <div className="print:hidden">
        {bare ? (
          <div className="flex flex-wrap items-end justify-between gap-3 pt-2 border-t border-[rgba(255,255,255,0.07)]">
            <h2 className="m-0 font-display font-normal text-[clamp(1.9rem,3.2vw,2.6rem)] leading-none tracking-[0.03em] text-[#9cc8ff] [text-shadow:0_0_22px_rgba(156,200,255,0.35)]">Akashic Records</h2>
            {tabs}
          </div>
        ) : (
          <AstroStrip kicker="Akashic Records" title="Your soul's record">
            {tabs}
          </AstroStrip>
        )}
      </div>
      {!ready ? <span aria-hidden="true" className="block h-64 rounded-[24px] bg-[rgba(255,255,255,0.05)] animate-pulse" /> : tab === "energy" ? <SoulProfile /> : tab === "lives" ? <PastLives /> : <FromChart />}
    </div>
  );
}

/** The chart and the name read for the soul: the nodes, Saturn's lesson, the karmic lessons. */
function FromChart() {
  const b = useBirthOf("self");
  const today = useMemo(() => new Date(), []);
  const report = useMemo(() => (birthComplete(b) ? akashicReport(b, today) : null), [b, today]);
  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 text-small text-ink-3 max-w-[44em]">An astrology and numerology reading, not a Records reading: the nodes, Saturn&apos;s lesson, the karmic lessons in your name and the planets that work inwardly. Save keeps it in Legacy › Reports.</p>
      <div className="print:hidden">
        <BirthCard who="self" />
      </div>
      {report ? <ReportView report={report} /> : <p className="m-0 text-small text-ink-3">Enter a date of birth to write it.</p>}
    </div>
  );
}
