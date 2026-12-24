"use client";

import { useMemo, useState } from "react";
import { MEANING, PERSONAL_YEAR, dateNumbers, nameNumbers, reduce, type System } from "@/lib/numerology/core";
import { birth, useBirth } from "@/components/astro/birth-store";
import { useBirthSync } from "@/lib/legacy/birth-sync";
import { SyncLine } from "@/components/legacy/ui";
import { PageHead, Tabs } from "@/components/community/ui";
import { fieldLabel, inputClass } from "@/components/form-styles";
import { personalGematriaReport } from "@/lib/reports/gematria";
import { Figure, Matches, NumberCard, Values, useEnabledCyphers } from "./shared";
import { SaveReading } from "./SaveReading";

/** The numbers in a person: name and birth date read by numerology, and the name read by every cypher that is on. */
export function PersonalGematria() {
  const b = useBirth();
  const sync = useBirthSync();
  const [nowName, setNowName] = useState("");
  const [system, setSystem] = useState<System>("pythagorean");
  const name = b.name;
  const today = useMemo(() => new Date(), []);

  const nn = useMemo(() => (name.trim() ? nameNumbers(name, system) : null), [name, system]);
  const now = useMemo(() => (nowName.trim() ? nameNumbers(nowName, system) : null), [nowName, system]);
  const dn = useMemo(() => dateNumbers(b.date, today), [b.date, today]);
  const maturity = nn && dn ? reduce(nn.expression + dn.lifePath) : null;
  const { cyphers, mode } = useEnabledCyphers();

  return (
    <div className="flex flex-col gap-4 max-w-[980px]">
      <PageHead kicker="Gematria" title="Personal gematria">
        <p className="m-0 text-small text-ink-3 max-w-[34em]">Your name and your birth date, read as numbers: the core numbers of numerology, the cycles you are in, and what every cypher makes of your name.</p>
      </PageHead>

      <form onSubmit={(e) => e.preventDefault()} className="border border-line bg-panel p-3 grid gap-3 desk:grid-cols-3 text-small">
        <label className="flex flex-col gap-1">
          <span className={fieldLabel}>Full name at birth</span>
          <input value={name} onChange={(e) => birth.set({ name: e.target.value })} placeholder="As on the birth certificate" className={inputClass} />
        </label>
        <label className="flex flex-col gap-1">
          <span className={fieldLabel}>Name you use now (optional)</span>
          <input value={nowName} onChange={(e) => setNowName(e.target.value)} placeholder="If it differs" className={inputClass} />
        </label>
        <label className="flex flex-col gap-1">
          <span className={fieldLabel}>Date of birth</span>
          <input type="date" value={b.date} onChange={(e) => birth.set({ date: e.target.value })} className={inputClass} />
        </label>
        <div className="desk:col-span-3 flex items-center justify-between gap-3 text-tiny text-ink-4">
          <Tabs<System>
            label="Letter values"
            value={system}
            onChange={setSystem}
            items={[
              { key: "pythagorean", label: "Pythagorean" },
              { key: "chaldean", label: "Chaldean" },
            ]}
          />
          <span>
            Shared with the astrology pages. <SyncLine state={sync} offText="Kept in this browser." />
          </span>
        </div>
      </form>

      <section className="grid gap-3 desk:grid-cols-2">
        <NumberCard label="Life path" n={dn?.lifePath ?? null} framing="The road, from the birth date." />
        <NumberCard label="Expression" n={nn?.expression ?? null} framing="The talents, from the whole name." />
        <NumberCard label="Soul urge" n={nn?.soulUrge ?? null} framing="The want, from the vowels." />
        <NumberCard label="Personality" n={nn?.personality ?? null} framing="The face shown, from the consonants." />
      </section>

      {(dn || nn) && (
        <section className="flex flex-wrap gap-2">
          <Figure label="Birthday" n={dn?.birthday ?? null} hint="the day itself" />
          <Figure label="Maturity" n={maturity} hint="life path + expression" />
          <Figure label="Hidden passion" n={nn?.hiddenPassion ?? null} hint="most frequent letter value" />
          <Figure label="Karmic lessons" n={nn ? (nn.karmicLessons.length ? nn.karmicLessons.join(" ") : "none") : null} hint="values missing from the name" />
          <Figure label="Letters" n={nn?.letters ?? null} />
          {now && <Figure label="Name now · expression" n={now.expression} hint={`soul ${now.soulUrge} · face ${now.personality}`} />}
        </section>
      )}

      {dn && (
        <section className="grid gap-4 desk:grid-cols-2">
          <div className="border border-line bg-panel p-3">
            <p className="microcap m-0 mb-2">Where you are now</p>
            <dl className="m-0 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-small">
              <dt className="text-ink-3">Personal year</dt>
              <dd className="m-0 text-ink-1">
                <b className="font-mono">{dn.personalYear}</b> · {PERSONAL_YEAR[dn.personalYear]}
              </dd>
              <dt className="text-ink-3">Personal month</dt>
              <dd className="m-0 text-ink-1">
                <b className="font-mono">{dn.personalMonth}</b> · {MEANING[dn.personalMonth]?.title}
              </dd>
              <dt className="text-ink-3">Personal day</dt>
              <dd className="m-0 text-ink-1">
                <b className="font-mono">{dn.personalDay}</b> · {MEANING[dn.personalDay]?.title}
              </dd>
              <dt className="text-ink-3">Universal year</dt>
              <dd className="m-0 text-ink-1 font-mono">{dn.universalYear}</dd>
            </dl>
            <p className="m-0 mt-2 text-micro text-ink-4">The personal year turns on your birthday, not on 1 January.</p>
          </div>
          <div className="border border-line bg-panel p-3">
            <p className="microcap m-0 mb-2">Pinnacles and challenges</p>
            <table className="border-collapse text-small w-full">
              <thead>
                <tr className="text-tiny text-ink-3">
                  <th className="text-left font-medium pb-1">Period</th>
                  <th className="text-left font-medium pb-1">Ages</th>
                  <th className="text-right font-medium pb-1">Pinnacle</th>
                  <th className="text-right font-medium pb-1">Challenge</th>
                </tr>
              </thead>
              <tbody>
                {dn.pinnacles.map((p, i) => {
                  const [a1, a2, a3] = dn.pinnacleAges;
                  const ages = i === 0 ? `to ${a1}` : i === 1 ? `${a1 + 1}–${a2}` : i === 2 ? `${a2 + 1}–${a3}` : `from ${a3 + 1}`;
                  return (
                    <tr key={i} className="border-t border-line">
                      <td className="py-1 text-ink-2">{["First", "Second", "Third", "Fourth"][i]}</td>
                      <td className="py-1 text-ink-3">{ages}</td>
                      <td className="py-1 text-right font-mono text-ink-1">
                        {p} <span className="text-tiny text-ink-4 font-sans">{MEANING[p]?.title}</span>
                      </td>
                      <td className="py-1 text-right font-mono text-ink-1">{dn.challenges[i]}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {name.trim() && (
        <section className="flex flex-col gap-3">
          <p className="microcap m-0">Your name in the cyphers</p>
          <Values text={name} />
          <Matches text={name} />
        </section>
      )}

      {(dn || nn) && <SaveReading what="your numbers" make={() => personalGematriaReport({ name, nowName, date: b.date, system, cyphers, mode, today })} />}
    </div>
  );
}
