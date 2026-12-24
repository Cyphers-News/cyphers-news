"use client";

import { useMemo, useState, type CSSProperties } from "react";
import fx from "@/components/astro/astro.module.css";
import { glowMove } from "@/components/astro/Spotlight";
import { saved, reportText } from "@/lib/reports/saved";
import { kindMeta, savedDay } from "@/lib/reports/library";
import { markOf, skySeed, tintOf } from "@/lib/reports/look";
import type { Report, Section } from "@/lib/reports/common";
import { Confirm } from "@/components/community/ui";
import { SkyArt } from "./ReportCover";
import { ReportShare } from "./ReportShare";

/** A kept reading opened from the library: when it was saved, its text exactly as saved, and the ways to take it away or let it go. */
export type SavedActions = { savedOn: string; text: string; onDownload: () => void; onRemove: () => void };

/** A report on the page: title, sections, and the ways to keep it (or, opened from the library, to download or remove it). */
export function ReportView({ report, kept }: { report: Report; kept?: SavedActions }) {
  const [note, setNote] = useState<string | null>(null);
  function flash(s: string) {
    setNote(s);
    window.setTimeout(() => setNote(null), 2500);
  }
  const [lead, ...rest] = report.sections;
  const theme = kindMeta(report.kind);
  // the picture carries the day it was kept, or today for a reading not kept yet
  const [picture, setPicture] = useState(false);
  const pictureInput = useMemo(() => ({ report, day: kept?.savedOn || savedDay(new Date().toISOString()) }), [report, kept?.savedOn]);
  return (
    <article className="flex flex-col gap-5 report" style={{ "--rc": theme.c } as CSSProperties}>
      {/* the hero: the title big and lit in the report's own colour, the ways to keep it as pills */}
      <header
        className="relative isolate overflow-hidden rounded-[30px] rounded-bl-[8px] border px-5 py-6 desk:px-8 desk:py-8 shadow-[0_30px_70px_-34px_rgba(0,0,0,0.95)] print:rounded-none print:border-0 print:!bg-none print:p-0 print:shadow-none"
        style={{ borderColor: `${theme.c}44`, background: `radial-gradient(120% 120% at 0% 0%, ${theme.c}2a, transparent 55%), linear-gradient(165deg,#0e1912,#040705)` }}
      >
        <span aria-hidden="true" className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full blur-xl print:hidden" style={{ background: `radial-gradient(closest-side, ${theme.c}55, transparent)` }} />
        {/* the reading's own sky, the one on its cover in the library and on its picture, under the words */}
        <SkyArt seed={skySeed(report.kind, report.title)} c={theme.c} side className="opacity-80 print:hidden" />
        <span aria-hidden="true" className="pointer-events-none absolute right-5 bottom-1 font-display text-[7rem] leading-none opacity-[0.16] print:hidden" style={{ color: theme.c, textShadow: `0 0 40px ${theme.c}` }}>
          {theme.g}
        </span>
        <p className="m-0 text-micro uppercase tracking-[0.22em]" style={{ color: theme.c }}>
          {theme.g} {theme.label}
          {kept?.savedOn && <span className="text-ink-4"> · saved {kept.savedOn}</span>}
        </p>
        <h2 className="m-0 mt-2 font-display font-normal text-[clamp(2.2rem,5vw,3.6rem)] leading-[0.95] tracking-[0.02em] text-[#f6ffee] print:text-black print:[text-shadow:none]" style={{ textShadow: `0 0 30px ${theme.c}59` }}>
          {report.title}
        </h2>
        <p className="m-0 mt-2 text-small text-ink-2 print:text-black">{report.subtitle}</p>
        <div className="mt-5 flex flex-wrap items-center gap-2 print:hidden">
          {kept ? (
            <button
              type="button"
              className={PILL_MAIN}
              style={{ background: `linear-gradient(180deg, color-mix(in srgb, ${theme.c} 45%, white), ${theme.c})`, boxShadow: `0 0 18px -4px ${theme.c}` }}
              onClick={kept.onDownload}
            >
              ↓ Download .txt
            </button>
          ) : (
            <button
              type="button"
              className={PILL_MAIN}
              style={{ background: `linear-gradient(180deg, color-mix(in srgb, ${theme.c} 45%, white), ${theme.c})`, boxShadow: `0 0 18px -4px ${theme.c}` }}
              onClick={() => {
                saved.add(report);
                flash("Saved to Reports");
              }}
            >
              ◆ Save
            </button>
          )}
          <button
            type="button"
            className={PILL}
            onClick={() => {
              navigator.clipboard?.writeText(kept ? kept.text : reportText(report)).then(() => flash("Copied"), () => flash("Could not copy"));
            }}
          >
            Copy text
          </button>
          <button type="button" className={PILL} onClick={() => setPicture(true)}>
            <span aria-hidden="true">▣</span> PNG
          </button>
          {kept && <Confirm label="Remove" confirm="Remove this saved reading?" onConfirm={kept.onRemove} danger className={PILL} />}
          {note && (
            <span className="text-tiny text-ok-text" role="status">
              {note}
            </span>
          )}
        </div>
      </header>
      {picture && <ReportShare input={pictureInput} onClose={() => setPicture(false)} />}
      <div className="flex flex-col gap-4" data-in="" onPointerMove={glowMove}>
        {lead && <Block s={lead} lead tint={theme.c} accent={theme.c} i={0} />}
        <div className="grid gap-4 desk:grid-cols-2 items-start">
          {rest.map((s, i) => (
            <Block key={s.heading} s={s} tint={tintOf(s.heading, i)} accent={theme.c} i={i + 1} />
          ))}
        </div>
      </div>
    </article>
  );
}

