"use client";

import { useMemo } from "react";
import { PageHead } from "@/components/community/ui";
import { AstroStrip } from "@/components/astro/AstroStrip";
import { BirthCard } from "@/components/astro/BirthForm";
import { birthComplete, useBirthOf, type Birth } from "@/components/astro/birth-store";
import { akashicReport, careerReport, compatibilityReport, loveReport, yearAhead } from "@/lib/reports/builders";
import type { Report } from "@/lib/reports/common";
import { ReportView } from "./ReportView";

export type ReportKind = "year-ahead" | "love-and-friendship" | "career-and-business" | "compatibility" | "akashic-records";

const META: Record<ReportKind, { title: string; blurb: string; build: (a: Birth, b: Birth, today: Date) => Report | null }> = {
  "year-ahead": { title: "Year ahead", blurb: "The twelve months from today: your personal year and months, the solar return, and the slow planets' aspects to your chart.", build: (a, _b, t) => yearAhead(a, t) },
  "love-and-friendship": { title: "Love and friendship", blurb: "How you love and who you draw: Venus, Mars and the Moon, the houses of partners and play, the soul urge, and the year's transits to Venus.", build: (a, _b, t) => loveReport(a, t) },
  "career-and-business": { title: "Career and business", blurb: "Your public face and your way of working: the Midheaven, Saturn, Mars, the houses of money and work, the expression number, and the year ahead at work.", build: (a, _b, t) => careerReport(a, t) },
  compatibility: { title: "Compatibility", blurb: "Two charts side by side: elements, synastry aspects, life paths and what each of you brings.", build: (a, b, t) => compatibilityReport(a, b, t) },
  "akashic-records": { title: "Akashic Records", blurb: "The soul's record as the chart and the name keep it: the nodes, Saturn's lesson, the karmic lessons in the name, and the planets that work inwardly.", build: (a, _b, t) => akashicReport(a, t) },
};

/**
 * The chart reports, side by side under the astrology strip (Akashic Records
 * reads the soul, not the chart, and stays apart). Compatibility is a tab of
 * Astrology of its own now (CompatView), reading two people from People.
 */
/** The reports under the astrology strip (Love and Career are topics on Chart › Reading now; the Akashic Records page is its own). */
const CHART_REPORTS: ReportKind[] = ["year-ahead", "love-and-friendship", "career-and-business", "akashic-records"];

export function ReportPage({ kind }: { kind: ReportKind }) {
  const a = useBirthOf("self");
  const today = useMemo(() => new Date(), []);
  const m = META[kind];
  const ready = birthComplete(a);
  const report = useMemo(() => (ready ? m.build(a, a, today) : null), [ready, m, a, today]);
  return (
    <div className="flex flex-col gap-4 max-w-[980px]">
      {CHART_REPORTS.includes(kind) && (
        <div className="print:hidden flex flex-col gap-2">
          <AstroStrip />
        </div>
      )}
      <PageHead kicker={kind === "year-ahead" ? "Astrology" : "Reports"} title={m.title}>
        <p className="m-0 text-small text-ink-3 max-w-[34em]">{m.blurb}</p>
      </PageHead>
      <div className="print:hidden flex flex-col gap-3">
        <BirthCard who="self" />
      </div>
      {!report ? <p className="m-0 text-small text-ink-3">Enter a date of birth to write the report.</p> : <ReportView report={report} />}
      <p className="m-0 text-micro text-ink-4 print:hidden">A reading, not a prediction: what you do with it is yours.</p>
    </div>
  );
}
