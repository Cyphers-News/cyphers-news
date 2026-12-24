import { useEffect, useMemo, useReducer } from "react";
import type { Birth } from "@/components/astro/birth-store";
import type { Chart } from "@/lib/astro/chart";
import type { Body } from "@/lib/astro/ephemeris";
import { selfItems, skyItems, transitItems } from "@/lib/year/items";
import { SLOW_MOVERS, scanMover, type TransitLane } from "@/lib/year/transits";
import { addDays, dateOf, type CalItem, type Lane } from "@/lib/year/types";

/*
 * The sky and the transits, worked out a calendar year at a time after the
 * page has painted: the visible month's year first, then the rest, one
 * small job per idle moment (the sky's dates, the birthday and solar
 * return, then each slow planet), so the page never stalls. The results
 * are kept for the visit, per chart and year.
 */

type YearCalc = { sky?: { items: CalItem[]; lanes: Lane[] }; self?: CalItem[]; movers: Partial<Record<Body, { items: CalItem[]; lanes: TransitLane[] }>> };
const cache = new Map<string, YearCalc>();

const chartKey = (natal: Chart | null, b: Birth) => (natal ? `${natal.input.when.toISOString()}|${natal.input.timeKnown}|${natal.ascendant ?? ""}|${b.date}` : "none");

type Idle = (cb: () => void) => number;
const onIdle: Idle = (cb) => (typeof window.requestIdleCallback === "function" ? window.requestIdleCallback(cb, { timeout: 400 }) : window.setTimeout(cb, 16));
const cancelIdle = (h: number) => (typeof window.cancelIdleCallback === "function" ? window.cancelIdleCallback(h) : window.clearTimeout(h));

export type YearData = { items: CalItem[]; lanes: Lane[]; transitLanes: TransitLane[]; pending: boolean };

/**
 * One lane per passage: two years' scans can each see a long passage (a
 * slow planet's three passes over a degree) and cut it at a different edge,
 * so lanes of the same mover, aspect and target that overlap or touch are
 * joined. The joined lane keeps the widest one's title and every exact day.
 */
function mergeLanes(all: TransitLane[]): TransitLane[] {
  const groups = new Map<string, TransitLane[]>();
  for (const l of all) {
    const g = `${l.mover}|${l.aspect.angle}|${l.target}|${l.isReturn}`;
    groups.set(g, [...(groups.get(g) ?? []), l]);
  }
  const span = (l: TransitLane) => dateOf(l.end).getTime() - dateOf(l.start).getTime();
  const join = (a: TransitLane, b: TransitLane): TransitLane => {
    // a starts first (the lanes are sorted)
    const wide = span(b) > span(a) ? b : a;
    const start = a.start;
    const end = a.end > b.end ? a.end : b.end;
    const openStart = a.start === b.start ? a.openStart && b.openStart : a.openStart;
    const openEnd = a.end === b.end ? a.openEnd && b.openEnd : a.end > b.end ? a.openEnd : b.openEnd;
    const exact = [...new Set([...a.exact, ...b.exact])].sort();
    const fact = wide.fact.replace(/(before|from) \d{4}-\d{2}-\d{2} (and still after|to) \d{4}-\d{2}-\d{2}/, `${openStart ? "before" : "from"} ${start} ${openEnd ? "and still after" : "to"} ${end}`);
    return { ...wide, key: a.key, start, end, exact, openStart, openEnd, fact };
  };
  const out: TransitLane[] = [];
  for (const list of groups.values()) {
    list.sort((a, b) => a.start.localeCompare(b.start));
    const merged: TransitLane[] = [];
    for (const l of list) {
      const last = merged[merged.length - 1];
      if (last && l.start <= addDays(last.end, 1)) merged[merged.length - 1] = join(last, l);
      else merged.push(l);
    }
    out.push(...merged);
  }
  return out;
}

export function useYearData(natal: Chart | null, birth: Birth, years: number[]): YearData {
  const key = chartKey(natal, birth);
  const yearsKey = years.join(",");
  const [version, bump] = useReducer((x: number) => x + 1, 0);

  useEffect(() => {
    const jobs: (() => void)[] = [];
    for (const y of yearsKey.split(",").map(Number)) {
      const k = `${key}|${y}`;
      const calc = cache.get(k) ?? { movers: {} };
      cache.set(k, calc);
      const from = `${y}-01-01`;
      const to = `${y}-12-31`;
      if (!calc.sky) jobs.push(() => (calc.sky = skyItems(natal, from, to)));
      if (!calc.self) jobs.push(() => (calc.self = natal ? selfItems(birth, natal, from, to) : []));
      if (natal)
        for (const m of SLOW_MOVERS)
          if (!calc.movers[m])
            jobs.push(() => {
              const r = scanMover(natal, m, from, to);
              calc.movers[m] = { items: transitItems(r.hits), lanes: r.lanes };
            });
    }
    if (jobs.length === 0) return;
    let handle = 0;
    let stopped = false;
    const run = () => {
      if (stopped) return;
      const start = performance.now();
      do jobs.shift()!();
      while (jobs.length && performance.now() - start < 12);
      bump();
      if (jobs.length) handle = onIdle(run);
    };
    handle = onIdle(run);
    return () => {
      stopped = true;
      cancelIdle(handle);
    };
  }, [key, yearsKey, natal, birth]);

  return useMemo(() => {
    void version;
    const items = new Map<string, CalItem>();
    const lanes = new Map<string, Lane>();
    const transitLanes = new Map<string, TransitLane>();
    let pending = false;
    for (const y of yearsKey.split(",").map(Number)) {
      const calc = cache.get(`${key}|${y}`);
      if (!calc?.sky || !calc.self || (natal && SLOW_MOVERS.some((m) => !calc.movers[m]))) pending = true;
      if (!calc) continue;
      for (const i of [...(calc.sky?.items ?? []), ...(calc.self ?? [])]) items.set(i.key, i);
      for (const l of calc.sky?.lanes ?? []) lanes.set(l.key, l);
      for (const m of Object.values(calc.movers)) {
        for (const i of m.items) items.set(i.key, i);
        for (const l of m.lanes) transitLanes.set(l.key, l);
      }
    }
    return { items: [...items.values()], lanes: [...lanes.values()], transitLanes: mergeLanes([...transitLanes.values()]), pending };
  }, [version, key, yearsKey, natal]);
}
