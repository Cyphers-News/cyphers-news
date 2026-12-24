"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore, type CSSProperties } from "react";
import { useEnabledCyphers } from "@/components/decode/shared";
import { Confirm, PageHead, Skeleton } from "@/components/community/ui";
import { fieldLabel, inputClass, miniBtn, primaryBtn } from "@/components/form-styles";
import c from "@/components/community/chart.module.css";
import d from "@/components/dex/dex.module.css";
import { SectionHead } from "@/components/dex/SectionHead";
import { NumberEmblems } from "@/components/almanac/NumberEmblems";
import { almanacHref, inAlmanac } from "@/lib/almanac/href";
import { societyHref, tiesOf } from "@/lib/almanac/societies";
import { openInCalculator } from "@/lib/calculator";
import { numberFacts } from "@/lib/numerology/facts";
import { ShareSheet } from "@/components/share/ShareSheet";
import type { LogCard } from "@/lib/share/cards";
import { KINDS, log, nowLocal, useLog, type LogEntry, type LogKind, type Mood } from "./log-store";
import { readSighting } from "./read-sighting";

const MOODS: { id: Exclude<Mood, "">; label: string; dot: string }[] = [
  { id: "good", label: "Good", dot: "#a2ff57" },
  { id: "mixed", label: "Mixed", dot: "#3ae1da" },
  { id: "hard", label: "Hard", dot: "#ff5a6e" },
];

const DAY_MS = 86_400_000;

/** Local calendar day of a YYYY-MM-DDTHH:MM stamp. */
const dayOf = (at: string) => at.slice(0, 10);

/** What an entry shows big: the time for a clock, the number, or a mark for words. */
const glyphOf = (e: LogEntry) => (e.kind === "clock" ? e.what.replace(/\s*(am|pm)$/i, "") : e.n !== null ? String(e.n) : e.kind === "dream" ? "☾" : "✦");

/** A smaller size for a long number, so it fits its tile without being cut (dex.module.css .fitM, .fitS). */
const fitOf = (s: string) => (s.length > 6 ? d.fitS : s.length > 4 ? d.fitM : "");

/** A clock time worth catching: 11:11, 3:33, 12:12, 12:21, 12:34. */
function isRepeat(hhmm: string) {
  const [h, m] = hhmm.split(":");
  const s = `${Number(h)}${m}`;
  return s.split("").every((ch) => ch === s[0]) || h === m || s === [...s].reverse().join("") || "0123456789".includes(s);
}

function dayLabel(day: string, today: string, yesterday: string) {
  if (day === today) return "Today";
  if (day === yesterday) return "Yesterday";
  const d = new Date(`${day}T12:00`);
  return d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
}

/** The time on the clock, refreshed each minute, for the one-tap "log the time" button. */
function useClock(): string {
  const [t, setT] = useState(() => nowLocal());
  useEffect(() => {
    const id = window.setInterval(() => setT(nowLocal()), 15_000);
    return () => window.clearInterval(id);
  }, []);
  return t;
}

/**
 * Log: your own numerology journal. A number finds you (2:22 on the clock, a
 * bill for 333, a name that lands on a date) and you log it in one line,
 * with when, where, how it felt and a note. The page works out what it can
 * about each number, shows the ones that keep coming back and the days you
 * logged, and keeps it here and, while you are logged in, in your account.
 */
export function LogView({ bare, initialNumber="" }: { bare?: boolean; initialNumber?:string } = {}) {
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  if (!mounted) return <Skeleton rows={4} />;
  return <Journal bare={bare} initialNumber={initialNumber} />;
}