const PILL = "rounded-full border border-[rgba(255,255,255,0.16)] bg-[rgba(5,8,7,0.55)] px-4 py-[7px] text-tiny font-medium text-ink-1 cursor-pointer hover:border-[var(--rc)] hover:-translate-y-px transition-transform";
const PILL_MAIN = "rounded-full border-0 px-4 py-[7px] text-tiny font-bold uppercase tracking-[0.1em] text-[#06100a] cursor-pointer hover:-translate-y-px transition-transform";


/** One section as a glass panel: the first one wide and lit (the headline), the rest in two columns. */
function Block({ s, lead = false, tint, accent, i }: { s: Section; lead?: boolean; tint: string; accent: string; i: number }) {
  return (
    <section
      data-glow
      className={`${fx.card} ${fx.calm} ${fx.deal} flex flex-col gap-3 p-4 desk:p-5 break-inside-avoid print:p-0`}
      style={{ "--a": accent, "--b": tint, "--i": i } as CSSProperties}
    >
      <span aria-hidden="true" className={`${fx.mark} print:hidden`} style={{ fontSize: lead ? "9rem" : undefined }}>
        {markOf(s.heading)}
      </span>
      <h3 className={`m-0 flex items-center gap-2.5 font-display font-normal leading-none tracking-[0.04em] text-[#f3fbec] print:text-black ${lead ? "text-[clamp(1.7rem,3vw,2.3rem)]" : "text-[clamp(1.35rem,2.2vw,1.75rem)]"}`}>
        <span aria-hidden="true" className="grid place-items-center shrink-0 w-8 h-8 rounded-full border font-sans text-[14px] print:hidden" style={{ color: tint, borderColor: `${tint}77`, background: `${tint}18`, textShadow: `0 0 10px ${tint}` }}>
          {markOf(s.heading).length > 1 ? <span className="text-[9px] tracking-[0.06em]">{markOf(s.heading)}</span> : markOf(s.heading)}
        </span>
        {s.heading}
      </h3>
      {s.paragraphs?.map((p, i) => (
        <p key={i} className={`m-0 leading-[1.6] whitespace-pre-line [overflow-wrap:anywhere] print:text-black ${lead && i === 0 ? "text-[15px] text-ink-1" : "text-small text-ink-2"}`}>
          {p}
        </p>
      ))}
      {s.table && (
        <div className="overflow-x-auto">
          <table className="border-collapse text-small w-full">
            <thead>
              <tr className="text-micro uppercase tracking-[0.12em] text-ink-4">
                {s.table.head.map((h, i) => (
                  <th key={i} className="text-left font-medium px-[0.6em] py-[0.4em] border-b" style={{ borderColor: `${tint}44` }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {s.table.rows.map((r, i) => (
                <tr key={i} className="hover:bg-[rgba(255,255,255,0.04)]">
                  {r.map((c, j) => (
                    <td key={j} className={`px-[0.6em] py-[0.45em] border-b border-[rgba(255,255,255,0.06)] ${j === 1 && s.table!.head[1] !== "" ? "font-mono" : "text-ink-2"} print:text-black`} style={j === 1 && s.table!.head[1] !== "" ? { color: tint, textShadow: `0 0 10px ${tint}66` } : undefined}>
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {s.bullets && s.bullets.length > 0 && (
        <ul className="m-0 p-0 list-none flex flex-col gap-1.5">
          {s.bullets.map((b, i) => (
            <li key={i} className="flex gap-2.5 text-small leading-snug text-ink-2 print:text-black">
              <span aria-hidden="true" className="mt-[0.35em] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: tint, boxShadow: `0 0 8px ${tint}` }} />
              <span>{b}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
