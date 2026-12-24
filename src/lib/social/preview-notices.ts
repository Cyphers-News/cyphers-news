import type { SocialNotice } from "./api";
const enabled = process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_LOCAL_FEEDBACK === "1";
const key = (uid: string) => "cyphers.preview.inbox." + uid;
export const noticeEvent = "cyphers:preview-inbox";
export function inbox(uid: string | null) {
  if (!uid || !enabled) return [];
  try {
    return JSON.parse(localStorage.getItem(key(uid)) || "[]") as SocialNotice[];
  } catch {
    return [];
  }
}
function write(uid: string, list: SocialNotice[]) {
  try {
    localStorage.setItem(key(uid), JSON.stringify(list.slice(0, 100)));
    window.dispatchEvent(new Event(noticeEvent));
  } catch {}
}
export function readPreview(uid: string | null, id?: string) {
  if (uid && enabled)
    write(
      uid,
      inbox(uid).map((n) => (!n.read_at && (!id || id === n.id) ? { ...n, read_at: new Date().toISOString() } : n)),
    );
}
export function previewNotice(
  uid: string,
  kind: SocialNotice["kind"],
  title: string,
  actor?: { id: string; name: string },
  summary?: string,
) {
  if (!enabled || !uid || uid === actor?.id) return;
  const list = inbox(uid);
  // what these say is their detail: the post, the story, or what was earned
  const post = kind.startsWith("sync_") || kind === "story_comment" || kind === "points";
  if (kind === "points") {
    // one line a day, brought up to date, as the database keeps it (points_notice)
    const day = new Date().toDateString();
    const last = list.findIndex((n) => n.kind === "points" && new Date(n.created_at).toDateString() === day);
    try {
      const now = JSON.parse(title) as { got: number; for: string };
      const before = last < 0 ? 0 : (JSON.parse(list[last].detail ?? "{}") as { today?: number }).today ?? 0;
      title = JSON.stringify({ ...now, today: before + now.got });
    } catch {
      return;
    }
    if (last >= 0) list.splice(last, 1);
  }
  if (
    kind !== "sync_comment" &&
    kind !== "sync_quote" &&
    kind !== "story_comment" &&
    kind !== "points" &&
    list.some(
      (n) =>
        n.kind === kind &&
        n.actor_id === (actor?.id ?? null) &&
        (post ? n.detail : (n.project_title ?? n.stream_title)) === title &&
        (post || n.detail === (summary ?? null)) &&
        Date.now() - Date.parse(n.created_at) < 3600000,
    )
  )
    return;
  write(uid, [
    {
      id: "local-" + crypto.randomUUID(),
      kind,
      project_id: null,
      project_title: post || kind.startsWith("stream") ? null : title,
      stream_title: kind.startsWith("stream") ? title : null,
      actor_id: actor?.id ?? null,
      actor_name: actor?.name ?? null,
      actor_avatar: null,
      detail: post ? title : (summary ?? null),
      created_at: new Date().toISOString(),
      read_at: null,
    },
    ...list,
  ]);
}
