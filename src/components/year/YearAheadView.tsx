"use client";

import { MemberHead } from "@/components/nav/MemberHead";
import design from "@/components/nav/member.module.css";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent } from "react";
import { BirthCard } from "@/components/astro/BirthForm";
import { birthComplete, useBirthOf, useHydrated, usePeople, type Birth } from "@/components/astro/birth-store";
import { Skeleton } from "@/components/community/ui";
import { kept, MAX_KEPT, useKept } from "@/components/dates/kept-store";
import { SyncLine } from "@/components/legacy/ui";
import { ListSyncNote } from "@/components/ListSyncNote";
import { ReportView } from "@/components/reports/ReportView";
import { useSession } from "@/components/session-store";
import type { Chart } from "@/lib/astro/chart";
import { chartFor } from "@/lib/astro/from-birth";
import { datesSync } from "@/lib/account-lists/lists";
import { useBirthSync } from "@/lib/legacy/birth-sync";
import { MEANING } from "@/lib/numerology/core";
import { MAX_GOALS, MAX_TITLE, planner, usePlanner } from "@/lib/planner/store";
import { usePlannerSync, type PlannerSyncState } from "@/lib/planner/sync";
import { yearAhead } from "@/lib/reports/builders";
import { ordinal } from "@/lib/reports/common";
import { byDay, daysFrom, FILL_COLOUR, FILLS, isSpan, MAX_SPAN_DAYS, mineItems, readLabel, shows, spanEnd, spanWords, textRoom, writeLabel, type Fill } from "@/lib/year/items";
import { HOLIDAY_COLOUR, holidayItems } from "@/lib/year/holidays";
import { NUMBER_COLOUR, numbersOn, yearTurns } from "@/lib/year/numbers";
import { addDays, addMonths, dateOf, dayOf, daysInMonth, isPlainDay, longDay, monthKey, monthTitle, sameDayIn, shortDay, type Layer } from "@/lib/year/types";
import { AgendaList } from "./AgendaList";
import { DayPanel, PlanTray } from "./DayPanel";
import { HolidayRow } from "./HolidayRow";
import { carryOf, MonthGrid } from "./MonthGrid";
import type { Draft } from "./NoteEditor";
import { SkyLanes } from "./SkyLanes";
import { UndoToast, type Toast } from "./UndoToast";
import { useDragMove, type Carry } from "./useDragMove";
import { useYearData } from "./useYearData";
import { LAYERS, setYearView, useYearView, type YearTab, type YearView } from "./view-store";
import styles from "./year.module.css";

/*
 * Year ahead as a calendar you can live in: the personal numbers on every
 * day, the sky's dates and the slow planets' exact transits placed on
 * them, and your own notes and plans, which you can add, drag to another
 * day and undo. The old written report stays as the Text tab, so Save,
 * Copy and Saved reports keep working.
 */

// ---- the day, and whether the screen is wide enough for a side panel ------

let todayCache: string | null = null;
const todaySnap = () => {
  const d = dayOf(new Date());
  if (d !== todayCache) todayCache = d;
  return todayCache;
};
// the day changes at local midnight with the page open, or while it sat in a background tab
const subscribeToday = (cb: () => void) => {
  let timer = 0;
  const arm = () => {
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 2);
    timer = window.setTimeout(() => {
      cb();
      arm();
    }, next.getTime() - now.getTime());
  };
  arm();
  document.addEventListener("visibilitychange", cb);
  return () => {
    window.clearTimeout(timer);
    document.removeEventListener("visibilitychange", cb);
  };
};
const useToday = () => useSyncExternalStore(subscribeToday, todaySnap, () => null);

