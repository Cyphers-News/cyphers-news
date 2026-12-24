"use client";

import Link from "next/link";
import { useMemo, type CSSProperties, type ReactNode } from "react";
import fx from "@/components/astro/astro.module.css";
import { glowMove } from "@/components/astro/Spotlight";
import { signOf } from "@/lib/astro/chart";
import { chartFor } from "@/lib/astro/from-birth";
import { regionOf, useAkashic, yearLabel } from "@/lib/akashic/store";
import { MEANING, dateNumbers, nameNumbers } from "@/lib/numerology/core";
import { kindMeta } from "@/lib/reports/library";
import { useSaved } from "@/lib/reports/saved";
import { BirthCard } from "@/components/astro/BirthForm";
import { birthComplete, useBirth, useHydrated, useZodiac } from "@/components/astro/birth-store";
import { PageHead } from "@/components/community/ui";
import { AkashicView } from "@/components/akashic/AkashicView";

/*
 * Legacy: the soul's record. At the top one strip puts every part of you side by side:
 * what you wrote of your soul and the lives you sense, the nodes (where the
 * soul has been and where it is heading), the numbers your birth and name
 * carry, the big three, the cards you kept and every reading you saved; each
 * card opens where it comes from. Under it, the Akashic Records themselves.
 * Every saved reading is on Legacy › Reports. Today's sky and the planner,
 * which used to open this page, live on Transits and the Calendar.
 */

type Card = { key: string; kicker: string; big: ReactNode; title: string; line: string; href: string; tint: string };

