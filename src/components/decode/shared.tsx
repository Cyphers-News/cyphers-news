"use client";

import { useEffect, useMemo, useState } from "react";
import { cyphersNamed, CYPHER_BY_NAME, type Cypher } from "@/lib/cyphers/engine";
import { queryMatches, type QueryResult } from "@/lib/cyphers/database";
import { MEANING } from "@/lib/numerology/core";
import { calc, useCalc } from "@/components/calc/store";
import { openInCalculator } from "@/lib/calculator";
import { CypherValue } from "@/components/ui";
import { miniBtn } from "@/components/form-styles";

/** A core number: the figure large, its name, what it means, the shadow in small. */
export function NumberCard({ label, n, framing }: { label: string; n: number | null; framing?: string }) {
  const m = n !== null ? MEANING[n] : null;
  return (
    <section className="border border-line bg-panel p-3 flex gap-3 items-start">
      <div className="font-mono text-hero leading-none text-primary min-w-[1.6em] text-center">{n ?? "–"}</div>
      <div className="min-w-0">
        <p className="microcap m-0">{label}</p>
        {m ? (
          <>
            <p className="m-0 mt-[0.2em] text-ink-1 font-semibold">{m.title}</p>
            <p className="m-0 mt-[0.2em] text-small text-ink-2">
              {framing ? `${framing} ` : ""}
              {m.text}
            </p>
            <p className="m-0 mt-[0.3em] text-tiny text-ink-4">Shadow: {m.shadow}</p>
          </>
        ) : (
          <p className="m-0 mt-[0.2em] text-small text-ink-3">Enter the details above.</p>
        )}
      </div>
    </section>
  );
}

/** The enabled cyphers, with the selected (break) cypher first. */
export function useEnabledCyphers(): { cyphers: Cypher[]; mode: ReturnType<typeof useCalc>["mode"]; primary: Cypher | null } {
  const s = useCalc();
  const cyphers = useMemo(() => cyphersNamed(s.enabled), [s.enabled]);
  const primary = CYPHER_BY_NAME.get(s.breakCypher ?? "") ?? cyphers[0] ?? null;
  return { cyphers, mode: s.mode, primary };
}

/** A phrase's values in every enabled cypher, drawn the way the calculator draws them. */
export function Values({ text }: { text: string }) {
  const { cyphers, mode, primary } = useEnabledCyphers();
  if (!text.trim()) return null;
  if (cyphers.length === 0) return <p className="m-0 text-small text-ink-3">Open Cyphers in the top menu to turn some on.</p>;
  return (
    <div className="flex flex-wrap justify-center gap-y-2">
      {cyphers.map((c) => (
        <button key={c.name} type="button" onClick={() => calc.setBreakCypher(c.name)} className="bg-transparent border-0 p-0 cursor-pointer">
          <CypherValue name={c.name} value={c.value(text, mode)} color={c.colour} selected={primary?.name === c.name} />
        </button>
      ))}
    </div>
  );
}

/** Database phrases that share the text's value in the enabled cyphers. Pressing one puts it in the calculator. */
export function Matches({ text, limit = 40 }: { text: string; limit?: number }) {
  const { cyphers, mode } = useEnabledCyphers();
  const [result, setResult] = useState<{ key: string; q: QueryResult } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = `${text.trim().toLowerCase()}|${mode}|${cyphers.map((c) => c.name).join(",")}`;

  useEffect(() => {
    if (!text.trim() || cyphers.length === 0) return;
    let alive = true;
    queryMatches(text, cyphers, mode, 400)
      .then((q) => alive && setResult({ key, q }))
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [text, cyphers, mode, key]);

  if (!text.trim() || cyphers.length === 0) return null;
  if (error) return <p className="m-0 text-tiny text-danger-text">{error}</p>;
  const q = result?.key === key ? result.q : null;
  if (!q) return <p className="m-0 text-tiny text-ink-4">Searching the database…</p>;
  const rows = q.rows.slice(0, limit);
  return (
    <div className="text-small">
      <p className="m-0 mb-1 text-tiny text-ink-3">
        {q.total.toLocaleString("en-GB")} {q.total === 1 ? "phrase shares" : "phrases share"} a value with “{text.trim()}”{q.total > limit ? `, the first ${limit}` : ""}:
      </p>
      <ul className="m-0 p-0 list-none flex flex-wrap gap-x-4 gap-y-1">
        {rows.map((r) => (
          <li key={r.phrase}>
            <button
              type="button"
              onClick={() => openInCalculator(r.phrase)}
              title={r.hits.join(", ")}
              className="bg-transparent border-0 p-0 text-left text-ink-2 hover:text-primary cursor-pointer"
            >
              {r.phrase}
              {r.hits.length > 1 && <span className="text-ink-4 text-tiny"> ×{r.hits.length}</span>}
            </button>
          </li>
        ))}
      </ul>
      {q.total > 0 && (
        <button
          type="button"
          onClick={() => openInCalculator(text)}
          className={`${miniBtn} mt-2`}
        >
          Open in the calculator
        </button>
      )}
    </div>
  );
}

/** A small labelled figure for a row of numbers. */
export function Figure({ label, n, hint }: { label: string; n: number | string | null; hint?: string }) {
  return (
    <div className="border border-line bg-panel px-3 py-2 min-w-[7em]">
      <p className="microcap m-0">{label}</p>
      <p className="m-0 font-mono text-value text-ink-1 leading-tight">{n ?? "–"}</p>
      {hint && <p className="m-0 text-micro text-ink-4">{hint}</p>}
    </div>
  );
}
