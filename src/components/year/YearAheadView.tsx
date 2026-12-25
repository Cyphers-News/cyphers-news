"use client";

import { MemberHead } from "@/components/nav/MemberHead";
import design from "@/components/nav/member.module.css";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent } from "react";
import { BirthCard } from "@/components/astro/BirthForm";
import { birthComplete, useBirthOf, useHydrated, usePeople, type Birth } from "@/components/astro/birth-store";
import { Skeleton } from "@/components/community/ui";
import { isDateRow, kept, KEPT_FULL, MAX_KEPT, useKept } from "@/components/dates/kept-store";
import { SyncLine } from "@/components/legacy/ui";
import { useReducedMotion } from "@/components/legion/rail";
import { ListSyncNote } from "@/components/ListSyncNote";
import { ReportView } from "@/components/reports/ReportView";
import { useSession } from "@/components/session-store";
import type { Chart } from "@/lib/astro/chart";
import { GOLD } from "@/lib/astro/colours";
import { chartFor } from "@/lib/astro/from-birth";
import { datesSync } from "@/lib/account-lists/lists";
import { useListSync } from "@/lib/account-lists/sync";
import { useBirthSync } from "@/lib/legacy/birth-sync";
import { MEANING } from "@/lib/numerology/core";
import { MAX_GOALS, MAX_TITLE, planner, usePlanner } from "@/lib/planner/store";
import { usePlannerSync, type PlannerSyncState } from "@/lib/planner/sync";
import { yearAhead } from "@/lib/reports/builders";
import { ordinal } from "@/lib/reports/common";
import { byDay, daysFrom, inMonth, isSpan, MAX_SPAN_DAYS, mineItems, readLabel, shows, spanEnd, spanWords, textRoom, writeLabel, type MonthKey } from "@/lib/year/items";
import { HOLIDAY_COLOUR, holidayItems } from "@/lib/year/holidays";
import type { Mark } from "@/lib/year/label";
import { baseOf, brandNamed, colourFor, inkOn, kitOf, litOf, suggestBrands, type Mode, type Paint } from "@/lib/year/look";
import { NUMBER_COLOUR, numbersOn, yearTurns } from "@/lib/year/numbers";
import { ICE } from "@/lib/year/sky";
import { addDays, addMonths, dateOf, dayOf, daysInMonth, isPlainDay, longDay, monthKey, monthTitle, sameDayIn, shortDay, type CalItem, type Layer } from "@/lib/year/types";
import { AgendaList } from "./AgendaList";
import { ColourInvite, ColourPanel, showColours, type Worn } from "./ColourPanel";
import { DayPanel, PlanTray } from "./DayPanel";
import { draftsFrom, isKept, readTicked, readyDrafts, withDrafts, writeTicked, type BrandDraft } from "./drafts";
import { EntryMark } from "./EntryMark";
import { HolidayRow } from "./HolidayRow";
import { calendarLook, useLook, type CalendarLook } from "./look-store";
import { carryOf, MonthGrid } from "./MonthGrid";
import type { Draft } from "./NoteEditor";
import { paintVars } from "./paint";
import { SkyLanes } from "./SkyLanes";
import { UndoToast, type Toast } from "./UndoToast";
import { createUnsaved, type UnsavedDays } from "./unsaved";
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

/** The layers by name, each with its colour (your own things have the mode's: layerColour). */
const LAYER_LOOK: Record<Layer, { label: string; colour?: string }> = {
  // "personal" said plainly: these are the member's own day, month and year numbers
  numbers: { label: "Personal numbers", colour: "#a2ff57" },
  moon: { label: "Moon", colour: "#9cc8ff" },
  planets: { label: "Planets", colour: "#ffd65c" },
  eclipses: { label: "Eclipses & seasons", colour: "#6dffb8" },
  holidays: { label: "Holidays", colour: HOLIDAY_COLOUR },
  // "My Schedule": your own notes and plans
  mine: { label: "My Schedule" },
};
const layerColour = (l: Layer, mode: Mode) => LAYER_LOOK[l].colour ?? litOf(baseOf(mode));

