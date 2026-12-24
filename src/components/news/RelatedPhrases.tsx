"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { inAlmanac } from "@/lib/almanac/href";
import { openInCalculator } from "@/lib/calculator";
import { loadDatabase, queryMatches } from "@/lib/cyphers/database";
import type { Cypher, NumberMode } from "@/lib/cyphers/engine";
import {
  rankRelated,
  type IndexPhrase,
  type Related,
} from "@/lib/news/related";
import s from "./news.module.css";

type Props = {
  phrase: string;
  cyphers: Cypher[];
  mode: NumberMode;
  member: boolean;
};
export function RelatedPhrases({ phrase, cyphers, mode, member }: Props) {
  const [rows, setRows] = useState<Related[] | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("Same value");
  const [filter, setFilter] = useState("");
  const [limit, setLimit] = useState(8);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    async function search() {
      const active = cyphers.slice(0, 8);
      const values = active.map((c) => c.value(phrase, mode));
      const numbers = [...new Set(values.filter((v) => v > 0 && inAlmanac(v)))];
      const index: Promise<IndexPhrase[] | null> =
        member && numbers.length
          ? fetch("/api/news/related?values=" + numbers.join(","), {
              signal: ctrl.signal,
            })
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null)
          : Promise.resolve([]);
      const [list, found, book] = await Promise.all([
        loadDatabase(),
        queryMatches(phrase, active, mode, Infinity),
        index,
      ]);
      if (ctrl.signal.aborted) return;
      const matches = rankRelated(
        phrase,
        list,
        found.rows,
        book ?? [],
        (p) =>
          active
            .filter((c, i) => values[i] > 0 && c.value(p, mode) === values[i])
            .map((c) => c.name),
        active[0]?.name,
      );
      setRows(matches);
      if (!book)
        setError("The Index is unavailable. Showing database matches.");
    }
    void search().catch(() => {
      if (!ctrl.signal.aborted) setError("Couldn’t load related phrases.");
    });
    return () => ctrl.abort();
  }, [phrase, cyphers, mode, member, retry]);
  const filtered = rows?.filter(
    (r) =>
      (tab === "All" ||
        (tab === "Index"
          ? r.index.length
          : tab === "Words"
            ? r.words.length
            : r.hits.length)) &&
      r.phrase.toLowerCase().includes(filter.trim().toLowerCase()),
  );
  return (
    <section className={s.related} aria-label="Related phrases">
      {error && (
        <div role="alert">
          {error}{" "}
          <button
            type="button"
            className={s.rune}
            onClick={() => {
              setError("");
              setRetry((r) => r + 1);
            }}
          >
            Retry
          </button>
        </div>
      )}
      {!rows && !error && <span role="status">Finding related phrases…</span>}
      {filtered && (
        <>
          <div className={s.relatedTabs}>
            {["Same value", "Words", "All", ...(member ? ["Index"] : [])].map(
              (t) => (
                <button
                  type="button"
                  key={t}
                  aria-pressed={tab === t}
                  onClick={() => {
                    setTab(t);
                    setLimit(8);
                  }}
                >
                  {t}
                </button>
              ),
            )}
          </div>
          <input
            type="search"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setLimit(8);
            }}
            aria-label="Filter related phrases"
            placeholder="Filter related phrases…"
          />
          {cyphers.length > 8 && (
            <small>Comparing the first eight active cyphers.</small>
          )}
          {!member && (
            <Link href="/login?next=/decode">
              Log in to include Index phrases
            </Link>
          )}
          <div className={s.relatedList} key={tab + filter}>
            {!filtered.length && <p>No matching phrases here.</p>}
            {filtered.slice(0, limit).map((r) => (
              <div key={r.phrase} className={s.relatedRow}>
                <button
                  type="button"
                  title="Open in calculator"
                  onClick={() => openInCalculator(r.phrase)}
                >
                  {r.hits.length > 0 && <b aria-hidden="true">= </b>}
                  {r.phrase} ↗
                </button>
                <div>
                  {r.words.length > 0 && (
                    <span>Shared · {r.words.join(", ")}</span>
                  )}
                  {r.hits.map((name) => {
                    const c = cyphers.find((x) => x.name === name);
                    return (
                      c && (
                        <span key={name} style={{ color: c.colour }}>
                          {c.value(phrase, mode)} {name}
                        </span>
                      )
                    );
                  })}
                  {r.topic && (
                    <span className="capitalize">{r.topic.toLowerCase()}</span>
                  )}
                  {r.index.map((n) => (
                    <Link key={n} href={`/almanac/${n}` as never}>
                      Index {n} ↗
                    </Link>
                  ))}
                </div>
              </div>
            ))}
            {filtered.length > limit && (
              <button
                type="button"
                className={s.rune}
                onClick={() => setLimit((n) => n + 12)}
              >
                Show more
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
