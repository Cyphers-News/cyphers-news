"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { chartFor } from "@/lib/astro/from-birth";
import { birthComplete, useBirth } from "@/components/astro/birth-store";
import { useBirthSync } from "@/lib/legacy/birth-sync";
import { MAX_GOALS, MAX_TEXT, isOpen, planner, usePlanner, type Goal, type Mood } from "@/lib/planner/store";
import { usePlannerSync } from "@/lib/planner/sync";
import { daysUntil, dueGoals, dueLine, lastCheckin, transitNudges, type Due } from "@/lib/planner/nudges";
import { timeAgo } from "@/lib/community/time";
import { Card } from "@/components/community/ProfileCards";
import { Confirm, PageHead } from "@/components/community/ui";
import { fieldLabel, inputClass, miniBtn, primaryBtn } from "@/components/form-styles";
import { SyncLine } from "@/components/legacy/ui";
import { calendarLook } from "@/components/year/look-store";

/*
 * The planner: this is where you are now, this is where you want to get. Two
 * texts, then the goals that bridge them, each with a target date and the
 * check-ins that say what happened. The day's transits to the natal chart are
 * read as nudges, each pointing at a goal.
 */

const MOODS: { m: Mood; label: string }[] = [
  { m: 1, label: "Stuck" },
  { m: 2, label: "Slow" },
  { m: 3, label: "Steady" },
  { m: 4, label: "Good" },
  { m: 5, label: "Flying" },
];

const textarea = `${inputClass} min-h-[9em] resize-y text-small leading-[1.45]`;

function byTarget(a: Goal, b: Goal): number {
  if (a.targetDate && b.targetDate) return a.targetDate < b.targetDate ? -1 : a.targetDate > b.targetDate ? 1 : 0;
  if (a.targetDate) return -1;
  if (b.targetDate) return 1;
  return Date.parse(a.createdAt) - Date.parse(b.createdAt);
}

const fmtDay = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** A plan goes, and the colour or animation it was given on the calendar goes with it. */
const removePlan = (id: string) => {
  planner.removeGoal(id);
  calendarLook.dropPlan(id);
};