/** What the colours of this month say (a brand each): only what is in it, so nothing is explained that isn't there. */
function FillKey({ has, mode, personal }: { has: MonthKey; mode: Mode; personal: boolean }) {
  const colours = [
    ...has.brands,
    ...(has.own ? [{ name: has.brands.length ? "Your other notes" : "Your notes and plans", colour: baseOf(mode) }] : []),
    ...(has.birthday ? [{ name: "Birthday", colour: GOLD }] : []),
    ...(has.sky ? [{ name: "Sky date", colour: ICE }] : []),
  ];
  if (!colours.length && !has.bars && !personal) return null;
  return (
    <p className={`m-0 ${styles.fillKey} print:hidden`}>
      {/* by their place: a brand can be called Birthday too */}
      {colours.map((c, i) => (
        <span key={i} className="inline-flex items-center gap-1.5 max-w-full">
          <span aria-hidden="true" className={styles.fillSwatch} style={paintVars(c.colour)} />
          <span className={styles.keyName}>{c.name}</span>
        </span>
      ))}
      {has.bars && (
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className={styles.barSwatch} />A note over several days
        </span>
      )}
      {personal && (
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className={styles.pdayKey}>
            5
          </span>
          {/* not "corner": on a phone it stands in the middle (found 25 Dec) */}
          At the bottom: your personal day number
        </span>
      )}
    </p>
  );
}

/** The words of everything the member has put on the calendar themselves, and the look each was given by hand. */
function ownEntries(rows: { id: string; label: string }[], goals: { id: string; title: string }[], plans: Paint["plans"]): { text: string; mark?: Mark }[] {
  return [...rows.filter((k) => isDateRow(k.id)).map((k) => readLabel(k.label)), ...goals.map((g) => ({ text: g.title, mark: plans.get(g.id) }))];
}

/** "Colours", with three dots of the ones in use. `busy`: pressed, and waiting for the account to say which are theirs already. */
function ColoursButton({ look, open, busy, onPress }: { look: CalendarLook; open: boolean; busy: boolean; onPress: () => void }) {
  const dots = [...new Set([baseOf(look.mode), ...look.brands.map((b) => b.colour), ...kitOf(look).colours.map((c) => c.hex)])].slice(0, 3);
  return (
    <button id="year-colours-open" type="button" className={styles.coloursBtn} aria-expanded={open} aria-busy={busy || undefined} aria-controls={open ? "year-colours" : undefined} onClick={onPress}>
      Colours
      <span aria-hidden="true" className={styles.coloursDots}>
        {dots.map((c) => (
          <i key={c} style={paintVars(c)} />
        ))}
      </span>
    </button>
  );
}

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
  const look = useLook();
  // Colours is open while there are drafts (none is a list of its own): the brands found in their notes and the ones being added
  const [drafts, setDrafts] = useState<BrandDraft[] | null>(null);
  const [wanted, setWanted] = useState(false);
  /** Colours' drafts change, or it closes (null). */
  const changeDrafts = useCallback((next: BrandDraft[] | null) => {
    setWanted(false);
    setDrafts(next);
    if (next) return;
    writeTicked([]);
    setYearView({ setup: false });
  }, []);
  // left with ticked ones it opens again after a reload, the same ones ticked, or the calendar would lose the colours it was wearing
  useEffect(() => {
    if (!drafts) return;
    const ready = readyDrafts(look, drafts);
    writeTicked(ready);
    setYearView({ setup: ready.length > 0 });
  }, [drafts, look]);
  // a signed-in member's colours may still be on their way from the account: until they are here there is no telling which brands are theirs already
  // (Colours pressed before then offered them again, and saved its own colours over theirs)
  const listState = useListSync(datesSync);
  const known = session.status === "out" || (session.status === "in" && listState.status !== "off" && listState.status !== "loading");
  const opening = !drafts && (wanted || view.setup);
  useEffect(() => {
    if (!opening || !known) return;
    const r = requestAnimationFrame(() => {
      const now = calendarLook.now();
      const next = draftsFrom(now, ownEntries(kept.all(), planner.load().goals, now.plans).map((e) => e.text), view.setup ? readTicked() : null);
      // opening by itself with nothing left to keep (kept meanwhile on another device, or ticked by someone else who used this browser): it stays closed
      changeDrafts(wanted || readyDrafts(now, next).length > 0 ? next : null);
    });
    return () => cancelAnimationFrame(r);
  }, [opening, known, wanted, view.setup, changeDrafts]);
  // words typed on a day and not added yet
  const [unsaved] = useState(createUnsaved);
  const base = baseOf(look.mode);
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
    <div className={`flex flex-col gap-4 ${styles.page}`} style={{ "--tone": base, "--tone-ink": inkOn(base), "--tone-lit": litOf(base) } as CSSProperties}>
      <MemberHead page="calendar" tone={litOf(base)}>
        {!waiting && !first && tab !== "text" && <ColoursButton look={look} open={drafts !== null} busy={wanted && !known} onPress={() => (drafts ? document.getElementById("year-colours-close")?.click() : setWanted(true))} />}
        {desktop && tab==="calendar" && !waiting && !first && <button type="button" className={`${design.jump} ${styles.expand}`} aria-label={expanded?"Show day panel":"Expand month"} onClick={()=>setExpanded(!expanded)}>{expanded?"Show day panel ◫":"Expand month ⤢"}</button>}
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
              <Board
                today={today}
                tab={tab}
                birth={birth}
                natal={natal}
                ready={ready}
                desk={desk}
                roomy={desktop}
                view={view}
                look={look}
                drafts={drafts}
                asking={known && !opening}
                onDrafts={changeDrafts}
                onColours={() => setWanted(true)}
                unsaved={unsaved}
                plannerState={plannerState}
                editing={editing}
                onEditBirth={editing ? closeEdit : openEdit}
              />
            )}
          </div>
          <p className="m-0 text-micro text-ink-4 print:hidden">Sky dates are computed. Readings are interpretation, not prediction: what you do with them is yours.</p>
        </>
      )}
    </div>
  );
}

