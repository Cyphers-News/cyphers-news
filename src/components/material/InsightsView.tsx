"use client";

import Link from "next/link";
import { useMemo } from "react";
import { aspectsBetween, phaseName, signOf } from "@/lib/astro/chart";
import { BODY_LABEL, phaseAngle, positions } from "@/lib/astro/ephemeris";
import { chartFor } from "@/lib/astro/from-birth";
import { MEANING, dateNumbers, reduce } from "@/lib/numerology/core";
import { SPREADS, draw } from "@/lib/tarot/deck";
import { useSaved } from "@/lib/reports/saved";
import { birthComplete, useBirth } from "@/components/astro/birth-store";
import { CardFace } from "@/components/tarot/CardFace";
import { Matches } from "@/components/decode/shared";
import { PageHead } from "@/components/community/ui";
import { ordinal } from "@/lib/reports/common";

/** Today, in your numbers: the sky, the day, the card, and what the database makes of the date. */
export function InsightsView() {
  const b = useBirth();
  const now = useMemo(() => new Date(), []);
  const iso = now.toISOString().slice(0, 10);
  const sky = useMemo(() => positions(now), [now]);
  const sun = sky.find((p) => p.body === "sun")!, moon = sky.find((p) => p.body === "moon")!;
  const phase = phaseName(phaseAngle(sun.longitude, moon.longitude));
  const natal = useMemo(() => (birthComplete(b) ? chartFor(b) : null), [b]);
  const dn = useMemo(() => (b.date ? dateNumbers(b.date, now) : null), [b.date, now]);
  const hits = useMemo(() => (natal ? aspectsBetween(sky, natal.points, 0.5).filter((a) => a.type.tone !== "minor").slice(0, 6) : []), [natal, sky]);
  const universal = reduce(reduce(now.getFullYear()) + reduce(now.getMonth() + 1) + reduce(now.getDate()));
  const card = useMemo(() => draw(SPREADS[0], `${b.name.trim().toLowerCase()}|${iso}|day`, false)[0], [b.name, iso]);
  const reports = useSaved();
  const dateWords = now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  const retro = sky.filter((p) => p.retrograde && p.body !== "node" && p.body !== "sun" && p.body !== "moon");

  return (
    <div className="flex flex-col gap-4 max-w-[980px]">
      <PageHead kicker="Legacy" title="Insights">
        <p className="m-0 text-small text-ink-3 max-w-[34em]">{dateWords}, in your numbers. The sky as it is, the day’s number, the card, and the transits touching your chart.</p>
      </PageHead>

      <section className="grid gap-3 desk:grid-cols-4">
        <Tile label="Sun today" value={`${signOf(sun.longitude).glyph} ${signOf(sun.longitude).name}`} hint={`${ordinal(Math.floor(sun.longitude % 30) + 1)} degree`} />
        <Tile label="Moon today" value={`${signOf(moon.longitude).glyph} ${signOf(moon.longitude).name}`} hint={phase} />
        <Tile label="Universal day" value={String(universal)} hint={MEANING[universal]?.title} />
        {dn ? <Tile label="Your personal day" value={String(dn.personalDay)} hint={`${MEANING[dn.personalDay]?.title} · year ${dn.personalYear}, month ${dn.personalMonth}`} /> : <Tile label="Your personal day" value="–" hint="add a date of birth" link="/personal-gematria" />}
      </section>

      <section className="grid gap-4 desk:grid-cols-[200px_1fr] items-start">
        <div className="border border-line bg-panel p-3 flex flex-col items-center gap-2">
          <p className="microcap m-0 self-start">Card of the day</p>
          <CardFace card={card.card} width={120} />
          <p className="m-0 text-small text-ink-1 text-center">{card.card.name}</p>
          <p className="m-0 text-tiny text-ink-3 text-center">{card.card.upright.join(" · ")}</p>
          <Link href="/tarot" className="text-tiny text-ink-4 hover:text-primary">
            Full reading
          </Link>
        </div>
        <div className="flex flex-col gap-4">
          <div className="border border-line bg-panel p-3">
            <p className="microcap m-0 mb-2">Transits to your chart today</p>
            {!natal ? (
              <p className="m-0 text-small text-ink-3">
                <Link href="/astrology" className="text-ink-2 hover:text-primary">
                  Enter your birth details
                </Link>{" "}
                to see what the sky is doing to your chart.
              </p>
            ) : hits.length === 0 ? (
              <p className="m-0 text-small text-ink-3">Nothing within tight orb today. A quiet sky.</p>
            ) : (
              <ul className="m-0 p-0 list-none text-small text-ink-2 flex flex-col gap-1">
                {hits.map((a, i) => (
                  <li key={i} className="flex gap-2">
                    <span className={`inline-block w-[1.3em] ${a.type.tone === "hard" ? "text-danger-text" : a.type.tone === "soft" ? "text-ok-text" : "text-ink-2"}`}>{a.type.glyph}</span>
                    {BODY_LABEL[a.a]} {a.type.name.toLowerCase()} your {BODY_LABEL[a.b]} <span className="font-mono text-tiny text-ink-4">{a.orb.toFixed(1)}°</span>
                  </li>
                ))}
              </ul>
            )}
            {retro.length > 0 && <p className="m-0 mt-2 text-tiny text-ink-4">Retrograde now: {retro.map((p) => BODY_LABEL[p.body]).join(", ")}.</p>}
            {natal && (
              <p className="m-0 mt-2 text-tiny text-ink-4">
                <Link href="/transits" className="hover:text-primary">
                  All transits
                </Link>
              </p>
            )}
          </div>
          <div className="border border-line bg-panel p-3">
            <p className="microcap m-0 mb-2">Today’s date in the database</p>
            <Matches text={dateWords.replace(/,/g, "")} limit={18} />
          </div>
        </div>
      </section>

      <section className="border border-line bg-panel p-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-small">
        <p className="microcap m-0">Your material</p>
        <span className="text-ink-2">
          {reports.length} saved {reports.length === 1 ? "report" : "reports"}
          {reports[0] ? `, last: ${reports[0].title}` : ""}
        </span>
        <Link href="/legacy/reports" className="text-ink-3 hover:text-primary ml-auto">
          Saved Reports
        </Link>
      </section>
    </div>
  );
}

function Tile({ label, value, hint, link }: { label: string; value: string; hint?: string; link?: string }) {
  const body = (
    <>
      <p className="microcap m-0">{label}</p>
      <p className="m-0 text-value text-ink-1 leading-tight">{value}</p>
      {hint && <p className="m-0 text-micro text-ink-4">{hint}</p>}
    </>
  );
  return link ? (
    <Link href={link as never} className="border border-line bg-panel px-3 py-2 block no-underline hover:border-line-ctrl">
      {body}
    </Link>
  ) : (
    <div className="border border-line bg-panel px-3 py-2">{body}</div>
  );
}