export function PlannerView() {
  const plan = usePlanner();
  const sync = usePlannerSync();
  const b = useBirth();
  useBirthSync();
  const today = useMemo(() => new Date(), []);
  const natal = useMemo(() => (birthComplete(b) ? chartFor(b) : null), [b]);
  const due = useMemo(() => dueGoals(plan.goals, today), [plan.goals, today]);
  const nudges = useMemo(() => (natal ? transitNudges(natal, today, plan.goals, 3) : []), [natal, today, plan.goals]);
  const open = useMemo(() => plan.goals.filter(isOpen).sort(byTarget), [plan.goals]);
  const done = useMemo(() => plan.goals.filter((g) => !isOpen(g)).sort((x, y) => Date.parse(y.doneAt!) - Date.parse(x.doneAt!)), [plan.goals]);
  const dueFor = (g: Goal) => due.find((d) => d.goal.id === g.id) ?? null;

  return (
    <div className="flex flex-col gap-4 max-w-[980px]">
      <PageHead kicker="Legacy" title="Planner">
        <p className="m-0 text-small text-ink-3 max-w-[34em]">This is where you are now, this is where you want to get. Goals with dates, check-ins on what happened, and the day&apos;s transits beside them to hold you to it.</p>
      </PageHead>

      <section className="grid gap-3 desk:grid-cols-2">
        <Card title="Where you are now">
          <textarea value={plan.now} onChange={(e) => planner.setText({ now: e.target.value })} maxLength={MAX_TEXT} placeholder="Plainly. Work, money, people, health, the thing you keep not doing." className={textarea} aria-label="Where you are now" />
          <p className="m-0 text-micro text-ink-4 text-right">
            {plan.now.length}/{MAX_TEXT}
          </p>
        </Card>
        <Card title="Where you want to get">
          <textarea value={plan.aim} onChange={(e) => planner.setText({ aim: e.target.value })} maxLength={MAX_TEXT} placeholder="A year from now, what is true? Write it as if it already is." className={textarea} aria-label="Where you want to get" />
          <p className="m-0 text-micro text-ink-4 text-right">
            {plan.aim.length}/{MAX_TEXT}
          </p>
        </Card>
      </section>

      <Card title="Today">
        {!natal ? (
          <p className="m-0 text-small text-ink-3">
            <Link href="/legacy" className="text-ink-2 hover:text-primary">
              Add your birth details
            </Link>{" "}
            and the day&apos;s transits to your chart show here as nudges, each pointing at a goal.
          </p>
        ) : nudges.length === 0 ? (
          <p className="m-0 text-small text-ink-3">A quiet sky over your chart today. Check in on whatever is due.</p>
        ) : (
          <ul className="m-0 p-0 list-none flex flex-col gap-2 text-small">
            {nudges.map((n, i) => (
              <li key={i} className="flex gap-2">
                <span className={`inline-block w-[1.3em] shrink-0 ${n.aspect.type.tone === "hard" ? "text-danger-text" : n.aspect.type.tone === "soft" ? "text-ok-text" : "text-ink-2"}`}>{n.aspect.type.glyph}</span>
                <span className="text-ink-2">
                  {n.line}
                  {n.goal && (
                    <span className="text-ink-3">
                      {" "}
                      → <b className="text-ink-1 font-medium">{n.goal.title}</b>
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
        {due.length > 0 && (
          <p className="m-0 text-tiny text-ink-3 border-t border-line pt-2">
            Wanting attention: {due.slice(0, 4).map((d) => `${d.goal.title} (${dueLine(d)})`).join(" · ")}
            {due.length > 4 ? ` · and ${due.length - 4} more` : ""}
          </p>
        )}
      </Card>

      <Card title="Goals" action={<span className="text-tiny text-ink-3">{open.length} open · {done.length} reached</span>}>
        <AddGoal count={plan.goals.length} />
        {open.length === 0 ? (
          <p className="m-0 text-small text-ink-3">No open goals. Add the first one above: something with a date, that you can check in on.</p>
        ) : (
          <ul className="m-0 p-0 list-none flex flex-col gap-2">
            {open.map((g) => (
              <GoalRow key={g.id} g={g} today={today} due={dueFor(g)} />
            ))}
          </ul>
        )}
        {done.length > 0 && (
          <details className="text-small">
            <summary className="cursor-pointer text-ink-3 hover:text-ink-1 microcap">Reached · {done.length}</summary>
            <ul className="m-0 mt-2 p-0 list-none flex flex-col gap-1">
              {done.map((g) => (
                <li key={g.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-[0.4em] border-b border-line last:border-b-0">
                  <span className="text-ink-2 line-through decoration-ink-4">{g.title}</span>
                  <span className="text-tiny text-ink-4">reached {timeAgo(g.doneAt!)}</span>
                  <span className="ml-auto flex items-center gap-1">
                    <button type="button" onClick={() => planner.setDone(g.id, false)} className={miniBtn}>
                      Reopen
                    </button>
                    <Confirm label="Remove" confirm="Remove it?" onConfirm={() => removePlan(g.id)} danger />
                  </span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </Card>

      <p className="m-0 text-micro text-ink-4">
        <SyncLine state={sync} offText="Kept in this browser. Log in and the planner is saved to your profile." />
      </p>
    </div>
  );
}

function AddGoal({ count }: { count: number }) {
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const full = count >= MAX_GOALS;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim() || full) return;
        planner.addGoal(title, date || null, note);
        setTitle("");
        setDate("");
        setNote("");
      }}
      className="grid gap-2 desk:grid-cols-[1fr_11em_auto] items-end border border-line-ctrl bg-well p-3 text-small"
    >
      <label className="flex flex-col gap-1">
        <span className={fieldLabel}>A goal</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Finish the first draft" maxLength={200} className={inputClass} />
      </label>
      <label className="flex flex-col gap-1">
        <span className={fieldLabel}>By</span>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
      </label>
      <button type="submit" disabled={!title.trim() || full} className={`${primaryBtn} whitespace-nowrap`}>
        Add goal
      </button>
      <label className="flex flex-col gap-1 desk:col-span-3">
        <span className={fieldLabel}>Why it matters (optional)</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="One line on why, so the check-ins have something to answer to" maxLength={2000} className={inputClass} />
      </label>
      {full && <p className="m-0 desk:col-span-3 text-micro text-warn-1">That is {MAX_GOALS} goals: reach or remove one to add another.</p>}
    </form>
  );
}

function GoalRow({ g, today, due }: { g: Goal; today: Date; due: Due | null }) {
  const [checking, setChecking] = useState(false);
  const [note, setNote] = useState("");
  const [mood, setMood] = useState<Mood | null>(null);
  const last = lastCheckin(g);
  const days = g.targetDate ? daysUntil(g.targetDate, today) : null;
  const dueTone = due?.kind === "overdue" ? "text-danger-text" : due?.kind === "today" || due?.kind === "soon" ? "text-warn-1" : "text-ink-3";

  function save() {
    if (!note.trim() && mood === null) return;
    planner.checkIn(g.id, note, mood);
    setNote("");
    setMood(null);
    setChecking(false);
  }

  return (
    <li className="border border-line bg-inset px-3 py-2 flex flex-col gap-2 min-w-0">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <b className="text-ink-1 font-semibold break-words min-w-0">{g.title}</b>
        {g.targetDate ? (
          <span className={`text-tiny ${dueTone}`}>
            by {fmtDay(g.targetDate)}
            {days !== null && days >= 0 && !due ? ` · in ${days} days` : ""}
            {due ? ` · ${dueLine(due)}` : ""}
          </span>
        ) : (
          <span className={`text-tiny ${dueTone}`}>no date{due ? ` · ${dueLine(due)}` : ""}</span>
        )}
        <span className="ml-auto flex items-center gap-1">
          <button type="button" onClick={() => setChecking((v) => !v)} aria-expanded={checking} className={`${miniBtn} ${checking ? "bg-btn-active text-ink-1" : ""}`}>
            {checking ? "Close" : "Check in"}
          </button>
          <button type="button" onClick={() => planner.setDone(g.id, true)} className={miniBtn} title="Mark it reached">
            Reached
          </button>
          <Confirm label="Remove" confirm="Remove it?" onConfirm={() => removePlan(g.id)} danger />
        </span>
      </div>
      {g.note && <p className="m-0 text-small text-ink-3">{g.note}</p>}
      <p className="m-0 text-tiny text-ink-4">
        {g.checkins.length === 0 ? "No check-in yet." : `${g.checkins.length} ${g.checkins.length === 1 ? "check-in" : "check-ins"}, last ${timeAgo(last!.at)}${last!.mood ? ` · ${MOODS[last!.mood - 1].label.toLowerCase()}` : ""}`}
        {last?.note ? <span className="text-ink-3"> · “{last.note}”</span> : null}
      </p>
      {checking && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
          className="border border-line-ctrl bg-well p-3 flex flex-col gap-2 text-small"
        >
          <label className="flex flex-col gap-1">
            <span className={fieldLabel}>What happened</span>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={MAX_TEXT} placeholder="What you did, what got in the way, what is next." className={`${inputClass} min-h-[4.5em] resize-y`} />
          </label>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="inline-flex items-center gap-1" role="group" aria-label="How it feels">
              <span className={`${fieldLabel} mr-1`}>How it feels</span>
              {MOODS.map((m) => (
                <button key={m.m} type="button" onClick={() => setMood(mood === m.m ? null : m.m)} aria-pressed={mood === m.m} className={`${miniBtn} ${mood === m.m ? "bg-btn-active text-ink-1 border-ok-border" : ""}`}>
                  {m.label}
                </button>
              ))}
            </span>
            <span className="ml-auto flex items-center gap-1">
              <button type="button" onClick={() => setChecking(false)} className={miniBtn}>
                Cancel
              </button>
              <button type="submit" disabled={!note.trim() && mood === null} className={`${primaryBtn} py-[0.3em] text-small`}>
                Save check-in
              </button>
            </span>
          </div>
        </form>
      )}
      {g.checkins.length > 1 && (
        <details className="text-tiny">
          <summary className="cursor-pointer text-ink-4 hover:text-ink-2">Earlier check-ins</summary>
          <ul className="m-0 mt-1 p-0 list-none flex flex-col gap-1">
            {[...g.checkins]
              .slice(0, -1)
              .reverse()
              .slice(0, 12)
              .map((c, i) => (
                <li key={i} className="text-ink-3">
                  <time dateTime={c.at} className="text-ink-4">
                    {new Date(c.at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                  </time>
                  {c.mood ? ` · ${MOODS[c.mood - 1].label.toLowerCase()}` : ""}
                  {c.note ? ` · ${c.note}` : ""}
                </li>
              ))}
          </ul>
        </details>
      )}
    </li>
  );
}
