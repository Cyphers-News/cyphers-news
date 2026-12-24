"use client";

import Link from "next/link";
import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import type { HouseSystem } from "@/lib/astro/chart";
import { ReportView } from "@/components/reports/ReportView";
import { useSession } from "@/components/session-store";
import { TOPICS, isTopic, topicReport, type TopicId } from "@/lib/reports/topics";
import type { Birth } from "./birth-store";

/**
 * Chart › Reading, one topic at a time: the whole chart (what was there
 * before), or love, friendship, career, money, home, creativity or purpose,
 * for whoever's chart is showing. A topic reading is a report with Save,
 * and saving files it under that person in Reports. The topic is kept in the
 * address (?topic=money) so a link or a reload lands on it.
 */
export function TopicReadings({ b, sidereal, houses, unnamed, children }: { b: Birth; sidereal: boolean; houses: HouseSystem; unnamed: string; children: ReactNode }) {
  // the address picks the topic (a link, the old Love and Career pages, a reload); a pick
  // writes it back. Read on the server and in the browser alike, and followed when it changes
  // (Next keeps this page alive between visits, so a new link must still move the topic)
  const askedRaw = useSearchParams().get("topic");
  const asked: TopicId | null = isTopic(askedRaw) ? askedRaw : null;
  const [topic, setTopic] = useState<TopicId | null>(asked);
  const [seen, setSeen] = useState(asked);
  // only while this page is the one showing: a hidden kept-alive copy sees other pages' addresses too
  const path = usePathname();
  const [home] = useState(path);
  if (path === home && asked !== seen) {
    setSeen(asked);
    setTopic(asked);
  }
  const session = useSession();
  // the reading changes with the person, the topic and the houses; "today" is read once per pick
  const report = useMemo(() => (topic ? topicReport(topic, b, new Date(), { houses, unnamed }) : null), [topic, b, houses, unnamed]);

  const pick = (t: TopicId | null) => {
    setTopic(t);
    const url = new URL(window.location.href);
    url.searchParams.set("view", "reading");
    if (t) url.searchParams.set("topic", t);
    else url.searchParams.delete("topic");
    // null state: Next folds this into its router, so the address and useSearchParams agree
    window.history.replaceState(null, "", url);
  };

  const named = b.name.trim();
  const who = named || unnamed;
  return (
    <div className="flex flex-col gap-4">
      <nav aria-label="Reading topics" className="-mx-1 overflow-x-auto [scrollbar-width:none] px-1 py-1">
        <ul className="m-0 p-0 list-none flex gap-2 desk:flex-wrap">
          <TopicPill on={topic === null} tint="#f6ffee" glyph="☉" label="Whole chart" line="Everything, sign by sign" onClick={() => pick(null)} />
          {TOPICS.map((t) => (
            <TopicPill key={t.id} on={topic === t.id} tint={t.tint} glyph={t.glyph} label={t.label} line={t.line} onClick={() => pick(t.id)} />
          ))}
        </ul>
      </nav>
      {topic === null ? (
        children
      ) : session.status === "loading" ? (
        <span aria-hidden="true" className="block h-48 rounded-[30px] bg-[rgba(255,255,255,0.05)] animate-pulse" />
      ) : session.status === "out" ? (
        <p className="m-0 rounded-[22px] border border-[rgba(255,255,255,0.12)] bg-[rgba(5,8,7,0.6)] p-4 text-small text-ink-2">
          Readings by topic are for members, like the other reports. <Link href={`/login?next=${encodeURIComponent(`/astrology?view=reading&topic=${topic}`)}`}>Log in</Link> or <Link href="/signup">join free</Link>.
        </p>
      ) : report ? (
        <>
          <p className="m-0 text-tiny text-ink-3">
            {TOPICS.find((t) => t.id === topic)!.label} for {who}. A reading in the astrological tradition, not a prediction{sidereal ? "; topic readings use the tropical zodiac" : ""}. Save files it under {who} in Reports{!named && unnamed !== "you" ? ": give this person a name to file it under them" : ""}.
          </p>
          <ReportView key={`${topic}-${b.name}-${b.date}-${houses}`} report={report} />
        </>
      ) : (
        <p className="m-0 text-small text-ink-3">Enter a date of birth for this reading.</p>
      )}
    </div>
  );
}

function TopicPill({ on, tint, glyph, label, line, onClick }: { on: boolean; tint: string; glyph: string; label: string; line: string; onClick: () => void }) {
  return (
    <li className="flex-none">
      <button
        type="button"
        onClick={onClick}
        aria-pressed={on}
        title={line}
        className={`group flex items-center gap-2 rounded-full border py-1.5 pl-1.5 pr-4 cursor-pointer transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-px ${on ? "" : "border-[rgba(255,255,255,0.1)] bg-[rgba(5,8,7,0.55)] hover:border-[rgba(255,255,255,0.22)]"}`}
        style={on ? ({ borderColor: tint, background: `radial-gradient(120% 160% at 0% 0%, ${tint}30, transparent 65%), rgba(5,8,7,0.75)`, boxShadow: `0 0 20px -8px ${tint}` } as CSSProperties) : undefined}
      >
        <span aria-hidden="true" className="grid place-items-center w-8 h-8 rounded-full border text-[16px] leading-none" style={{ color: tint, borderColor: `${tint}${on ? "aa" : "44"}`, background: `${tint}${on ? "24" : "0d"}`, textShadow: on ? `0 0 10px ${tint}` : undefined }}>
          {glyph}
        </span>
        <span className={`whitespace-nowrap text-small font-semibold ${on ? "" : "text-ink-2 group-hover:text-ink-1"}`} style={on ? { color: tint } : undefined}>
          {label}
        </span>
      </button>
    </li>
  );
}
