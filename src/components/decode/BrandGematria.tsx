"use client";

import { useMemo, useState } from "react";
import { dateNumbers, nameNumbers, reduce } from "@/lib/numerology/core";
import { PageHead } from "@/components/community/ui";
import { fieldLabel, inputClass } from "@/components/form-styles";
import { brandGematriaReport } from "@/lib/reports/gematria";
import { Figure, Matches, NumberCard, Values, useEnabledCyphers } from "./shared";
import { SaveReading } from "./SaveReading";

const KEY = "cyphers.brand.v1";

function readSaved(): { name: string; tagline: string; founded: string } {
  if (typeof window === "undefined") return { name: "", tagline: "", founded: "" };
  try {
    return { name: "", tagline: "", founded: "", ...(JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as object) };
  } catch {
    return { name: "", tagline: "", founded: "" };
  }
}

/** A brand read as numbers: its name, its line, its founding date, and the dates ahead that carry its number. */
export function BrandGematria() {
  const [v, setV] = useState(readSaved);
  const set = (patch: Partial<typeof v>) => {
    const next = { ...v, ...patch };
    setV(next);
    try {
      window.localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // fine
    }
  };
  const today = useMemo(() => new Date(), []);
  const nn = useMemo(() => (v.name.trim() ? nameNumbers(v.name) : null), [v.name]);
  const tl = useMemo(() => (v.tagline.trim() ? nameNumbers(v.tagline) : null), [v.tagline]);
  const dn = useMemo(() => dateNumbers(v.founded, today), [v.founded, today]);
  const brandNumber = nn ? (dn ? reduce(nn.expression + dn.lifePath) : nn.expression) : null;
  const { cyphers, mode } = useEnabledCyphers();

  // the next 90 days whose universal day number equals the brand number: launch days
  const launchDays = useMemo(() => {
    if (brandNumber === null) return [];
    const out: string[] = [];
    const d = new Date(today);
    for (let i = 0; i < 90 && out.length < 8; i++) {
      d.setDate(d.getDate() + 1);
      const u = reduce(reduce(d.getFullYear()) + reduce(d.getMonth() + 1) + reduce(d.getDate()));
      if (u === brandNumber || reduce(u, true) === reduce(brandNumber, true)) out.push(d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }));
    }
    return out;
  }, [brandNumber, today]);

  return (
    <div className="flex flex-col gap-4 max-w-[980px]">
      <PageHead kicker="Gematria" title="Brand gematria">
        <p className="m-0 text-small text-ink-3 max-w-[34em]">A name is a number before it is anything else. Read a brand, a project or a title: its core number, what the cyphers make of it, the phrases it rhymes with, and the days ahead that carry its number.</p>
      </PageHead>
      <form onSubmit={(e) => e.preventDefault()} className="border border-line bg-panel p-3 grid gap-3 desk:grid-cols-3 text-small">
        <label className="flex flex-col gap-1">
          <span className={fieldLabel}>Brand or project name</span>
          <input value={v.name} onChange={(e) => set({ name: e.target.value })} placeholder="Cyphers News" className={inputClass} />
        </label>
        <label className="flex flex-col gap-1">
          <span className={fieldLabel}>Tagline (optional)</span>
          <input value={v.tagline} onChange={(e) => set({ tagline: e.target.value })} placeholder="Decode your reality" className={inputClass} />
        </label>
        <label className="flex flex-col gap-1">
          <span className={fieldLabel}>Founded or launching (optional)</span>
          <input type="date" value={v.founded} onChange={(e) => set({ founded: e.target.value })} className={inputClass} />
        </label>
      </form>

      <section className="grid gap-3 desk:grid-cols-2">
        <NumberCard label="Brand number" n={brandNumber} framing={dn ? "Name and founding date together." : "From the name alone; add a date to anchor it."} />
        <NumberCard label="The promise" n={nn?.soulUrge ?? null} framing="The vowels: what it wants to give." />
        <NumberCard label="The face" n={nn?.personality ?? null} framing="The consonants: how it comes across." />
        <NumberCard label="The line" n={tl?.expression ?? null} framing="The tagline's own number." />
      </section>

      {nn && (
        <section className="flex flex-wrap gap-2">
          <Figure label="Expression" n={nn.expression} hint="name letters" />
          {dn && <Figure label="Founding path" n={dn.lifePath} hint="founding date" />}
          <Figure label="Hidden passion" n={nn.hiddenPassion} />
          <Figure label="Missing values" n={nn.karmicLessons.length ? nn.karmicLessons.join(" ") : "none"} />
          {launchDays.length > 0 && <Figure label={`Days carrying ${brandNumber}`} n={launchDays.slice(0, 4).join(" · ")} hint={launchDays.length > 4 ? `then ${launchDays.slice(4).join(", ")}` : "universal day number"} />}
        </section>
      )}

      {v.name.trim() && (
        <section className="flex flex-col gap-3">
          <p className="microcap m-0">The name in the cyphers</p>
          <Values text={v.name} />
          <Matches text={v.name} />
        </section>
      )}
      {v.tagline.trim() && (
        <section className="flex flex-col gap-3">
          <p className="microcap m-0">The tagline in the cyphers</p>
          <Values text={v.tagline} />
          <Matches text={v.tagline} limit={24} />
        </section>
      )}

      {nn && <SaveReading what="this brand's reading" make={() => brandGematriaReport({ name: v.name, tagline: v.tagline, founded: v.founded, launchDays, cyphers, mode, today })} />}
    </div>
  );
}
