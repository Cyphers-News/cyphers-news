import { redirect } from "next/navigation";

/** The leaderboard lives in the Log now, as its Leaderboard button; old links land there. */
export default function LeadersPage() {
  redirect("/log?tab=leaderboard");
}