const DESK = "(min-width: 911px)";
const subscribeDesk = (cb: () => void) => {
  const m = window.matchMedia(DESK);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
const useIsDesk = () => useSyncExternalStore(subscribeDesk, () => window.matchMedia(DESK).matches, () => true);

const TABS: { id: YearTab; label: string }[] = [
  { id: "calendar", label: "Month" },
  { id: "agenda", label: "Agenda" },
  { id: "text", label: "Report" },
];

const LAYER_LOOK: Record<Layer, { label: string; colour: string }> = {
  // "personal" said plainly: these are the member's own day, month and year numbers
  numbers: { label: "Personal numbers", colour: "#a2ff57" },
  moon: { label: "Moon", colour: "#9cc8ff" },
  planets: { label: "Planets", colour: "#ffd65c" },
  eclipses: { label: "Eclipses & seasons", colour: "#6dffb8" },
  holidays: { label: "Holidays", colour: HOLIDAY_COLOUR },
  // "My Schedule": your own notes and plans
  mine: { label: "My Schedule", colour: "#ff8fc8" },
};

/** A legend swatch for each kind of key day, the bar of a note over several days, and the personal day number in the corner. */
function FillKey({ personal }: { personal: boolean }) {
  return (
    <p className={`m-0 ${styles.fillKey} print:hidden`}>
      {FILLS.map((f) => (
        <span key={f} className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className={styles.fillSwatch} style={{ "--c": FILL_COLOUR[f] } as CSSProperties} />
          {FILL_LABEL[f]}
        </span>
      ))}
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className={styles.barSwatch} />A note over several days
      </span>
      {personal && (
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className={styles.pdayKey}>
            5
          </span>
          Bottom corner: your personal day number
        </span>
      )}
    </p>
  );
}
const FILL_LABEL: Record<Fill, string> = { birthday: "Birthdays", note: "Your notes and plans", sky: "Sky dates" };

/**
 * Birth details first: the calendar's numbers, birthday and solar return
 * come from them. The form's Done opens the calendar; Skip shows it with
 * the sky and your notes only.
 */
function BirthFirst({ onOpenChange, onSkip }: { onOpenChange: (open: boolean) => void; onSkip: () => void }) {
  return (
    <section aria-labelledby="year-birth-first" className={`${styles.first} flex flex-col gap-3 max-w-[760px]`}>
      <div className="flex flex-col gap-1">
        <h2 id="year-birth-first" className="m-0 display text-[1.9rem] leading-none">
          Add your birth details first
        </h2>
        <p className="m-0 text-small text-ink-3">They put your personal numbers, your birthday and your solar return on every month. Press Done and your calendar opens.</p>
      </div>
      <BirthCard who="self" onOpenChange={onOpenChange} />
      <button type="button" className={`${styles.jump} self-start text-tiny`} onClick={onSkip}>
        Skip for now: just the sky and my notes
      </button>
    </section>
  );
}

export function YearAheadView() {
  const birth = useBirthOf("self");
  const ready = birthComplete(birth);
  const hydrated = useHydrated();
  const session = useSession();
  const sync = useBirthSync();
  // the first step: filling the birth form in (held open until its Done), or skipped for now
  const [setup, setSetup] = useState(false);
  const [skipped, setSkipped] = useState(false);
  // the birth form opened from the calendar's ✎
  const [editing, setEditing] = useState(false);
  const natal = useMemo(() => (ready ? chartFor(birth) : null), [ready, birth]);
  const today = useToday();
  const desktop = useIsDesk();
  const [expanded,setExpanded]=useState(true);
  const view = useYearView();
  const plannerState = usePlannerSync();
  const tab: YearTab = view.tab ?? "calendar";
  const desk=desktop && !(expanded && tab==="calendar");
  const report = useMemo(() => (ready && today && tab === "text" ? yearAhead(birth, dateOf(today)) : null), [ready, today, tab, birth]);
  // a signed-in member's details may still be on their way from the profile: wait for them before asking
  const waiting = !hydrated || (!ready && (session.status === "loading" || (session.status === "in" && (sync.status === "off" || sync.status === "loading"))));
  // the edit form opened from the ✎ stays put even while its details are half typed
  const first = !waiting && !editing && (setup || (!ready && !skipped));
  // after the first step or the birth form closes, the keyboard lands somewhere that is still there
  const [focusTo, setFocusTo] = useState({ sel: "", n: 0 });
  useEffect(() => {
    if (!focusTo.n) return;
    const r = requestAnimationFrame(() => (document.querySelector<HTMLElement>(focusTo.sel) ?? document.getElementById("year-title"))?.focus());
    return () => cancelAnimationFrame(r);
  }, [focusTo]);
  const focusLater = (sel: string) => setFocusTo((f) => ({ sel, n: f.n + 1 }));
  const openEdit = () => {
    setEditing(true);
    focusLater("#year-edit-form input, #year-edit-form select");
  };
  const closeEdit = () => {
    setEditing(false);
    // closed with the details still half done: that is a skip, not a reason to ask again
    if (!ready) setSkipped(true);
    focusLater("#year-edit-birth");
  };

  const pickTab = (t: YearTab) => setYearView({ tab: t });
  const onTabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = TABS.findIndex((t) => t.id === tab);
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = TABS[(i + step + TABS.length) % TABS.length].id;
    pickTab(next);
    document.getElementById(`year-tab-${next}`)?.focus();
  };

  return (
    <div className={`flex flex-col gap-4 ${styles.page}`}>
      <MemberHead page="calendar">
        {desktop && tab==="calendar" && !waiting && !first && <button type="button" className={design.jump+" print:hidden"} aria-label={expanded?"Show day panel":"Expand month"} onClick={()=>setExpanded(!expanded)}>{expanded?"Show day panel ◫":"Expand month ⤢"}</button>}
        {!waiting && !first && (
          <div role="tablist" aria-label="How to show the year" className={`${styles.tabs} print:hidden`} onKeyDown={onTabKey}>
            {TABS.map((t) => (
              <button key={t.id} id={`year-tab-${t.id}`} type="button" role="tab" aria-selected={tab === t.id} aria-controls="year-panel" tabIndex={tab === t.id ? 0 : -1} className={styles.tab} onClick={() => pickTab(t.id)}>
                {t.label}
              </button>
            ))}
          </div>
        )}
      </MemberHead>

      {waiting ? (
        <Skeleton rows={3} />
      ) : first ? (
        <BirthFirst
          onOpenChange={(o) => {
            setSetup(o);
            if (!o) focusLater("#year-title");
          }}
          onSkip={() => {
            setSkipped(true);
            setSetup(false);
            focusLater("#year-title");
          }}
        />
      ) : (
        <>
          {editing && (
            <div id="year-edit-form" className="flex flex-col gap-2 max-w-[760px] print:hidden">
              <BirthCard who="self" startOpen onOpenChange={(o) => !o && closeEdit()} />
              {!ready && (
                <button type="button" className={`${styles.jump} self-end text-tiny`} onClick={closeEdit}>
                  Close
                </button>
              )}
            </div>
          )}
          <div id="year-panel" role="tabpanel" aria-labelledby={`year-tab-${tab}`} className="flex flex-col gap-4">
            {!today ? (
              <Skeleton rows={3} />
            ) : tab === "text" ? (
              report ? <ReportView report={report} /> : <p className="m-0 text-small text-ink-3">Enter a date of birth to write the report.</p>
            ) : (
              <Board today={today} tab={tab} birth={birth} natal={natal} ready={ready} desk={desk} view={view} plannerState={plannerState} editing={editing} onEditBirth={editing ? closeEdit : openEdit} />
            )}
          </div>
          <p className="m-0 text-micro text-ink-4 print:hidden">Sky dates are computed. Readings are interpretation, not prediction: what you do with them is yours.</p>
        </>
      )}
    </div>
  );
}

