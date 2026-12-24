"use client";
import Link from "next/link";
import { useMemo, useState, useSyncExternalStore, type CSSProperties } from "react";
import { useSession } from "@/components/session-store";
import { inAlmanac } from "@/lib/almanac/href";
import s from "./numbers.module.css";

const tones = ["#beff83", "#89e9ff", "#dbbcff", "#ffd48a", "#ffabd4", "#83f6d1"];
export function PersonalNumbers() {
  const { status, userId } = useSession();
  return status === "in" && userId ? <MyNumbers userId={userId} /> : null;
}
function subscribe(update: () => void) {
  window.addEventListener("storage", update);
  return () => window.removeEventListener("storage", update);
}
function MyNumbers({ userId }: { userId: string }) {
  const counts = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return localStorage.getItem("cyphers.dex.counts." + userId);
      } catch {
        return null;
      }
    },
    () => null,
  );
  const [selected, select] = useState<number | null>(null);
  const rows = useMemo(() => {
    try {
      const entries = JSON.parse(counts ?? "[]");
      if (!Array.isArray(entries)) return [];
      return entries
        .filter(
          (r): r is { n: number; count: number } =>
            Number.isSafeInteger(r?.n) && r.n >= 0 && Number.isSafeInteger(r.count) && r.count > 0,
        )
        .sort((a, b) => b.count - a.count)
        .slice(0, 12);
    } catch {
      return [];
    }
  }, [counts]);
  const active = rows.find((r) => r.n === selected);
  return (
    <section className={s.panel} aria-label="Calculator numbers">
      <div className={s.head}>
        <h2>Calculator numbers</h2>
        <Link href="/diary">Open Index ↗</Link>
      </div>
      {rows.length ? (
        <>
          <div className={s.strip}>
            {rows.map((h, i) => (
              <button
                key={h.n}
                style={{ "--tone": tones[i % tones.length] } as CSSProperties}
                type="button"
                aria-pressed={selected === h.n}
                onClick={() => select(h.n === selected ? null : h.n)}
              >
                <strong>{h.n}</strong>
                <span>
                  {h.count} {h.count === 1 ? "entry" : "entries"}
                </span>
              </button>
            ))}
          </div>
          {active ? (
            <div className={s.details}>
              <div>
                <b>
                  {active.n} · {active.count} calculator {active.count === 1 ? "entry" : "entries"}
                </b>
              </div>
              {inAlmanac(active.n) && <Link href={`/almanac/${active.n}` as never}>Explore {active.n} ↗</Link>}
              <Link href={`/diary?number=${active.n}` as never}>＋ Log in Index</Link>
            </div>
          ) : (
            <p>Most entered on this device. Caught numbers and sightings live in Index.</p>
          )}
        </>
      ) : (
        <p>Enter a number in the calculator and press Enter or Query. Your most used numbers will appear here.</p>
      )}
    </section>
  );
}