/** `bare`: under DexTabs (the Log is a tab of the Dex), which draws the page head; the line about the Log sits at the top instead. */
function Journal({ bare, initialNumber }: { bare?: boolean; initialNumber: string }) {
  const entries = useLog();
  const clock = useClock();
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<LogKind | "all">("all");
  const [num, setNum] = useState<number | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);

  const today = dayOf(clock);
  const yesterday = dayOf(nowLocal(new Date(Date.parse(`${today}T12:00`) - DAY_MS)));

  const stats = useMemo(() => {
    const days = new Set(entries.map((e) => dayOf(e.at)));
    let streak = 0;
    for (let d = Date.parse(`${today}T12:00`); ; d -= DAY_MS) {
      const key = dayOf(nowLocal(new Date(d)));
      if (days.has(key)) streak++;
      else if (key !== today) break;
      if (streak > 3650) break;
    }
    const weekAgo = dayOf(nowLocal(new Date(Date.parse(`${today}T12:00`) - 6 * DAY_MS)));
    const week = entries.filter((e) => dayOf(e.at) >= weekAgo).length;
    const counts = new Map<number, number>();
    for (const e of entries) if (e.n !== null) counts.set(e.n, (counts.get(e.n) ?? 0) + 1);
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 10);
    const hours = new Array(24).fill(0) as number[];
    for (const e of entries) hours[Number(e.at.slice(11, 13))]++;
    const peak = entries.length ? hours.indexOf(Math.max(...hours)) : -1;
    return { days, streak, week, top, peak };
  }, [entries, today]);

  // only the kinds you have logged get a pill (less on screen)
  const present = useMemo(() => KINDS.filter((k) => entries.some((e) => e.kind === k.id)), [entries]);
  const kindOn = kind !== "all" && present.some((k) => k.id === kind) ? kind : "all";

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((e) => (kindOn === "all" || e.kind === kindOn) && (num === null || e.n === num) && (!q || `${e.what} ${e.where} ${e.note}`.toLowerCase().includes(q)));
  }, [entries, query, kindOn, num]);

  // each row's number in the list, 01 at the top, as a chart counts
  const place = useMemo(() => new Map(shown.map((e, i) => [e.id, i + 1])), [shown]);

  const groups = useMemo(() => {
    const out: { day: string; items: LogEntry[] }[] = [];
    for (const e of shown) {
      const d = dayOf(e.at);
      const last = out[out.length - 1];
      if (last && last.day === d) last.items.push(e);
      else out.push({ day: d, items: [e] });
    }
    return out;
  }, [shown]);

  const caption = [
    `${entries.length.toLocaleString()} logged`,
    stats.week ? `${stats.week} this week` : "",
    stats.streak > 1 ? `${stats.streak}-day streak` : "",
    stats.peak >= 0 && entries.length > 2 ? `busiest ${String(stats.peak).padStart(2, "0")}:00` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="flex flex-col gap-8 max-w-[1100px]">
      {bare ? null : (
        <PageHead kicker="Your journal" title="Log">
          <p className="m-0 text-small text-ink-3 max-w-[38em]">Every number that finds you. Private to you 🔒</p>
        </PageHead>
      )}

      <Composer
        initialNumber={initialNumber}
        clock={clock}
        latest={entries[0] ?? null}
        today={today}
        yesterday={yesterday}
        onLogged={(id) => {
          setFresh(id);
          window.setTimeout(() => setFresh((f) => (f === id ? null : f)), 2400);
        }}
      />

      {/* nothing to show until something is logged: no empty boxes */}
      {entries.length > 0 && (
        <section className="flex flex-col gap-4" aria-labelledby="log-title">
          <SectionHead id="log-title" title="Your Log" caption={caption} />

          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <input className={`${inputClass} flex-1 min-w-[180px] max-w-[420px]`} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search your Log" aria-label="Search your Log" />
            {present.length > 1 && (
              <span className={c.tabs} role="group" aria-label="Kind">
                {[{ id: "all" as const, label: "All" }, ...present].map((k) => (
                  <button key={k.id} type="button" aria-pressed={kindOn === k.id} onClick={() => setKind(k.id)} className={`${c.tab} ${c.tabSm} ${kindOn === k.id ? c.tabOn : ""}`}>
                    {k.label}
                  </button>
                ))}
              </span>
            )}
            <span className="ml-auto">
              <Calendar entries={entries} today={today} />
            </span>
          </div>

          {stats.top.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="microcap text-ink-4 mr-1">On repeat</span>
              {stats.top.map(([n, count]) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setNum(num === n ? null : n)}
                  aria-pressed={num === n}
                  className={`flex items-baseline gap-1.5 rounded-full border px-3 py-1 cursor-pointer bg-transparent ${num === n ? "border-primary" : "border-line-ctrl hover:border-line-lime"}`}
                >
                  <span className="font-mono text-ink-1">{n}</span>
                  <span className="text-tiny text-ink-4">×{count}</span>
                </button>
              ))}
            </div>
          )}
          {num !== null && (
            <p className="m-0 flex items-center gap-2 text-small text-ink-2">
              Every time you logged <span className="font-mono text-primary">{num}</span>
              <button type="button" className={miniBtn} onClick={() => setNum(null)}>
                Show all
              </button>
            </p>
          )}

          {shown.length === 0 ? (
            <p className="m-0 text-small text-ink-3">Nothing in your Log matches that.</p>
          ) : (
            <div className={d.table}>
              {groups.map((g) => (
                <section key={g.day} aria-label={dayLabel(g.day, today, yesterday)}>
                  <h3 className={d.dayHead}>
                    {dayLabel(g.day, today, yesterday)} <span>· {g.items.length}</span>
                  </h3>
                  <ul className="m-0 p-0 list-none">
                    {g.items.map((e) => (
                      <Entry key={e.id} e={e} index={place.get(e.id) ?? 0} fresh={fresh === e.id} open={open === e.id} onToggle={() => setOpen((o) => (o === e.id ? null : e.id))} onNumber={(n) => setNum(n)} />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

/** Sixteen weeks of days, Monday at the top, a square lit for each day you logged; brighter for more. */
function Calendar({ entries, today }: { entries: LogEntry[]; today: string }) {
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of entries) m.set(dayOf(e.at), (m.get(dayOf(e.at)) ?? 0) + 1);
    return m;
  }, [entries]);
  const end = new Date(`${today}T12:00`);
  const weekday = (end.getDay() + 6) % 7; // Monday 0
  const start = new Date(end.getTime() - (weekday + 15 * 7) * DAY_MS);
  const cols: { day: string; n: number; future: boolean }[][] = [];
  for (let w = 0; w < 16; w++) {
    const col = [];
    for (let d = 0; d < 7; d++) {
      const day = dayOf(nowLocal(new Date(start.getTime() + (w * 7 + d) * DAY_MS)));
      col.push({ day, n: counts.get(day) ?? 0, future: day > today });
    }
    cols.push(col);
  }
  const fill = (n: number) => (n === 0 ? "rgba(255,255,255,0.06)" : n === 1 ? "rgba(162,255,87,0.35)" : n <= 3 ? "rgba(162,255,87,0.62)" : "#a2ff57");
  return (
    <div className="flex gap-[3px]" role="img" title="The last 16 weeks" aria-label={`${[...counts.keys()].filter((d) => d >= cols[0][0].day).length} days logged in the last 16 weeks`}>
      {cols.map((col, i) => (
        <div key={i} className="flex flex-col gap-[3px]">
          {col.map((cell) => (
            <span
              key={cell.day}
              title={cell.future ? undefined : `${cell.day}: ${cell.n || "nothing"} logged`}
              className="block w-[7px] h-[7px] rounded-[2px]"
              style={{ background: cell.future ? "transparent" : fill(cell.n), boxShadow: cell.n > 3 ? "0 0 8px rgba(162,255,87,0.6)" : undefined }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * The top of the Dex: one hero card with a big
 * title, a line, the box, a bright pill (Log it) and an outline pill (the
 * time now, which pulses when it is 11:11, 3:33 and the like), and on the
 * right, once there is one, the last thing you logged as a cover.
 */
function Composer({ clock, latest, today, yesterday, onLogged,initialNumber }: { initialNumber:string;clock: string; latest: LogEntry | null; today: string; yesterday: string; onLogged: (id: string) => void }) {
  const { cyphers, mode } = useEnabledCyphers();
  const [what, setWhat] = useState(/^\d{1,16}$/.test(initialNumber) ? initialNumber : "");
  const [at, setAt] = useState("");
  const [where, setWhere] = useState("");
  const [mood, setMood] = useState<Mood>("");
  const [kindPick, setKindPick] = useState<LogKind | null>(null);
  const [text, setText] = useState("");
  const [more, setMore] = useState(false);
  const read = readSighting(what);
  const kind = kindPick ?? read.kind;
  const time = clock.slice(11, 16);

  const values = kind === "phrase" || kind === "dream" || kind === "note" ? (what.trim() ? cyphers.slice(0, 4).map((cy) => ({ name: cy.name, colour: cy.colour, v: cy.value(what, mode) })) : []) : [];

  const submit = (override?: { what: string; kind: LogKind; n: number }) => {
    const w = (override?.what ?? what).trim();
    if (!w) return;
    const id = log.add({ at: override ? clock : at || clock, what: w, n: override ? override.n : read.n, kind: override?.kind ?? kind, where: override ? "" : where.trim(), note: override ? "" : text.trim(), mood: override ? "" : mood });
    if (!id) return;
    if (!override) {
      setWhat("");
      setAt("");
      setWhere("");
      setMood("");
      setKindPick(null);
      setText("");
      setMore(false);
    }
    onLogged(id);
  };

  const repeat = isRepeat(time);

  return (
    <section className={`${d.lit} ${d.hero} ${latest ? d.heroCover : ""}`} aria-label="Log a sighting">
      <div className="flex flex-col gap-4 min-w-0">
        <div className="flex flex-col gap-2">
          <p className="microcap m-0 text-primary">Log a sighting</p>
          <h2 className={d.heroTitle}>Which number matters to you?</h2>
          <p className="m-0 text-small text-ink-3">11:11 on a clock, 333 on a receipt, a name in a dream.</p>
        </div>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <input
          id="log-what"
          className={`${inputClass} text-[18px]`}
          value={what}
          onChange={(e) => setWhat(e.target.value)}
          placeholder="A number, time or phrase…"
          aria-label="What did you see?"
          maxLength={200}
        />
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" className={primaryBtn} disabled={!what.trim()}>
            Log it
          </button>
          <button
            type="button"
            onClick={() => submit({ what: time.replace(/^0(?=\d:)/, ""), kind: "clock", n: Number(time.replace(":", "")) })}
            className={`${d.clock} ${repeat ? d.clockLive : ""}`}
            title={repeat ? "The clock is on a repeat: log it" : "Logs the time on the clock right now"}
            aria-label={`Log the time now, ${time}`}
          >
            <span aria-hidden="true">⏱</span> Log the time <b>{time}</b>
          </button>
          {!more && (
            <button type="button" className={miniBtn} onClick={() => setMore(true)} title="When, where, a note, how it felt">
              + Add details
            </button>
          )}
        </div>

        {what.trim() && (
          <div className="flex flex-wrap items-center gap-2 text-small">
            <span className={c.tabs} role="group" aria-label="Kind">
              {KINDS.map((k) => (
                <button key={k.id} type="button" aria-pressed={kind === k.id} onClick={() => setKindPick(k.id)} className={`${c.tab} ${c.tabSm} ${kind === k.id ? c.tabOn : ""}`}>
                  {k.label}
                </button>
              ))}
            </span>
            {read.n !== null && (
              <span className="text-ink-3">
                <span className="font-mono text-primary">{read.n}</span> · {numberFacts(read.n)[0].text.toLowerCase()}
              </span>
            )}
            {values.map((v) => (
              <span key={v.name} className="font-mono text-ink-2" title={v.name}>
                <span style={{ color: v.colour }}>{v.v}</span> <span className="text-ink-4 text-tiny">{v.name}</span>
              </span>
            ))}
          </div>
        )}

        {more && (
          <div className="grid gap-3 desk:grid-cols-2">
            <label className="flex flex-col gap-1">
              <span className={fieldLabel}>When</span>
              <input type="datetime-local" className={inputClass} value={at || clock} onChange={(e) => setAt(e.target.value)} max={clock} />
            </label>
            <label className="flex flex-col gap-1">
              <span className={fieldLabel}>Where</span>
              <input className={inputClass} value={where} onChange={(e) => setWhere(e.target.value)} placeholder="On the bus, a receipt, a dream…" maxLength={120} />
            </label>
            <label className="flex flex-col gap-1 desk:col-span-2">
              <span className={fieldLabel}>Note</span>
              <textarea className={`${inputClass} min-h-[88px] resize-y`} value={text} onChange={(e) => setText(e.target.value)} placeholder="What was happening, what you were thinking about…" maxLength={4000} />
            </label>
            <div className="flex flex-wrap items-center gap-2 desk:col-span-2">
              <span className={fieldLabel}>How it felt</span>
              <MoodPills value={mood} onChange={setMood} />
            </div>
          </div>
        )}
      </form>
      </div>
      {latest && <LastSeen e={latest} today={today} yesterday={yesterday} />}
    </section>
  );
}

/** What an entry's words come to in each cypher shown, four at most; none for a clock time, a date or a number, which are their own (e.n). */
function useWordValues(e: LogEntry) {
  const { cyphers, mode } = useEnabledCyphers();
  const words = e.kind === "phrase" || e.kind === "dream" || e.kind === "note";
  return words ? cyphers.slice(0, 4).map((cy) => ({ name: cy.name, colour: cy.colour, v: cy.value(e.what, mode) })) : [];
}

/** The hero's cover: the last thing you logged, big, in its light, with the emblem of any society its number belongs to in the corner (for words, their number in the first cypher shown: in all four, every second line would wear one). */
function LastSeen({ e, today, yesterday }: { e: LogEntry; today: string; yesterday: string }) {
  const values = useWordValues(e);
  return (
    <div className={d.lastSeen} aria-label={`Last logged: ${e.what}`}>
      <div className={`${d.art} ${d.shine}`}>
        <span className={`${d.artGlyph} ${fitOf(glyphOf(e))}`}>{glyphOf(e)}</span>
        <NumberEmblems value={e.n ?? values[0]?.v} phrase={e.what} size={40} className="absolute z-[1] top-3 right-3" />
      </div>
      <p className="microcap m-0 text-ink-4">
        Last seen · {dayLabel(dayOf(e.at), today, yesterday)} {e.at.slice(11, 16)}
      </p>
      <p className="m-0 text-small text-ink-1 truncate">{e.what}</p>
    </div>
  );
}

function MoodPills({ value, onChange }: { value: Mood; onChange: (m: Mood) => void }) {
  return (
    <span className={c.tabs} role="group" aria-label="How it felt">
      {MOODS.map((m) => (
        <button key={m.id} type="button" aria-pressed={value === m.id} onClick={() => onChange(value === m.id ? "" : m.id)} className={`${c.tab} ${c.tabSm} ${value === m.id ? c.tabOn : ""}`}>
          <span aria-hidden="true" className="inline-block w-2 h-2 rounded-full mr-1.5 align-middle" style={{ background: m.dot }} />
          {m.label}
        </button>
      ))}
    </span>
  );
}

function Entry({ e, index, fresh, open, onToggle, onNumber }: { e: LogEntry; index: number; fresh: boolean; open: boolean; onToggle: () => void; onNumber: (n: number) => void }) {
  const facts = e.n !== null ? numberFacts(e.n) : [];
  const values = useWordValues(e);
  const mood = MOODS.find((m) => m.id === e.mood);
  const kindLabel = KINDS.find((k) => k.id === e.kind)?.label ?? "";
  const sub = [e.where, mood?.label ?? ""].filter(Boolean).join(" · ");
  return (
    <li className={`${d.row} ${open || fresh ? d.rowOn : ""}`}>
      <button type="button" onClick={onToggle} aria-expanded={open} className={d.rowBtn}>
        <span className={d.idx}>{String(index).padStart(2, "0")}</span>
        <span className={`${d.glyph} ${fitOf(glyphOf(e))}`}>{glyphOf(e)}</span>
        <span className="min-w-0 flex flex-col gap-0.5">
          <span className="flex items-center gap-2.5 min-w-0">
            <span className="text-ink-1 truncate">{e.what}</span>
            {/* marks only, the row being one button; the entry opens to links to the same societies */}
            <NumberEmblems plain value={e.n ?? values[0]?.v} phrase={e.what} />
          </span>
          {(sub || e.note) && (
            <span className="flex items-center gap-1.5 text-tiny text-ink-4 min-w-0">
              {mood && <span aria-hidden="true" className="w-2 h-2 shrink-0 rounded-full" style={{ background: mood.dot }} />}
              <span className="truncate">{sub}</span>
              {e.note && <span aria-label="has a note">✎</span>}
            </span>
          )}
        </span>
        <span className={d.tag}>{kindLabel}</span>
        <span className={d.time}>{e.at.slice(11, 16)}</span>
        <span aria-hidden="true" className={`text-ink-4 transition-transform ${open ? "rotate-90" : ""}`}>
          ›
        </span>
      </button>
      {open && <EntryOpen e={e} facts={facts} values={values} onNumber={onNumber} />}
    </li>
  );
}

function EntryOpen({ e, facts, values, onNumber }: { e: LogEntry; facts: ReturnType<typeof numberFacts>; values: { name: string; colour: string; v: number }[]; onNumber: (n: number) => void }) {
  const [what, setWhat] = useState(e.what);
  const [at, setAt] = useState(e.at);
  const [where, setWhere] = useState(e.where);
  const [text, setText] = useState(e.note);
  const [sharing, setSharing] = useState(false);
  const dirty = what !== e.what || at !== e.at || where !== e.where || text !== e.note;
  // the society cards its numbers are on: the entry's own number, and a word's value in each cypher shown
  const nums = [...new Set([...(e.n !== null ? [e.n] : []), ...values.map((v) => v.v)])];
  const ties = nums.flatMap((n) => tiesOf(n).map((t) => ({ n, ...t })));
  // the entry as a card: what was seen, when, and (only if ticked in the sheet) where and the note
  const card: LogCard = { kind: "log", entry: e.kind, what: e.what, n: e.n, at: e.at.slice(0, 16), where: e.where || null, note: e.note || null };
  const save = () => {
    const r = readSighting(what);
    log.edit(e.id, { what: what.trim() || e.what, at, where: where.trim(), note: text.trim(), n: r.n, kind: r.kind === "phrase" && (e.kind === "dream" || e.kind === "note") ? e.kind : r.kind });
  };
  return (
    <div className="border-t border-line-soft px-4 py-3.5 flex flex-col gap-3">
      {(facts.length > 0 || values.length > 0) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {facts.map((f) => (
            <span key={f.text} className={`rounded-full border px-2.5 py-0.5 text-tiny ${f.kind === "maths" ? "border-line-ctrl text-ink-2" : "border-[#3ae1da55] text-[#9ff3ef]"}`}>
              {f.text}
            </span>
          ))}
          {values.map((v) =>
            // a word's value opens its Index page, when the Index has one
            inAlmanac(v.v) ? (
              <Link key={v.name} href={almanacHref({ value: v.v, cipher: v.name }) as never} title={`${v.v} in the Index`} className="rounded-full border border-line-ctrl px-2.5 py-0.5 text-tiny text-ink-3 no-underline hover:border-ink-3 hover:text-ink-1">
                <span className="font-mono" style={{ color: v.colour }}>
                  {v.v}
                </span>{" "}
                {v.name}
              </Link>
            ) : (
              <span key={v.name} className="rounded-full border border-line-ctrl px-2.5 py-0.5 text-tiny text-ink-3">
                <span className="font-mono" style={{ color: v.colour }}>
                  {v.v}
                </span>{" "}
                {v.name}
              </span>
            ),
          )}
        </div>
      )}
      {ties.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {ties.map((t) => (
            <Link
              key={`${t.n}-${t.society.key}-${t.row.ns.join("-")}`}
              href={societyHref(t.society.key) as never}
              title={t.row.why}
              style={{ "--soc": t.society.colour } as CSSProperties}
              className="rounded-full border border-[color-mix(in_srgb,var(--soc)_45%,transparent)] bg-[color-mix(in_srgb,var(--soc)_10%,transparent)] px-2.5 py-0.5 text-tiny text-ink-1 no-underline hover:border-[var(--soc)]"
            >
              <span className="font-mono text-[var(--soc)]">{t.n}</span> {t.society.name}
            </Link>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {e.n !== null && (
          <button type="button" className={miniBtn} onClick={() => onNumber(e.n!)}>
            Every {e.n} in my Log
          </button>
        )}
        {e.n !== null && inAlmanac(e.n) && (
          <Link href={almanacHref({ value: e.n }) as never} className={miniBtn}>
            {e.n} in the Index
          </Link>
        )}
        <button type="button" className={miniBtn} onClick={() => openInCalculator(e.n !== null && e.kind !== "phrase" ? String(e.n) : e.what)}>
          Open in the calculator
        </button>
        <button type="button" className={miniBtn} onClick={() => setSharing(true)}>
          Send to a chat
        </button>
      </div>
      {sharing && <ShareSheet card={card} onClose={() => setSharing(false)} />}
      <div className="grid gap-3 desk:grid-cols-2">
        <label className="flex flex-col gap-1">
          <span className={fieldLabel}>What</span>
          <input className={inputClass} value={what} onChange={(ev) => setWhat(ev.target.value)} maxLength={200} />
        </label>
        <label className="flex flex-col gap-1">
          <span className={fieldLabel}>When</span>
          <input type="datetime-local" className={inputClass} value={at} onChange={(ev) => setAt(ev.target.value || e.at)} />
        </label>
        <label className="flex flex-col gap-1 desk:col-span-2">
          <span className={fieldLabel}>Where</span>
          <input className={inputClass} value={where} onChange={(ev) => setWhere(ev.target.value)} maxLength={120} />
        </label>
        <label className="flex flex-col gap-1 desk:col-span-2">
          <span className={fieldLabel}>Note</span>
          <textarea className={`${inputClass} min-h-[88px] resize-y`} value={text} onChange={(ev) => setText(ev.target.value)} maxLength={4000} />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className={fieldLabel}>How it felt</span>
        <MoodPills value={e.mood} onChange={(mood) => log.edit(e.id, { mood })} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={primaryBtn} onClick={save} disabled={!dirty}>
          Save
        </button>
        <Confirm label="Delete" confirm="Delete this entry?" onConfirm={() => log.remove(e.id)} danger />
      </div>
    </div>
  );
}