const trim = (s: string, max: number) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max).replace(/\s+\S*$/, "")}…` : t;
};
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function LegacyHub() {
  const b = useBirth();
  const zodiac = useZodiac();
  const ak = useAkashic();
  const kept = useSaved();
  const ready = useHydrated();
  const today = useMemo(() => new Date(), []);
  const complete = birthComplete(b);
  const natal = useMemo(() => (complete ? chartFor(b, zodiac) : null), [complete, b, zodiac]);
  const dn = useMemo(() => (complete ? dateNumbers(b.date, today) : null), [complete, b.date, today]);
  const nn = useMemo(() => (b.name.trim() ? nameNumbers(b.name) : null), [b.name]);

  const cards = useMemo<Card[]>(() => {
    const out: Card[] = [];
    const p = ak.profile;
    const gifts = p.gifts.filter(Boolean);
    out.push({
      key: "energy",
      kicker: "Soul energy",
      big: "✦",
      title: p.origin.trim() ? trim(p.origin, 60) : "Not written yet",
      line: gifts.length ? `Gifts: ${gifts.slice(0, 3).join(", ")}${gifts.length > 3 ? "…" : ""}` : "Your soul's origin, gifts and blocks, in your own words.",
      href: "/legacy#record",
      tint: "#9cc8ff",
    });
    const lives = [...ak.lives].sort((a, c) => a.from - c.from);
    out.push({
      key: "lives",
      kicker: "Past lives",
      big: lives.length,
      title: lives.length ? plural(lives.length, "life on the timeline", "lives on the timeline") : "None placed yet",
      line: lives.length
        ? `${yearLabel(lives[0].from)}${lives.length > 1 ? ` to ${yearLabel(lives[lives.length - 1].to)}` : ""} · ${[...new Set(lives.map((l) => regionOf(l.region).label))].slice(0, 2).join(", ")}`
        : "Place the lives you sense on Earth's timeline.",
      href: "/legacy?tab=lives#record",
      tint: "#ffd447",
    });
    const node = natal?.points.find((x) => x.body === "node");
    if (node) {
      const north = signOf(node.longitude);
      const south = signOf(node.longitude + 180);
      out.push({ key: "nodes", kicker: "Where the soul has been", big: south.glyph, title: `South Node in ${south.name}`, line: `Heading for the North Node in ${north.name}.`, href: "/legacy?tab=chart#record", tint: "#3ae1da" });
    }
    if (dn) out.push({ key: "path", kicker: "Life path", big: dn.lifePath, title: MEANING[dn.lifePath]?.title ?? "Your road", line: "The road this life walks, from the birth date.", href: "/personal-gematria", tint: "#a2ff57" });
    if (nn) out.push({ key: "urge", kicker: "Soul urge", big: nn.soulUrge, title: MEANING[nn.soulUrge]?.title ?? "What the soul wants", line: `What the soul wants, from the vowels of ${b.name.trim().split(/\s+/)[0]}.`, href: "/personal-gematria", tint: "#6dffb8" });
    if (natal) {
      const sun = natal.points[0].sign;
      const moon = natal.points[1].sign;
      const rising = natal.ascendant !== null ? signOf(natal.ascendant) : null;
      const moonWords = natal.moonRange ? "Moon unsure" : `${moon.name} Moon`;
      // sidereal (Vedic) charts lead with the rising sign, as the chart page does
      const vedic = zodiac === "sidereal" && rising;
      out.push({
        key: "three",
        kicker: `Big three\u00a0· ${zodiac}`,
        big: vedic ? `${rising.glyph}${sun.glyph}${moon.glyph}` : `${sun.glyph}${moon.glyph}${rising?.glyph ?? ""}`,
        title: vedic ? `${rising.name} rising, ${sun.name} Sun` : `${sun.name} Sun, ${moonWords}`,
        line: rising ? `${vedic ? moonWords : `${rising.name} rising`}. ${natal.phase.name} at birth.` : `${natal.phase.name} at birth. Add a birth time and place for the rising sign.`,
        href: "/astrology",
        tint: "#bfe6ff",
      });
    }
    const tarot = kept.filter((s) => s.kind === "tarot");
    out.push({
      key: "tarot",
      kicker: "Tarot",
      big: tarot.length,
      title: tarot.length ? trim(tarot[0].title, 48) : "No readings kept yet",
      line: tarot.length ? `${plural(tarot.length, "reading", "readings")} in Tarot reports.` : "Pull the cards and save the reading.",
      href: "/tarot?tab=reports",
      tint: "#ffd65c",
    });
    const kinds = [...new Set(kept.map((s) => kindMeta(s.kind).label))];
    out.push({
      key: "reports",
      kicker: "Every report",
      big: kept.length,
      title: kept.length ? plural(kept.length, "reading kept", "readings kept") : "Nothing saved yet",
      line: kinds.length ? trim(kinds.join(", "), 70) : "Astrology, tarot, gematria and your soul record, all in one place.",
      href: "/legacy/reports",
      tint: "#ff8fc8",
    });
    return out;
  }, [ak, natal, dn, nn, b.name, zodiac, kept]);

  return (
    <div className="flex flex-col gap-4 desk:gap-5 max-w-[1180px]">
      <PageHead kicker="Legacy" title="Your soul through lifetimes">
        <p className="m-0 text-small text-ink-3 max-w-[38em]">One record of you: what you know of your soul and the lives before this one, beside what your numbers, your sky and your cards say. Every reading you saved is in Reports.</p>
      </PageHead>

      {!complete && <BirthCard title="Your birth details" />}

      {/* the combo: every part of the soul's record, side by side */}
      <section aria-label="Your soul through lifetimes" onPointerMove={glowMove}>
        {!ready ? (
          <div className="grid gap-2 desk:gap-3 grid-cols-2 desk:grid-cols-4" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="block h-28 rounded-[20px] bg-[rgba(255,255,255,0.05)] animate-pulse" />
            ))}
          </div>
        ) : (
          <ul className="m-0 p-0 list-none grid gap-2 desk:gap-3 grid-cols-2 desk:grid-cols-4" data-in="">
            {cards.map((c, i) => (
              <SoulCard key={c.key} c={c} i={i} />
            ))}
          </ul>
        )}
      </section>

      <div id="record" className="scroll-mt-24">
        <AkashicView bare />
      </div>

      {complete && (
        <div className="max-w-[760px]">
          <BirthCard title="Your birth details" />
        </div>
      )}
    </div>
  );
}

function SoulCard({ c, i }: { c: Card; i: number }) {
  return (
    <li className="flex">
      <Link href={c.href as never} data-glow className={`${fx.card} ${fx.deal} flex w-full flex-col gap-1.5 px-3 py-3 desk:px-4 desk:py-3.5 no-underline`} style={{ "--a": c.tint, "--b": c.tint, "--i": i } as CSSProperties}>
        <span className="flex items-start justify-between gap-2">
          <span className="min-w-0 text-micro uppercase tracking-[0.16em] font-semibold" style={{ color: c.tint }}>
            {c.kicker}
          </span>
          {/* a run of sign glyphs (the big three) is wider than one number, so it sits smaller */}
          <span className={`shrink-0 font-display leading-[0.8] tracking-[0.04em] ${typeof c.big === "string" && [...c.big].length > 1 ? "text-[1.2rem] desk:text-[1.6rem] pt-0.5" : "text-[1.9rem] desk:text-[2.3rem]"}`} style={{ color: c.tint, textShadow: `0 0 18px ${c.tint}66` }}>
            {c.big}
          </span>
        </span>
        <span className="text-small font-semibold text-ink-1 leading-snug">{c.title}</span>
        <span className="text-tiny text-ink-3 leading-snug">{c.line}</span>
      </Link>
    </li>
  );
}
