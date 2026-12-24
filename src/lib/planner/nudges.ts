import { aspectsBetween, type Aspect, type Chart } from "@/lib/astro/chart";
import { BODY_LABEL, positions, type Body } from "@/lib/astro/ephemeris";
import { isOpen, type Checkin, type Goal } from "./store";

/**
 * What the planner says today: which goals are due, which have gone quiet,
 * and what the day's transits to the natal chart suggest doing about them.
 */

const DAY = 86400000;

/** Whole days from `from` to the date `iso` (YYYY-MM-DD, read as that calendar day): negative when it has passed. */
export function daysUntil(iso: string, from: Date): number {
  const target = new Date(`${iso}T00:00:00`);
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  return Math.round((target.getTime() - start.getTime()) / DAY);
}

export function lastCheckin(g: Goal): Checkin | null {
  return g.checkins.length ? g.checkins[g.checkins.length - 1] : null;
}

/** Days since the goal was last touched by a check-in, or since it was made. */
export function quietDays(g: Goal, from: Date): number {
  const last = lastCheckin(g)?.at ?? g.createdAt;
  return Math.floor((from.getTime() - Date.parse(last)) / DAY);
}

export type DueKind = "overdue" | "today" | "soon" | "quiet";
export type Due = { goal: Goal; kind: DueKind; days: number };

export const QUIET_AFTER = 7;
export const SOON_WITHIN = 7;

/** The open goals that want attention, most pressing first: late, due today, due within a week, then the ones nobody has checked in on for a week. */
export function dueGoals(goals: Goal[], today: Date): Due[] {
  const out: Due[] = [];
  for (const g of goals.filter(isOpen)) {
    if (g.targetDate) {
      const d = daysUntil(g.targetDate, today);
      if (d < 0) {
        out.push({ goal: g, kind: "overdue", days: -d });
        continue;
      }
      if (d === 0) {
        out.push({ goal: g, kind: "today", days: 0 });
        continue;
      }
      if (d <= SOON_WITHIN) {
        out.push({ goal: g, kind: "soon", days: d });
        continue;
      }
    }
    const q = quietDays(g, today);
    if (q >= QUIET_AFTER) out.push({ goal: g, kind: "quiet", days: q });
  }
  const rank: Record<DueKind, number> = { overdue: 0, today: 1, soon: 2, quiet: 3 };
  return out.sort((a, b) => rank[a.kind] - rank[b.kind] || (a.kind === "overdue" || a.kind === "quiet" ? b.days - a.days : a.days - b.days));
}

export function dueLine(d: Due): string {
  if (d.kind === "overdue") return d.days === 1 ? "a day late" : `${d.days} days late`;
  if (d.kind === "today") return "due today";
  if (d.kind === "soon") return d.days === 1 ? "due tomorrow" : `due in ${d.days} days`;
  return `no check-in for ${d.days} days`;
}

type Tone = "hard" | "soft" | "neutral";

/** What a transiting body asks of the plan, by the kind of aspect it makes. Written for this platform. */
export const ASKS: Record<Body, Record<Tone, string>> = {
  sun: { hard: "a day to look straight at what is not moving", soft: "a day to see your progress plainly and say so", neutral: "the light is on this part of you: check in honestly" },
  moon: { hard: "feelings sit close to the surface; write where you are, not where you think you should be", soft: "an easy day to take stock", neutral: "a mood passing through; note it and keep going" },
  mercury: { hard: "plans tangle; rewrite a goal until it is one plain sentence", soft: "words come easily; put a goal into plain words", neutral: "a day for thinking it through: make a goal specific" },
  venus: { hard: "wanting pulls against the plan; name what you actually want", soft: "ease and goodwill; check in on a goal about people or pleasure", neutral: "a day to make the plan pleasant to live with" },
  mars: { hard: "energy with an edge; spend it on a goal, not an argument", soft: "drive is there for the taking; start the thing", neutral: "push on something today" },
  jupiter: { hard: "appetite outruns the plan; keep the aim big and the step small", soft: "a door is open here; say yes to the bigger version of a goal", neutral: "room to grow: write down where you want to get" },
  saturn: { hard: "the slow work: take the goal you have put off longest and do its smallest step", soft: "structure helps today; give a date to a goal that has none", neutral: "Saturn asks what is real: check in on the hardest goal" },
  uranus: { hard: "something wants to change direction; is a goal out of date?", soft: "a new angle on an old aim; try the step you would not usually take", neutral: "expect the unexpected; hold the plan loosely today" },
  neptune: { hard: "the aim blurs; reread where you want to get before deciding anything", soft: "imagination is on; picture the goal reached and write what you see", neutral: "a dreamy day: good for the aim, poor for the deadline" },
  pluto: { hard: "deep change, slowly; which goal is really about fear?", soft: "quiet power; a goal you thought dead can move", neutral: "something ends so something can begin: which goal is finished?" },
  node: { hard: "the path and the habit pull apart; which goal is the habit?", soft: "a step along the path; the goal that scares you a little is the one", neutral: "direction, not speed: which goal points where you are going?" },
  snode: { hard: "an old habit pulls back; which goal is only comfort?", soft: "an old skill helps; put it to work on a goal", neutral: "look at what you already know how to do" },
  chiron: { hard: "an old hurt flares; which goal is trying to prove something?", soft: "what you've healed is a strength; build a goal on it", neutral: "where does an old hurt shape the plan?" },
  lilith: { hard: "is a goal really someone else's wish for you?", soft: "permission to want it out loud", neutral: "which goal is truly yours?" },
};

const SLOW = new Set<Body>(["jupiter", "saturn", "uranus", "neptune", "pluto", "node"]);

export type Nudge = { aspect: Aspect; line: string; goal: Goal | null };

/** Which open goal a transit points at: Saturn and Pluto the oldest or latest, Jupiter the furthest off, the rest whatever is most due. */
function goalFor(body: Body, due: Due[], open: Goal[]): Goal | null {
  if (open.length === 0) return null;
  if (body === "saturn" || body === "pluto") {
    const late = due.find((d) => d.kind === "overdue" || d.kind === "quiet");
    return late?.goal ?? [...open].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))[0];
  }
  if (body === "jupiter") {
    const dated = open.filter((g) => g.targetDate).sort((a, b) => (b.targetDate! > a.targetDate! ? 1 : -1));
    return dated[0] ?? open[open.length - 1];
  }
  return due[0]?.goal ?? open[0];
}

/**
 * The day's transits to the natal chart, read as nudges: the slow planets
 * first (they last), then the quick ones, tightest orb first; each with the
 * goal it most plausibly points at.
 */
export function transitNudges(natal: Chart, today: Date, goals: Goal[], max = 3): Nudge[] {
  const sky = positions(today);
  const hits = aspectsBetween(sky, natal.points, 0.5).filter((a) => a.type.tone !== "minor" && a.a !== "node");
  hits.sort((x, y) => Number(SLOW.has(y.a)) - Number(SLOW.has(x.a)) || x.orb - y.orb);
  const open = goals.filter(isOpen);
  const due = dueGoals(goals, today);
  const seen = new Set<Body>();
  const out: Nudge[] = [];
  for (const a of hits) {
    if (seen.has(a.a)) continue; // one nudge per transiting body
    seen.add(a.a);
    const tone = a.type.tone as Tone;
    out.push({ aspect: a, line: `${BODY_LABEL[a.a]} ${a.type.name.toLowerCase()} your ${BODY_LABEL[a.b]}: ${ASKS[a.a][tone]}.`, goal: goalFor(a.a, due, open) });
    if (out.length >= max) break;
  }
  return out;
}