// ---- the calendar and the agenda, with the day panel ----------------------

type BoardProps = { today: string; tab: YearTab; birth: Birth; natal: Chart | null; ready: boolean; desk: boolean; view: YearView; plannerState: PlannerSyncState; editing: boolean; onEditBirth: () => void };

function Board({ today, tab, birth, natal, ready, desk, view, plannerState, editing, onEditBirth }: BoardProps) {
  const keptList = useKept();
  const plan = usePlanner();
  const people = usePeople();
  const params = useSearchParams();
  const pathname = usePathname();

  // a link may carry the month (?m=) and the day (?d=); a day that doesn't exist is ignored, and a day alone opens its month
  const [selected, setSelected] = useState<string | null>(() => {
    const d = params.get("d");
    return isPlainDay(d) ? d : null;
  });
  const [month, setMonth] = useState(() => {
    const m = params.get("m");
    if (m && /^(19|2[01])\d{2}-(0[1-9]|1[0-2])$/.test(m)) return m;
    return selected ? monthKey(selected) : monthKey(today);
  });
  const [jumpYear, setJumpYear] = useState<number | null>(null);
  const monthTrigger = useRef<HTMLButtonElement>(null);
  const [focusDay, setFocusDay] = useState(() => (selected && monthKey(selected) === month ? selected : monthKey(today) === month ? today : `${month}-01`));
  const [sheet, setSheet] = useState(false);
  const [dir, setDir] = useState(0);
  const [pulse, setPulse] = useState(0);
  const [carry, setCarry] = useState<{ item: Carry; day: string } | null>(null);
  // the last day of the note being written over several days (picked by dragging across the days, Shift+click, or the panel's Until)
  const [until, setUntil] = useState<string | null>(null);
  // two clicks on the month pick the first and last day of one note: null when not picking, first null until the first click
  const [picking, setPicking] = useState<{ first: string | null } | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  // the live region: each message is a new child, so the same words said twice are read twice
  const [say, setSayState] = useState({ text: "", n: 0 });
  const setSay = useCallback((text: string) => setSayState((x) => ({ text, n: x.n + 1 })), []);
  const heading = useRef<HTMLHeadingElement>(null);
  // the day's note box: a day opened with a mouse, Enter or N puts the typing there
  const quick = useRef<HTMLInputElement>(null);
  const [typeNow, setTypeNow] = useState(0);
  useEffect(() => {
    if (typeNow) requestAnimationFrame(() => quick.current?.focus());
  }, [typeNow]);
  const sheetRef = useRef<HTMLDivElement>(null);
  const swipeDown = useRef<{ y: number; x: number } | null>(null);
  // what opened the phone's day sheet, for focus to go back to when it closes
  const opener = useRef<HTMLElement | null>(null);
  // after a change made from the day panel, focus goes to the panel's heading (the panel is rebuilt for its new day)
  const [refocus, setRefocus] = useState(0);
  useEffect(() => {
    if (!refocus) return;
    requestAnimationFrame(() => (document.getElementById("year-day-title") ?? document.querySelector<HTMLElement>('[role="gridcell"][tabindex="0"]'))?.focus());
  }, [refocus]);

  // the address keeps the month and the day, so a link or a reload lands on them
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    q.set("m", month);
    if (selected) q.set("d", selected);
    else q.delete("d");
    window.history.replaceState(null, "", `${pathname}?${q.toString()}`);
  }, [month, selected, pathname]);

  useEffect(() => {
    if (sheet) heading.current?.focus();
  }, [sheet]);

  // an undo may run after the month has changed: it reads the month from here
  const monthNow = useRef(month);
  useEffect(() => {
    monthNow.current = month;
  }, [month]);

  // ---- the data ----
  // this month and the next eleven: the agenda runs to the end of the twelfth (the month tiles are gone)
  const ahead = useMemo(() => Array.from({ length: 12 }, (_, i) => addMonths(monthKey(today), i)), [today]);
  const years = useMemo(() => [...new Set([Number(month.slice(0, 4)), Number(today.slice(0, 4)), Number(ahead[11].slice(0, 4))])], [month, today, ahead]);
  const data = useYearData(natal, birth, years);
  const from = `${Math.min(...years)}-01-01`;
  const to = `${Math.max(...years)}-12-31`;
  const mine = useMemo(() => mineItems(keptList, plan.goals, people, from, to), [keptList, plan.goals, people, from, to]);
  const holidays = useMemo(() => holidayItems(from, to), [from, to]);
  const all = useMemo(() => [...mine, ...holidays, ...data.items], [mine, holidays, data.items]);
  const shown = useMemo(() => all.filter((i) => shows(i, view.density, view.layers)), [all, view.density, view.layers]);
  const visible = useMemo(() => byDay(shown), [shown]);
  const everything = useMemo(() => byDay(all), [all]);
  const lanes = useMemo(
    () => (view.layers.planets ? [...data.lanes, ...data.transitLanes].filter((l) => view.density === "all" || l.tier === 1) : []),
    [data.lanes, data.transitLanes, view.density, view.layers.planets],
  );
  const comingUp = useMemo(
    () =>
      all
        // holidays have their own row over the month, so they don't crowd out the rest here
        .filter((i) => i.day >= today && i.tier === 1 && !i.faint && i.layer !== "holidays" && view.layers[i.layer])
        .sort((a, b) => a.day.localeCompare(b.day) || (a.time ?? "").localeCompare(b.time ?? ""))
        .slice(0, 6),
    [all, today, view.layers],
  );
  const undated = plan.goals.filter((g) => !g.targetDate && g.doneAt === null);

  // ---- telling ----
  const notify = useCallback(
    (text: string, undo?: () => void) => {
      const back = undo
        ? () => {
            undo();
            setSay("Undone.");
            setRefocus((x) => x + 1);
          }
        : undefined;
      setToast({ id: Date.now(), text, undo: back });
      setSay(undo ? `${text}. Undo available: Ctrl or Cmd+Z.` : text);
    },
    [setSay],
  );
  // after a move or its undo, the panel and the grid go where the thing went
  const follow = (day: string) => {
    setSelected(day);
    setFocusDay(day);
    const to = monthKey(day);
    if (to !== monthNow.current) {
      setDir(to > monthNow.current ? 1 : -1);
      setMonth(to);
    }
  };
  const closeToast = useCallback(() => setToast(null), []);
  // Ctrl or Cmd+Z undoes the last change while its toast shows (not while typing in a box)
  useEffect(() => {
    if (!toast?.undo) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== "z") return;
      const t = e.target as HTMLElement | null;
      // the quick-note box keeps the cursor after a save: empty, it lets the undo through
      const emptyQuick = t instanceof HTMLInputElement && t.dataset.quick === "fresh" && t.value === "";
      if (!emptyQuick && t?.closest("input, textarea, [contenteditable='true']")) return;
      e.preventDefault();
      toast.undo?.();
      setToast(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toast]);

  // ---- moving between months and days ----
  /** Shows another month and leaves the focused day alone (the caller has set it). */
  const turnTo = (m: string) => {
    if (m === month) return;
    setDir(m > month ? 1 : -1);
    setMonth(m);
  };
  /** The ‹ › buttons and a swipe: the focus lands on today in today's month, else on the same day of the month. */
  const goMonth = (m: string) => {
    setJumpYear(null);
    if (m === month) return;
    turnTo(m);
    setFocusDay((f) => (monthKey(today) === m ? today : sameDayIn(f, m)));
  };
  const focusCell = (day: string) => requestAnimationFrame(() => document.querySelector<HTMLElement>(`[role="gridcell"][data-day="${day}"]`)?.focus());
  const select = (day: string) => {
    setUntil(null);
    setSelected(day);
    setFocusDay(day);
    turnTo(monthKey(day));
    if (!desk) {
      opener.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
      setSheet(true);
    }
  };
  const closeSheet = () => {
    setSheet(false);
    const back = opener.current;
    opener.current = null;
    if (back?.isConnected) requestAnimationFrame(() => back.focus());
    else if (selected) focusCell(selected);
  };

  // ---- changing your own things ----
  const move = (c: Carry, day: string) => {
    if (!isPlainDay(day)) {
      setSay("That date can't be used. Pick a day from 1900 to 2199.");
      return;
    }
    if (c.source.type === "kept") {
      const k = kept.all().find((x) => x.id === c.source.id);
      if (!k || k.iso === day) return;
      const prev = k.iso;
      const was = k.label;
      // a note over several days moves whole: its last day by as many days as its first
      const { end, time, text } = readLabel(k.label);
      const last = spanEnd(k.iso, end);
      kept.redate(k.id, day);
      if (last) kept.relabel(k.id, writeLabel(text, time, addDays(last, daysFrom(prev, day))));
      notify(`Moved to ${shortDay(day)}`, () => {
        kept.redate(k.id, prev);
        if (last) kept.relabel(k.id, was);
        follow(prev);
      });
    } else {
      const g = planner.load().goals.find((x) => x.id === c.source.id);
      if (!g || g.targetDate === day) return;
      const prev = g.targetDate;
      planner.updateGoal(g.id, { targetDate: day });
      notify(`Moved to ${shortDay(day)}`, () => {
        planner.updateGoal(g.id, { targetDate: prev });
        if (prev) follow(prev);
      });
    }
    follow(day);
  };
  const remove = (id: string) => {
    const k = kept.all().find((x) => x.id === id);
    if (!k) return;
    kept.remove(id);
    notify("Note removed", () => kept.replace([...kept.all().filter((x) => x.id !== k.id), k]));
  };
  const done = (id: string, on: boolean) => {
    const before = planner.load().goals.find((g) => g.id === id);
    if (!before) return;
    planner.setDone(id, on);
    // undo puts back the very record, finished time and all (a fresh "done now" would lose when it was finished)
    notify(on ? "Marked done" : "Marked not done", () => {
      const p = planner.load();
      planner.replace({ ...p, goals: p.goals.map((g) => (g.id === id ? { ...g, doneAt: before.doneAt, updatedAt: new Date().toISOString() } : g)) });
    });
  };
  const save = (day: string, d: Draft): string | null => {
    if (!d.text.trim()) return "Write something first.";
    if (!isPlainDay(day)) return "That day can't hold a note.";
    if (d.kind === "plan") {
      if (d.text.trim().length > MAX_TITLE) return `That's ${d.text.trim().length - MAX_TITLE} too long: a plan's title holds ${MAX_TITLE} characters.`;
      if (planner.load().goals.length >= MAX_GOALS) return `${MAX_GOALS} plans is the most. Finish or remove one on the Planner.`;
      const g = planner.addGoal(d.text, day, d.detail);
      if (!g) return "That plan could not be added.";
      notify("Plan added", () => planner.removeGoal(g.id));
      return null;
    }
    // a note over several days: how many days after its first it runs (its first as shown: a yearly note's day this year)
    const len = d.end ? daysFrom(d.from ?? day, d.end) : 0;
    if (d.end && (!isPlainDay(d.end) || len < 1)) return "The last day has to come after the first.";
    if (len > MAX_SPAN_DAYS) return `A note can cover a year at most (${MAX_SPAN_DAYS} days).`;
    const room = textRoom(d.time || undefined, len ? d.end : undefined);
    if (d.text.trim().length > room) return `That's ${d.text.trim().length - room} too long: a note holds ${room} characters. Make it a plan for more room.`;
    if (d.editing) {
      // an edit keeps the note's id and kind (a new id would leave the old one on the account's other devices)
      const k = kept.all().find((x) => x.id === d.editing!.id);
      if (!k) return "That note has gone.";
      const was = k.label;
      kept.relabel(k.id, writeLabel(d.text, d.time || undefined, len ? addDays(k.iso, len) : undefined));
      notify("Note saved", () => kept.relabel(k.id, was));
      return null;
    }
    if (kept.all().length >= MAX_KEPT) return `${MAX_KEPT} kept dates is the most. Remove some on the Dates page.`;
    const id = kept.add(day, writeLabel(d.text, d.time || undefined, len ? addDays(day, len) : undefined), d.kind === "yearly" ? "y" : "n");
    if (!id) return "That note could not be added.";
    setUntil(null);
    notify(len ? `Added across ${len + 1} days${d.kind === "yearly" ? ", every year" : ""}` : d.kind === "yearly" ? "Added for every year" : "Note added", () => kept.remove(id));
    return null;
  };

  // ---- dragging, and carrying with the keyboard ----
  const { drag, holding, ghostRef, onPointerDown } = useDragMove({
    onDrop: move,
    onTurn: (to) => goMonth(to === "prev" ? addMonths(month, -1) : to === "next" ? addMonths(month, 1) : to),
    // a drag from the phone's day sheet: the sheet and its scrim step aside so the days can be dropped on
    onBegin: () => {
      if (!desk) setSheet(false);
    },
  });
  const pickUp = (c: Carry) => {
    const day = c.day ?? (selected && monthKey(selected) === month ? selected : focusDay);
    if (tab !== "calendar") setYearView({ tab: "calendar" });
    setSheet(false);
    setCarry({ item: c, day });
    setFocusDay(day);
    turnTo(monthKey(day));
    setSay(`Picked up ${c.title}. Arrow keys choose a day, Enter drops it there, Escape cancels.`);
    focusCell(day);
  };
  const onNav = (day: string) => {
    setFocusDay(day);
    turnTo(monthKey(day));
    if (picking?.first && !carry) {
      const [a, b] = day < picking.first ? [day, picking.first] : [picking.first, day];
      setSay(a === b ? `${longDay(day)}, the first day` : `${spanWords(a, b)}. Enter picks it.`);
    }
    if (carry) {
      setCarry({ ...carry, day });
      setSay(`${carry.item.title}: ${longDay(day)}`);
    }
  };
  const onEnter = (day: string, _el: HTMLElement, type: boolean) => {
    if (picking && !carry) return pickDay(day);
    if (carry) {
      move(carry.item, day);
      setCarry(null);
      return;
    }
    select(day);
    // on a computer the day's note box takes the typing straight away; a phone's sheet opens on its heading
    if (type && desk) setTypeNow((x) => x + 1);
  };
  const onEscape = () => {
    if (picking && !carry) {
      stopPicking();
      return;
    }
    if (!carry) return;
    setCarry(null);
    setSay("Put back where it was.");
  };
  /** Days picked by dragging across them or Shift+click: the first opens, with the note box set to run to the last. */
  const pickRange = (a: string, b: string) => {
    const [first, last0] = a < b ? [a, b] : [b, a];
    const last = daysFrom(first, last0) > MAX_SPAN_DAYS ? addDays(first, MAX_SPAN_DAYS) : last0;
    setPicking(null);
    select(first);
    setUntil(last);
    if (desk) setTypeNow((x) => x + 1);
    setSay(`${spanWords(first, last)} picked. Name them and press Enter to add a note across them.`);
  };
  /** Pick two dates: the next click on the month is the first day (or, from the panel's Several days, the last). */
  const startPicking = (first: string | null) => {
    setCarry(null);
    setPicking({ first });
    if (!first) setUntil(null);
    // on a phone the day sheet covers the month: it steps aside for the clicks
    setSheet(false);
    setSay(first ? `Now click the last day for the note from ${longDay(first)}. Escape stops.` : "Click the first day, then the last. Escape stops.");
  };
  const stopPicking = () => {
    setPicking(null);
    setSay("Stopped picking days.");
  };
  /** A click (or Enter) on a day while picking two dates. */
  const pickDay = (day: string) => {
    if (!picking) return;
    if (!picking.first) {
      // the first day: lit and shown in the panel, the month stays put for the second click
      setPicking({ first: day });
      setUntil(null);
      setSelected(day);
      setFocusDay(day);
      turnTo(monthKey(day));
      setSay(`${longDay(day)} is the first day. Now click the last.`);
      return;
    }
    const first = picking.first;
    if (day === first) {
      // the same day twice: a note on that one day
      setPicking(null);
      select(day);
      if (desk) setTypeNow((x) => x + 1);
      return;
    }
    // the two days in either order; the month stays on the day just clicked (it may be a later month than the first)
    const [a, b0] = day < first ? [day, first] : [first, day];
    const b = daysFrom(a, b0) > MAX_SPAN_DAYS ? addDays(a, MAX_SPAN_DAYS) : b0;
    setPicking(null);
    setSelected(a);
    setUntil(b);
    setFocusDay(day);
    if (desk) setTypeNow((x) => x + 1);
    else {
      opener.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
      setSheet(true);
    }
    setSay(`${spanWords(a, b)} picked. Name them and press Enter to add a note across them.`);
  };
  // Escape stops picking from anywhere but a box being typed in
  useEffect(() => {
    if (!picking) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // a box being typed in keeps its own Escape (the Several days tick box doesn't)
      const t = e.target;
      const typing = t instanceof HTMLTextAreaElement || (t instanceof HTMLInputElement && !["checkbox", "radio", "button", "submit"].includes(t.type)) || (t instanceof HTMLElement && t.isContentEditable);
      if (typing) return;
      setPicking(null);
      setSay("Stopped picking days.");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [picking, setSay]);
  const dropDay = drag?.over?.startsWith("day:") ? drag.over.slice(4) : (carry?.day ?? null);
  const carriedKey = drag?.item.key ?? carry?.item.key ?? null;

  // ---- the month's numbers ----
  const last = `${month}-${String(daysInMonth(month)).padStart(2, "0")}`;
  const nStart = ready ? numbersOn(birth.date, `${month}-01`) : null;
  const nEnd = ready ? numbersOn(birth.date, last) : null;
  const turn = ready && nStart && nEnd && nStart.month !== nEnd.month ? yearTurns(birth.date, `${month}-01`, last)[0] : null;
  const panelDay = selected ?? today;
  // the agenda runs to the last day of the twelfth month
  const agendaEnd = `${ahead[11]}-${String(daysInMonth(ahead[11])).padStart(2, "0")}`;
  const panelLanes = lanes.filter((l) => l.start <= panelDay && l.end >= panelDay);

  const panel = (
    <DayPanel
      key={panelDay}
      day={panelDay}
      items={everything.get(panelDay) ?? []}
      lanes={panelLanes}
      birthIso={ready ? birth.date : null}
      kept={keptList}
      headingId="year-day-title"
      headingRef={heading}
      quickRef={quick}
      onBack={desk ? () => focusCell(panelDay) : undefined}
      carriedKey={carriedKey}
      holding={holding}
      onMove={(c, d) => {
        move(c, d);
        setRefocus((x) => x + 1);
      }}
      onPickUp={pickUp}
      onRemove={(id) => {
        remove(id);
        setRefocus((x) => x + 1);
      }}
      onDone={done}
      onSave={save}
      until={until}
      onUntil={(d) => {
        setUntil(d);
        if (d === null) setPicking(null);
      }}
      onSeveral={(on) => {
        if (on) {
          setUntil(addDays(panelDay, 1));
          startPicking(panelDay);
        } else {
          setUntil(null);
          setPicking(null);
        }
      }}
      onPointerDown={onPointerDown}
      onClose={desk ? undefined : closeSheet}
    />
  );
  const tray = <PlanTray goals={undated} holding={holding} carriedKey={carriedKey} onPointerDown={onPointerDown} onMove={move} onPickUp={pickUp} />;

  const onSheetKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      closeSheet();
      return;
    }
    if (e.key !== "Tab" || !sheetRef.current) return;
    // the heading holds focus when the sheet opens but is not a tab stop: Shift+Tab from it wraps to the end
    const f = [...sheetRef.current.querySelectorAll<HTMLElement>('button, a[href], input, textarea, select, [tabindex="0"]')].filter((x) => !x.hasAttribute("disabled") && x.tabIndex >= 0);
    if (f.length === 0) return;
    const i = f.indexOf(document.activeElement as HTMLElement);
    if (e.shiftKey && i <= 0) {
      e.preventDefault();
      f[f.length - 1].focus();
    } else if (!e.shiftKey && i === f.length - 1) {
      e.preventDefault();
      f[0].focus();
    }
  };

  return (
    <>
      {/* no personal-year line over the months; the birth details are edited from the ✎ at the end of the chips */}
      {!ready && (
        <p className="m-0 text-small text-ink-3 print:hidden">
          No birth details yet, so no personal numbers or birthday.{" "}
          <button id="year-edit-birth" type="button" className={styles.jump} onClick={onEditBirth} aria-expanded={editing} aria-controls={editing ? "year-edit-form" : undefined}>
            Add them
          </button>
        </p>
      )}

      <details className={styles.layers+" print:hidden"}>
        <summary>
          <span>Calendar layers</span>
          <span className={styles.dots}>{LAYERS.filter(l=>view.layers[l]).map(l=><i key={l} title={LAYER_LOOK[l].label} style={{background:LAYER_LOOK[l].colour}}/>)}</span>
          <span>{view.density==="key"?"Key dates":"Everything"} · {view.layers.holidays?"Holidays on":"Holidays off"}</span>
        </summary>
      {view.layers.holidays && <HolidayRow today={today} onPick={select} />}

      <div className={`${styles.chipRow} print:hidden`} role="group" aria-label="What to show">
        <button type="button" className={styles.chip} aria-pressed={view.density === "key"} style={{ "--c": "#a2ff57" } as CSSProperties} onClick={() => setYearView({ density: "key" })}>
          Key dates
        </button>
        <button type="button" className={styles.chip} aria-pressed={view.density === "all"} style={{ "--c": "#a2ff57" } as CSSProperties} onClick={() => setYearView({ density: "all" })}>
          Everything
        </button>
        <span aria-hidden="true" className="text-ink-5 px-1">
          |
        </span>
        {LAYERS.map((l) => (
          <button key={l} type="button" className={styles.chip} aria-pressed={view.layers[l]} style={{ "--c": LAYER_LOOK[l].colour } as CSSProperties} onClick={() => setYearView({ layers: { ...view.layers, [l]: !view.layers[l] } })}>
            {LAYER_LOOK[l].label}
          </button>
        ))}
        {ready && (
          <button
            id="year-edit-birth"
            type="button"
            className={styles.edit}
            onClick={onEditBirth}
            aria-expanded={editing}
            aria-controls={editing ? "year-edit-form" : undefined}
            aria-label="Edit your birth details"
            title="Edit your birth details"
          >
            ✎
          </button>
        )}
      </div>

      </details>
      <div className={styles.layout} data-wide={!desk||undefined}>
        <div className="flex flex-col gap-4 min-w-0">
          {tab === "calendar" ? (
            <>
              <div className={styles.monthHead}>
                <div className="min-w-0">
                  <h2 id="year-month-title" className="m-0 display text-[2.2rem] leading-none">
                    <button className={styles.monthTrigger} ref={monthTrigger} type="button" aria-expanded={jumpYear!==null} title="Jump to month" onClick={()=>setJumpYear(jumpYear===null?Number(month.slice(0,4)):null)}>
                      {monthTitle(month)} <span aria-hidden="true">⌄</span>
                    </button>
                  </h2>
                  {nStart && (
                    <p className="m-0 mt-1 text-small text-ink-3">
                      Personal month{" "}
                      <strong className="font-mono" style={{ color: NUMBER_COLOUR[nStart.month] }}>
                        {nStart.month}
                      </strong>
                      , {MEANING[nStart.month]?.title.toLowerCase()}
                      {turn && nEnd ? (
                        <>
                          , then{" "}
                          <strong className="font-mono" style={{ color: NUMBER_COLOUR[nEnd.month] }}>
                            {nEnd.month}
                          </strong>{" "}
                          from the {ordinal(Number(turn.day.slice(8, 10)))} as your year turns
                        </>
                      ) : null}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 print:hidden">
                  <button type="button" className={styles.pickBtn} aria-pressed={picking !== null} onClick={() => (picking ? stopPicking() : startPicking(null))}>
                    {picking ? "Stop picking" : "Pick 2 dates"}
                  </button>
                  <button type="button" className={styles.navBtn} data-turn="prev" aria-label="Previous month" onClick={() => goMonth(addMonths(month, -1))}>
                    ‹
                  </button>
                  <button
                    type="button"
                    className="rounded-full border border-line-ctrl bg-raised text-ink-2 text-tiny px-[1em] py-[0.55em] cursor-pointer hover:text-ink-1"
                    onClick={() => {
                      goMonth(monthKey(today));
                      setFocusDay(today);
                      setPulse((x) => x + 1);
                    }}
                  >
                    Today
                  </button>
                  <button type="button" className={styles.navBtn} data-turn="next" aria-label="Next month" onClick={() => goMonth(addMonths(month, 1))}>
                    ›
                  </button>
                </div>
              </div>

              {jumpYear!==null && (
                <div className={styles.monthPicker} role="group" aria-label="Jump to month" onKeyDown={e=>{
                  if(e.key==="Escape"){setJumpYear(null);monthTrigger.current?.focus()}
                }}>
                  <div>
                    <button type="button" aria-label="Previous year" disabled={jumpYear<=1900} onClick={()=>setJumpYear(jumpYear-1)}>‹</button>
                    <strong aria-live="polite">{jumpYear}</strong>
                    <button type="button" aria-label="Next year" disabled={jumpYear>=2199} onClick={()=>setJumpYear(jumpYear+1)}>›</button>
                  </div>
                  {Array.from({length:12},(_,i)=>{
                    const target=jumpYear+"-"+String(i+1).padStart(2,"0");
                    return <button type="button" key={target} aria-pressed={month===target} aria-label={monthTitle(target)} onClick={()=>{goMonth(target);monthTrigger.current?.focus()}}>{monthTitle(target).slice(0,3)}</button>
                  })}
                </div>
              )}
              {picking && (
                <p className={`${styles.pickHint} print:hidden`}>
                  <span aria-hidden="true">◆</span>
                  <span className="min-w-0">
                    {picking.first ? (
                      <>
                        From <strong>{shortDay(picking.first)}</strong>: now click the last day.
                      </>
                    ) : (
                      "Click the first day, then the last. The note covers both and every day between."
                    )}
                  </span>
                  <button type="button" className={styles.jump} onClick={stopPicking}>
                    Cancel
                  </button>
                </p>
              )}

              <div className="print:hidden">
                <MonthGrid
                  month={month}
                  today={today}
                  selected={selected}
                  focusDay={focusDay}
                  byDay={visible}
                  birthIso={ready ? birth.date : null}
                  lifePath={ready ? (numbersOn(birth.date, today)?.lifePath ?? null) : null}
                  showNumbers={view.layers.numbers}
                  dir={dir}
                  pulse={pulse}
                  dropDay={dropDay}
                  carriedKey={carriedKey}
                  holding={holding}
                  dragging={drag !== null}
                  onNav={onNav}
                  onEnter={onEnter}
                  onEscape={onEscape}
                  onPickUp={(day) => {
                    const c = (visible.get(day) ?? []).map(carryOf).find(Boolean);
                    if (c) pickUp(c);
                    else setSay("Nothing on this day can move. Add a note to it instead.");
                  }}
                  onSwipe={(d) => goMonth(addMonths(month, d))}
                  onPointerDown={onPointerDown}
                  range={selected && until ? [selected, until] : null}
                  onRange={pickRange}
                  pickFrom={picking?.first ?? null}
                />
              </div>
              <FillKey personal={ready && view.layers.numbers} />


              <section aria-label="Slow transits this month" className="flex flex-col gap-2 print:hidden">
                <p className="m-0 microcap">In the sky this month</p>
                {data.pending && lanes.length === 0 ? <Skeleton rows={2} lines={1} bare /> : <SkyLanes month={month} lanes={lanes} onPick={select} />}
                {data.pending && <p className="m-0 text-micro text-ink-4">Working out the sky…</p>}
              </section>

              <section aria-labelledby="year-coming" className="flex flex-col gap-2">
                <h2 id="year-coming" className="m-0 microcap">
                  Coming up
                </h2>
                {comingUp.length === 0 ? (
                  <p className="m-0 text-small text-ink-3">{data.pending ? "Working it out…" : "No key dates ahead under these layers."}</p>
                ) : (
                  <ul className="m-0 p-0 list-none flex flex-col gap-1">
                    {comingUp.map((i) => (
                      <li key={i.key}>
                        <button type="button" className={styles.agendaRow} onClick={() => select(i.day)}>
                          <span className="text-ink-4 text-tiny w-[6.5em] flex-none">{shortDay(i.day)}</span>
                          <span aria-hidden="true" style={{ color: i.colour }}>
                            {i.glyph}
                          </span>
                          <span className="min-w-0">
                            {i.title}
                            {isSpan(i) && <span className="text-ink-4 text-tiny"> · to {shortDay(i.end)}</span>}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <div className="hidden print:block">
                <AgendaList from={today} to={agendaEnd} byDay={visible} onPick={select} />
              </div>
            </>
          ) : (
            <AgendaList from={today} to={agendaEnd} byDay={visible} onPick={select} />
          )}
          {!desk && tray}
          <p className="m-0 text-micro text-ink-4 print:hidden flex flex-col gap-1">
            <ListSyncNote sync={datesSync} thing="your notes" />
            <SyncLine state={plannerState} offText="Plans are kept in this browser." />
          </p>
        </div>

        {desk && (
          <aside className={`${styles.side} flex flex-col gap-4 print:hidden`} aria-label="The day">
            {panel}
            {tray}
          </aside>
        )}
      </div>

      {!desk && sheet && (
        <>
          <div className={styles.scrim} aria-hidden="true" onClick={closeSheet} />
          <div
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="year-day-title"
            className={styles.sheet}
            onKeyDown={onSheetKey}
            onPointerDownCapture={(e) => {
              // set or cleared on every press, so an old start can't close the sheet on a later tap
              swipeDown.current = sheetRef.current && sheetRef.current.scrollTop <= 0 ? { y: e.clientY, x: e.clientX } : null;
            }}
            onPointerCancel={() => {
              swipeDown.current = null;
            }}
            onPointerUp={(e) => {
              const s = swipeDown.current;
              swipeDown.current = null;
              if (s && !drag && !holding && e.clientY - s.y > 70 && Math.abs(e.clientY - s.y) > 1.5 * Math.abs(e.clientX - s.x)) closeSheet();
            }}
          >
            <div className={styles.grab} aria-hidden="true" />
            {panel}
            <UndoToast inline toast={toast} onClose={closeToast} />
          </div>
        </>
      )}

      {drag && (
        <div ref={ghostRef} className={styles.ghost} style={{ "--c": drag.item.colour } as CSSProperties} aria-hidden="true">
          {drag.item.title}
        </div>
      )}
      <p className="sr-only" aria-live="polite">
        <span key={say.n}>{say.text}</span>
      </p>
      {!(sheet && !desk) && <UndoToast toast={toast} onClose={closeToast} />}
    </>
  );
}