// ---- the calendar and the agenda, with the day panel ----------------------

type BoardProps = {
  today: string;
  tab: YearTab;
  birth: Birth;
  natal: Chart | null;
  ready: boolean;
  /** The day panel stands beside the month. */
  desk: boolean;
  /** A computer's width, whether the panel stands beside the month or not. */
  roomy: boolean;
  view: YearView;
  look: CalendarLook;
  /** The brands on their way in while Colours is open; null when it is closed. */
  drafts: BrandDraft[] | null;
  /** The account's colours are here, so the calendar may ask about them. */
  asking: boolean;
  onDrafts: (next: BrandDraft[] | null) => void;
  onColours: () => void;
  unsaved: UnsavedDays;
  plannerState: PlannerSyncState;
  editing: boolean;
  onEditBirth: () => void;
};

function Board({ today, tab, birth, natal, ready, desk, roomy, view, look, drafts, asking, onDrafts, onColours, unsaved, plannerState, editing, onEditBirth }: BoardProps) {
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
  /** The last day of the note being written on `day`, or none: it is put by with that day's words, so the day gives back both. */
  const untilOn = (day: string, last: string | null) => {
    setUntil(last);
    unsaved.keep(day, { until: last });
  };
  // two clicks on the month pick the first and last day of one note: null when not picking, first null until the first click
  const [picking, setPicking] = useState<{ first: string | null } | null>(null);
  // the day whose note asked for Colours: it opens again when they close
  const [backTo, setBackTo] = useState<string | null>(null);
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
  // while Colours is open the calendar wears the ticked brands already: it is the preview
  const paint = useMemo(() => (drafts ? { ...look, brands: withDrafts(look, readyDrafts(look, drafts)) } : look), [look, drafts]);
  const mine = useMemo(() => mineItems(keptList, plan.goals, people, from, to, paint), [keptList, plan.goals, people, from, to, paint]);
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
  const monthHas = useMemo(() => inMonth(visible, month, baseOf(look.mode)), [visible, month, look.mode]);
  // how many of their entries each brand is on, for its row in Colours (the unticked ones too: that is what a tick would paint)
  const worn = useMemo(() => {
    const count = new Map<string, Worn>();
    if (!drafts) return count;
    const brands = withDrafts(look, drafts);
    for (const { text, mark } of ownEntries(keptList, plan.goals, look.plans)) {
      const { brand, byHand } = colourFor(text, mark, { mode: look.mode, brands });
      const named = brand ?? (byHand ? brandNamed(text, brands) : null);
      if (!named) continue;
      const had = count.get(named.key) ?? { on: 0, own: 0 };
      count.set(named.key, brand ? { ...had, on: had.on + 1 } : { ...had, own: had.own + 1 });
    }
    return count;
  }, [drafts, look, keptList, plan.goals]);
  const reduced = useReducedMotion();
  const still = !look.fx || reduced;

  // ---- telling ----
  /** `stay`: its undo leaves the focus where it is (Colours, a card's Style), `run` names what a run of presses is changing, and `button` is for a way back that isn't an Undo. */
  const notify = useCallback(
    (text: string, undo?: () => void, { stay = false, run, button }: { stay?: boolean; run?: Toast["run"]; button?: string } = {}) => {
      const back = undo
        ? () => {
            setSay(button ? "Kept." : "Undone.");
            undo();
            if (!stay) setRefocus((x) => x + 1);
          }
        : undefined;
      setToast({ id: Date.now(), text, undo: back, run, button });
      setSay(undo ? `${text}. ${button ? `${button}:` : "Undo available:"} Ctrl or Cmd+Z.` : text);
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
      // first, so what the way back has to say isn't cleared with it
      setToast(null);
      toast.undo?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toast]);

  // ---- moving between months and days ----
  /** The day the panel shows. */
  const panelDay = selected ?? today;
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
    setUntil(unsaved.of(day).until);
    setBackTo(null);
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
      const { end, time, text, mark } = readLabel(k.label);
      const last = spanEnd(k.iso, end);
      kept.redate(k.id, day);
      if (last) kept.relabel(k.id, writeLabel(text, time, addDays(last, daysFrom(prev, day)), mark));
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
      const wrong = keepPicked(d.mark);
      if (wrong) return wrong;
      const g = planner.addGoal(d.text, day, d.detail);
      if (!g) return "That plan could not be added.";
      // a colour or an animation picked for it is kept beside it (a plan's own row has no place for one), if the list has room
      const plain = d.mark && calendarLook.setPlan(g.id, d.mark).error !== undefined;
      notify(plain ? "Plan added, but its colour could not be kept: your list is full" : "Plan added", () => {
        planner.removeGoal(g.id);
        calendarLook.dropPlan(g.id);
      });
      return null;
    }
    // a note over several days: how many days after its first it runs (its first as shown: a yearly note's day this year)
    const len = d.end ? daysFrom(d.from ?? day, d.end) : 0;
    if (d.end && (!isPlainDay(d.end) || len < 1)) return "The last day has to come after the first.";
    if (len > MAX_SPAN_DAYS) return `A note can cover a year at most (${MAX_SPAN_DAYS} days).`;
    const room = textRoom(d.time || undefined, len ? d.end : undefined, d.mark);
    if (d.text.trim().length > room) return `That's ${d.text.trim().length - room} too long: a note holds ${room} characters. Make it a plan for more room.`;
    const wrong = keepPicked(d.mark);
    if (wrong) return wrong;
    if (d.editing) {
      // an edit keeps the note's id and kind (a new id would leave the old one on the account's other devices)
      const k = kept.all().find((x) => x.id === d.editing!.id);
      if (!k) return "That note has gone.";
      const was = k.label;
      kept.relabel(k.id, writeLabel(d.text, d.time || undefined, len ? addDays(k.iso, len) : undefined, d.mark));
      notify("Note saved", () => kept.relabel(k.id, was));
      return null;
    }
    if (kept.all().length >= MAX_KEPT) return KEPT_FULL;
    const id = kept.add(day, writeLabel(d.text, d.time || undefined, len ? addDays(day, len) : undefined, d.mark), d.kind === "yearly" ? "y" : "n");
    if (!id) return "That note could not be added.";
    setUntil(null);
    notify(len ? `Added across ${len + 1} days${d.kind === "yearly" ? ", every year" : ""}` : d.kind === "yearly" ? "Added for every year" : "Note added", () => kept.remove(id));
    return null;
  };

  // ---- its colours ----
  /** A brand Colours only offers so far, picked for a note: picking it is keeping it. Hands back what is wrong when it can't be. */
  const keepPicked = (mark: Mark | undefined): string | null => {
    const draft = mark?.brand ? drafts?.find((d) => d.key === mark.brand && !isKept(look, d)) : undefined;
    return draft ? (calendarLook.addBrands([draft]).error ?? null) : null;
  };
  /** A colour or an animation picked for something already there: kept at once. A run of presses on one entry has one Undo, back to before the first. */
  const dress = (i: CalItem, mark: Mark | undefined) => {
    if (!i.source) return;
    const wrong = keepPicked(mark);
    if (wrong) return notify(wrong);
    const { type, id } = i.source;
    let undo: () => void;
    let was: Mark | undefined;
    if (type === "goal") {
      was = look.plans.get(id);
      const change = calendarLook.setPlan(id, mark);
      if (change.error !== undefined) return notify(change.error);
      undo = change.undo;
    } else {
      const k = kept.all().find((x) => x.id === id);
      if (!k) return;
      const { text, time, end, mark: before } = readLabel(k.label);
      const over = text.length - textRoom(time, end, mark);
      if (over > 0) return notify(`That note is full. Make it ${over} character${over === 1 ? "" : "s"} shorter to give it a look of its own.`);
      was = before;
      const label = k.label;
      kept.relabel(id, writeLabel(text, time, end, mark));
      undo = () => kept.relabel(id, label);
    }
    if (toast?.run?.key === i.key) undo = toast.run.undo;
    notify(was?.fx !== mark?.fx ? "Animation changed" : "Colour changed", undo, { stay: true, run: { key: i.key, undo } });
  };
  /** One press on the invitation: the calendar takes the mode's colours, and Colours opens for the rest. */
  const pickMode = (mode: Mode) => {
    const change = calendarLook.set({ mode });
    if (change.error !== undefined) return notify(change.error);
    onColours();
  };
  const toColoursButton = () => requestAnimationFrame(() => document.getElementById("year-colours-open")?.focus({ preventScroll: true }));
  /**
   * Colours closes. `keep`, the bright button: the ticked guesses become
   * brands. Closed any other way none does, and changing their mind is one
   * press. Hands back what is wrong when they can't be kept, and stays open.
   */
  const closeColours = (keep: boolean): string | null => {
    // one typed by hand was kept as it was typed; if it is still here it was refused, and they have been told why
    const ready = readyDrafts(look, drafts ?? []).filter((d) => keep || d.found);
    const keepThem = (): string | null => {
      const change = calendarLook.addBrands(ready);
      if (change.error !== undefined) return change.error;
      notify("Your colours are on", change.undo, { stay: true });
      return null;
    };
    if (ready.length && keep) {
      const wrong = keepThem();
      if (wrong) return wrong;
    } else if (ready.length) {
      const one = ready.length === 1;
      notify(
        `${one ? "1 brand colour" : `${ready.length} brand colours`} not kept`,
        () => {
          const wrong = keepThem();
          if (wrong) notify(wrong);
        },
        { stay: true, button: one ? "Keep it" : "Keep them" },
      );
    }
    // the bright button is their answer, whatever was ticked; closed another way with a mode picked, they have seen what was offered: either way it isn't offered again over the month
    if (keep || (ready.length && look.chosen)) setYearView({ notNow: true });
    onDrafts(null);
    if (!backTo) toColoursButton();
    else {
      // back to the note it was opened from, its words still there
      select(backTo);
      opener.current = null;
      if (desk) setTypeNow((x) => x + 1);
    }
    return null;
  };
  /** From a note's "give a whole brand its colour": the day steps aside for the panel. */
  const openColours = () => {
    setBackTo(panelDay);
    setSheet(false);
    opener.current = null;
    // open already, maybe far above: it comes into sight as when it opens
    if (drafts) requestAnimationFrame(showColours);
    else onColours();
  };
  // a mode picked, and not one brand yet: the ones in their notes are still waiting for their colours
  const waitingBrands = useMemo(
    () => (asking && look.chosen && look.firstBrands && !view.notNow ? suggestBrands(ownEntries(keptList, plan.goals, look.plans).map((e) => e.text)).flatMap((g) => (g.sure ? [g.name] : [])) : []),
    [asking, look, view.notNow, keptList, plan.goals],
  );
  // no mode picked, but brands kept: they have been to Colours and left it as it was
  const inviting = asking && !drafts && !view.notNow && (look.chosen ? waitingBrands.length > 0 : look.firstBrands);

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
    untilOn(first, last);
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
    setSay(first ? `Now press the last day for the note from ${longDay(first)}. Escape stops.` : "Press the first day, then the last. Escape stops.");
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
      setSay(`${longDay(day)} is the first day. Now press the last.`);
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
    // the second day pressed is the earlier one: the words typed for it come along, unless that day has words of its own
    const words = unsaved.of(first);
    const there = unsaved.of(a);
    if (a !== first && words.text && !words.editor && !there.text && !there.editor) {
      unsaved.keep(a, words);
      unsaved.keep(first, { text: "" });
    }
    untilOn(a, b);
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
      unsaved={unsaved}
      onUntil={(d) => {
        untilOn(panelDay, d);
        if (d === null) setPicking(null);
      }}
      onSeveral={(on) => {
        if (on) {
          untilOn(panelDay, addDays(panelDay, 1));
          startPicking(panelDay);
        } else {
          untilOn(panelDay, null);
          setPicking(null);
        }
      }}
      onPointerDown={onPointerDown}
      onClose={desk ? undefined : closeSheet}
      look={paint}
      still={still}
      onLook={dress}
      onBrands={openColours}
    />
  );
  const tray = <PlanTray goals={undated} look={paint} holding={holding} carriedKey={carriedKey} onPointerDown={onPointerDown} onMove={move} onPickUp={pickUp} />;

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
          <span className={styles.layerDots}>{LAYERS.filter(l=>view.layers[l]).map(l=><i key={l} title={LAYER_LOOK[l].label} style={{background:layerColour(l,look.mode)}}/>)}</span>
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
          <button key={l} type="button" className={styles.chip} aria-pressed={view.layers[l]} style={{ "--c": layerColour(l, look.mode) } as CSSProperties} onClick={() => setYearView({ layers: { ...view.layers, [l]: !view.layers[l] } })}>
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
      {inviting && (
        <ColourInvite
          brands={look.chosen ? waitingBrands : null}
          onPick={pickMode}
          onBrands={onColours}
          onSkip={() => {
            setYearView({ notNow: true });
            toColoursButton();
          }}
        />
      )}
      {drafts && (
        <ColourPanel look={look} drafts={drafts} worn={worn} onDrafts={onDrafts} onTell={(text, undo) => notify(text, undo, { stay: true })} onClose={closeColours}>
          {!roomy && !sheet && <UndoToast inline toast={toast} onClose={closeToast} />}
        </ColourPanel>
      )}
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
                    className={`${styles.pickBtn} ${styles.todayBtn}`}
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
                        From <strong>{shortDay(picking.first)}</strong>: now press the last day.
                      </>
                    ) : (
                      "Press the first day, then the last. The note covers both and every day between."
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
                  still={still}
                  covered={sheet && !desk}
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
              <FillKey has={monthHas} mode={look.mode} personal={ready && view.layers.numbers} />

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
                          <EntryMark item={i} />
                          <span className="min-w-0">
                            {i.title}
                            {isSpan(i) && <> <span className="text-ink-4 text-tiny whitespace-nowrap">to {shortDay(i.end)}</span></>}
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
        <div ref={ghostRef} className={styles.ghost} style={paintVars(drag.item.colour)} aria-hidden="true">
          {drag.item.title}
        </div>
      )}
      <p className="sr-only" aria-live="polite">
        <span key={say.n}>{say.text}</span>
      </p>
      {!(sheet && !desk) && !(drafts && !roomy) && <UndoToast toast={toast} onClose={closeToast} />}
    </>
  );
}
