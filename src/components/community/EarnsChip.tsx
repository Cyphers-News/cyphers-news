import { POINTS } from "@/lib/movies/points";
import s from "./earned.module.css";

/** What can earn, as it reads at the start of a sentence, and how much. */
const WORTH = {
  post: ["A post", POINTS.post],
  quote: ["A quote", POINTS.post],
  find: ["A find sent to Sync", POINTS.post],
  story: ["A story", POINTS.story],
  comment: ["A comment", POINTS.comment],
  reply: ["A reply", POINTS.comment],
  note: ["A line of your own", POINTS.comment],
} as const;

/**
 * What the button beside it earns: ⭐ +100. The same small gold chip
 * everywhere. Leave it out where nothing is earned, such as a comment under
 * the member's own post: nothing is promised that will not come.
 */
export function EarnsChip({ what, className = "" }: { what: keyof typeof WORTH; className?: string }) {
  const [name, thanks] = WORTH[what];
  const says = `${name} earns you ${thanks} Thanks on the leaderboard`;
  return (
    <span className={`${s.chip} ${className}`} title={says}>
      <span aria-hidden="true">⭐</span>
      <b aria-hidden="true">+{thanks}</b>
      <span className="sr-only">{says}</span>
    </span>
  );
}
