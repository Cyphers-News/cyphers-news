"use client";

import { useEffect, useMemo, useState } from "react";
import { phrasesWithValue } from "@/lib/cyphers/database";
import { openInCalculator } from "@/lib/calculator";
import { useBirth } from "@/components/astro/birth-store";
import { PageHead } from "@/components/community/ui";
import { fieldLabel, inputClass, miniBtn } from "@/components/form-styles";
import { useEnabledCyphers } from "./shared";

/**
 * Encode: start from a number (yours, a date, anything) and find every phrase
 * in the database that carries it in a cypher. The reverse of the calculator.
 */
export function IdentityEncoder() {
  const { cyphers, mode, primary } = useEnabledCyphers();
  const b = useBirth();
  const [cypherName, setCypherName] = useState<string>("");
  const [target, setTarget] = useState<string>("");
  const [seed, setSeed] = useState<string>("");
  const [filter, setFilter] = useState("");
  const [found, setFound] = useState<{ key: string; rows: string[]; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cypher = cyphers.find((c) => c.name === cypherName) ?? primary;
  const seedValue = cypher && seed.trim() ? cypher.value(seed, mode) : null;
  const n = seedValue ?? (target.trim() ? Number(target) : NaN);
  const valid = cypher && Number.isInteger(n) && n > 0;
  const key = `${cypher?.name}|${mode}|${n}`;

  useEffect(() => {
    if (!valid || !cypher) return;
    let alive = true;
    phrasesWithValue(cypher, mode, n, 600)
      .then((r) => alive && setFound({ key, ...r }))
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [valid, cypher, mode, n, key]);

  const rows = useMemo(() => {
    if (found?.key !== key) return null;
    const f = filter.trim().toLowerCase();
    return f ? found.rows.filter((p) => p.toLowerCase().includes(f)) : found.rows;
  }, [found, key, filter]);

  // numbers of your own to start from
  const quick: { label: string; n: number }[] = [];
  if (b.date) {
    const [y, m, d] = b.date.split("-").map(Number);
    quick.push({ label: "birth day", n: d }, { label: "birth month", n: m }, { label: "birth year", n: y }, { label: "day + month", n: d + m });
  }
  if (b.name.trim() && cypher) quick.push({ label: `“${b.name.trim()}”`, n: cypher.value(b.name, mode) });

  return (
    <div className="flex flex-col gap-4 max-w-[980px]">
      <PageHead kicker="Encrypt" title="Identity encoder">
        <p className="m-0 text-small text-ink-3 max-w-[34em]">The calculator turns words into numbers. This turns a number back into words: every phrase in the database that carries your number in the cypher you choose.</p>
      </PageHead>

      <form onSubmit={(e) => e.preventDefault()} className="border border-line bg-panel p-3 grid gap-3 desk:grid-cols-[1fr_1fr_1fr] text-small">
        <label className="flex flex-col gap-1">
          <span className={fieldLabel}>Cypher</span>
          <select value={cypher?.name ?? ""} onChange={(e) => setCypherName(e.target.value)} className={inputClass} style={{ color: cypher?.colour }}>
            {cyphers.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className={fieldLabel}>Number to encode</span>
          <input
            type="number"
            min={1}
            value={seedValue ?? target}
            onChange={(e) => {
              setSeed("");
              setTarget(e.target.value);
            }}
            placeholder="e.g. 111"
            className={`${inputClass} font-mono`}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className={fieldLabel}>Or a phrase whose number to use</span>
          <input value={seed} onChange={(e) => setSeed(e.target.value)} placeholder="Type a phrase" className={inputClass} />
        </label>
        {quick.length > 0 && (
          <p className="m-0 desk:col-span-3 flex flex-wrap items-center gap-2 text-tiny text-ink-3">
            Yours:
            {quick.map((q) => (
              <button
                key={q.label}
                type="button"
                onClick={() => {
                  setSeed("");
                  setTarget(String(q.n));
                }}
                className={miniBtn}
              >
                {q.label} <span className="font-mono ml-1">{q.n}</span>
              </button>
            ))}
          </p>
        )}
      </form>

      {cyphers.length === 0 ? (
        <p className="m-0 text-small text-ink-3">Open Cyphers in the top menu to turn some on.</p>
      ) : !valid ? (
        <p className="m-0 text-small text-ink-3">Enter a whole number, or a phrase to take the number from.</p>
      ) : error ? (
        <p className="m-0 text-small text-danger-text">{error}</p>
      ) : rows === null ? (
        <p className="m-0 text-small text-ink-3">Searching…</p>
      ) : (
        <section className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <p className="m-0 text-small text-ink-2">
              <b className="font-mono text-value" style={{ color: cypher?.colour }}>
                {n}
              </b>{" "}
              in {cypher?.name}: {found!.total.toLocaleString("en-GB")} {found!.total === 1 ? "phrase" : "phrases"}
              {found!.total > found!.rows.length ? `, showing ${found!.rows.length}` : ""}
            </p>
            <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter" aria-label="Filter phrases" className={`${inputClass} max-w-[14em] ml-auto`} />
          </div>
          {rows.length === 0 ? (
            <p className="m-0 text-small text-ink-3">Nothing in the database carries that number here. Try another cypher.</p>
          ) : (
            <ul className="m-0 p-0 list-none columns-2 desk:columns-3 gap-6 text-small">
              {rows.map((p) => (
                <li key={p} className="break-inside-avoid">
                  <button
                    type="button"
                    onClick={() => openInCalculator(p)}
                    title="Add to the calculator"
                    className="bg-transparent border-0 p-0 text-left text-ink-2 hover:text-primary cursor-pointer leading-[1.6]"
                  >
                    {p}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
