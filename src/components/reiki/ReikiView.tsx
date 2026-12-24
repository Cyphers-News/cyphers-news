"use client";

import { useEffect, useMemo, useState } from "react";
import { CHAKRAS } from "@/lib/reiki/chakras";
import { nameNumbers } from "@/lib/numerology/core";
import { useBirth } from "@/components/astro/birth-store";
import { saved } from "@/lib/reports/saved";
import { PageHead } from "@/components/community/ui";
import { fieldLabel, inputClass, miniBtn, primaryBtn } from "@/components/form-styles";

/** The seven centres, your name laid across them, and a timed self-session. */
export function ReikiView() {
  const b = useBirth();
  const nn = useMemo(() => (b.name.trim() ? nameNumbers(b.name) : null), [b.name]);
  const max = nn ? Math.max(1, ...CHAKRAS.map((c) => nn.counts[c.n] ?? 0)) : 1;
  const strongest = nn ? [...CHAKRAS].sort((a, c) => (nn.counts[c.n] ?? 0) - (nn.counts[a.n] ?? 0))[0] : null;
  const quiet = nn ? CHAKRAS.filter((c) => !(nn.counts[c.n] ?? 0)) : [];
  const [pick, setPick] = useState<number | null>(null);
  const shown = CHAKRAS.find((c) => c.n === pick) ?? null;

  return (
    <div className="flex flex-col gap-4 max-w-[980px]">
      <PageHead kicker="Reports" title="Reiki">
        <p className="m-0 text-small text-ink-3 max-w-[34em]">The seven centres, what sits in each, and a guided self-session you can time. Your name’s letter values fall across the centres too; that is where it leans.</p>
      </PageHead>

      <section className="grid gap-4 desk:grid-cols-[1fr_320px] items-start">
        <ol className="m-0 p-0 list-none flex flex-col-reverse gap-1">
          {CHAKRAS.map((c) => {
            const n = nn?.counts[c.n] ?? 0;
            return (
              <li key={c.n}>
                <button type="button" onClick={() => setPick(pick === c.n ? null : c.n)} aria-pressed={pick === c.n} className={`w-full text-left bg-panel border px-3 py-2 cursor-pointer grid grid-cols-[1.6em_1fr_8em] items-center gap-3 ${pick === c.n ? "border-primary" : "border-line hover:border-line-ctrl"}`}>
                  <span className="inline-block w-[1.1em] h-[1.1em] rounded-full" style={{ background: c.colour }} aria-hidden />
                  <span>
                    <span className="text-small text-ink-1">
                      {c.n}. {c.name} <span className="text-ink-4 text-tiny">{c.sanskrit}</span>
                    </span>
                    <span className="block text-tiny text-ink-3">
                      {c.theme} · {c.element} · {c.planet}
                    </span>
                  </span>
                  {nn && (
                    <span className="flex items-center gap-2 text-tiny text-ink-3 font-mono">
                      <span className="h-[4px] bg-well flex-1">
                        <span className="block h-full" style={{ width: `${(100 * n) / max}%`, background: c.colour }} />
                      </span>
                      {n}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ol>
        <aside className="border border-line bg-panel p-3 text-small flex flex-col gap-2">
          {shown ? (
            <>
              <p className="microcap m-0">
                {shown.name} · {shown.seat}
              </p>
              <p className="m-0 text-ink-1 italic">“{shown.affirmation}”</p>
              <p className="m-0 text-ink-2">
                <b>Balanced:</b> {shown.balanced}
              </p>
              <p className="m-0 text-ink-2">
                <b>Blocked:</b> {shown.blocked}
              </p>
              {nn && <p className="m-0 text-tiny text-ink-4">Your name carries the value {shown.n} {nn.counts[shown.n] ?? 0} {nn.counts[shown.n] === 1 ? "time" : "times"}.</p>}
            </>
          ) : nn ? (
            <>
              <p className="microcap m-0">Your name across the centres</p>
              <p className="m-0 text-ink-2">
                Leans on the <b>{strongest!.name.toLowerCase()}</b>: {strongest!.theme}.
              </p>
              <p className="m-0 text-ink-2">{quiet.length ? `Quiet: ${quiet.map((c) => c.name.toLowerCase()).join(", ")}. Give these the longer minutes below.` : "Every centre has a letter in it. Spend the session evenly."}</p>
              <p className="m-0 text-tiny text-ink-4">Pythagorean letter values 1 to 7 map to the seven centres; 8 and 9 feed the field around them.</p>
            </>
          ) : (
            <p className="m-0 text-ink-3">Add your name on the astrology or personal gematria pages to see where it leans. Pick a centre to read it.</p>
          )}
        </aside>
      </section>

      <Session quiet={quiet.map((c) => c.n)} />
    </div>
  );
}

/** A timed pass up the seven centres: a few minutes each, longer on the quiet ones. */
function Session({ quiet }: { quiet: number[] }) {
  const [minutes, setMinutes] = useState(2);
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const plan = useMemo(() => CHAKRAS.map((c) => ({ c, secs: Math.round(minutes * 60 * (quiet.includes(c.n) ? 1.5 : 1)) })), [minutes, quiet]);
  const total = plan.reduce((s, p) => s + p.secs, 0);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setElapsed((e) => Math.min(total, e + 1)), 1000);
    return () => window.clearInterval(id);
  }, [running, total]);

  const done = elapsed >= total;
  let acc = 0, current = plan[plan.length - 1], into = 0;
  for (const p of plan) {
    if (elapsed < acc + p.secs) {
      current = p;
      into = elapsed - acc;
      break;
    }
    acc += p.secs;
  }
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

  return (
    <section className="border border-line bg-panel p-3 flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <p className="microcap m-0 mr-auto">Self-session</p>
        <label className="flex items-center gap-2 text-tiny text-ink-3">
          <span className={fieldLabel}>Minutes per centre</span>
          <input type="number" min={1} max={10} value={minutes} disabled={running || elapsed > 0} onChange={(e) => setMinutes(Math.max(1, Math.min(10, Number(e.target.value) || 1)))} className={`${inputClass} w-[4.5em] font-mono`} />
        </label>
        <span className="text-tiny text-ink-4">{fmt(total)} in all{quiet.length ? `, longer on ${quiet.length === 1 ? "the quiet centre" : "the quiet centres"}` : ""}</span>
        {!running && !done && (
          <button type="button" className={primaryBtn} onClick={() => setRunning(true)}>
            {elapsed > 0 ? "Resume" : "Start"}
          </button>
        )}
        {running && (
          <button type="button" className={miniBtn} onClick={() => setRunning(false)}>
            Pause
          </button>
        )}
        {(elapsed > 0 || done) && (
          <button
            type="button"
            className={miniBtn}
            onClick={() => {
              setRunning(false);
              setElapsed(0);
            }}
          >
            Reset
          </button>
        )}
        {done && (
          <button
            type="button"
            className={miniBtn}
            onClick={() => saved.addText("reiki", "Reiki self-session", `${minutes} minutes a centre, ${fmt(total)} in all`, plan.map((p) => `${p.c.n}. ${p.c.name}: ${fmt(p.secs)}. ${p.c.affirmation}`).join("\n"))}
          >
            Save the session
          </button>
        )}
      </div>
      {(running || elapsed > 0) && !done && (
        <div className="flex items-center gap-4">
          <span className="inline-block w-[3em] h-[3em] rounded-full shrink-0" style={{ background: current.c.colour, boxShadow: `0 0 ${12 + (into % 4) * 6}px ${current.c.colour}` }} aria-hidden />
          <div className="flex-1">
            <p className="m-0 text-ink-1">
              {current.c.n}. {current.c.name} <span className="text-ink-4 text-tiny">{current.c.seat}</span>
            </p>
            <p className="m-0 text-small text-ink-2 italic">“{current.c.affirmation}”</p>
            <div className="h-[4px] bg-well mt-2">
              <div className="h-full" style={{ width: `${(100 * into) / current.secs}%`, background: current.c.colour }} />
            </div>
          </div>
          <span className="font-mono text-small text-ink-3">{fmt(current.secs - into)}</span>
        </div>
      )}
      {done && <p className="m-0 text-small text-ok-text">Session complete. Sit for a moment before you get up.</p>}
      {!running && elapsed === 0 && <p className="m-0 text-tiny text-ink-4">Hands rest on or over each centre in turn, from the root up. Breathe slowly; say the line; move on when the bar fills.</p>}
    </section>
  );
}
