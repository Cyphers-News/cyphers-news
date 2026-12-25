"use client";
import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { useSession } from "@/components/session-store";
import { inAlmanac } from "@/lib/almanac/href";
import { openInCalculator } from "@/lib/calculator";
import { NumberRail } from "./NumberRail";
import s from "./numbers.module.css";

/** The numbers a member enters most in the calculator on this device, as the Index's first line (IndexSlot.tsx holds its room). */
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
    <section className={s.panel} aria-labelledby="calculator-numbers">
      <div className={s.line}>
        <h2 id="calculator-numbers" className="microcap m-0">
          Your calculator numbers
        </h2>
        {rows.length ? (
          <NumberRail rows={rows} selected={selected} onPick={(n) => select(n === selected ? null : n)} />
        ) : (
          <p className={s.none}>
            The numbers you enter most wait here.{" "}
            <button type="button" className={s.go} onClick={() => openInCalculator()}>
              Open the calculator
            </button>
          </p>
        )}
      </div>
      {active && (
        <div className={s.details}>
          <b>
            {active.n} · {active.count} calculator {active.count === 1 ? "entry" : "entries"}
          </b>
          {inAlmanac(active.n) && <Link href={`/almanac/${active.n}` as never}>Explore {active.n} ↗</Link>}
          <Link href={`/diary?number=${active.n}` as never}>＋ Log in My numbers</Link>
        </div>
      )}
    </section>
  );
}
