import type { RequestRow, FriendRow } from "@/lib/community/types";
type Person = Pick<RequestRow, "id" | "display_name" | "avatar">;
type Event = { r: Person; at: string; event: "received" | "sent" | "accepted"; id: string };
export function rememberFriends(user: string | null, incoming: RequestRow[], outgoing: RequestRow[], friends: FriendRow[]) {
  const key = "cyphers.friend-history.v1." + user;
  const events = new Map<string, Event>();
  if (user)
    try {
      for (const item of JSON.parse(localStorage.getItem(key) || "[]") as Event[]) events.set(item.id, item);
    } catch {}
  function add({ id, display_name, avatar }: Person, at: string, event: Event["event"]) {
    const uid = [id, event, at].join("/");
    events.set(uid, { id: uid, r: { id, display_name, avatar }, at, event });
  }
  for (const r of incoming) add(r, r.asked_at, "received");
  for (const r of outgoing) add(r, r.asked_at, "sent");
  for (const r of friends) add(r, r.since, "accepted");
  const history = [...events.values()].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  if (user)
    try {
      localStorage.setItem(key, JSON.stringify(history));
    } catch {}
  return history;
}
