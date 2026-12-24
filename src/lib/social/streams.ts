import { call, callMade } from "./api";

/**
 * Livestream's calls to the database (migration
 * 20261216000000_social_livestream.sql). An admin publishes slots; a member
 * books one with a pitch; an admin approves it; the host invites guests and
 * the crew (host + accepted guests) plan the show in shared notes. The
 * stream itself plays from the Cyphers YouTube channel once an admin marks
 * it live. Before the migration has run every call throws NotSetUp.
 */

export type Guest = { id: string; name: string | null; avatar: string | null; status?: "pending" | "accepted" | "declined" };

export type Slot = { id: string; starts_at: string; ends_at: string; note: string | null };

/** On the schedule: live now, or approved and still to come. */
export type ScheduledStream = {
  id: string;
  title: string;
  pitch: string | null;
  host_id: string;
  host_name: string | null;
  host_avatar: string | null;
  starts_at: string;
  ends_at: string;
  status: "approved" | "live";
  /** Only while it is live. */
  youtube_id: string | null;
  guests: Guest[];
};

export type StreamStatus = "requested" | "approved" | "declined" | "cancelled" | "live" | "ended";

/** Streams I host (every invite, with its answer) and streams I'm invited to (accepted guests only). */
export type MyStream = {
  id: string;
  title: string;
  pitch: string | null;
  status: StreamStatus;
  reason: string | null;
  starts_at: string;
  ends_at: string;
  is_host: boolean;
  /** My own invite, when I'm a guest. */
  my_invite: "pending" | "accepted" | "declined" | null;
  host_id: string;
  host_name: string | null;
  host_avatar: string | null;
  guests: Guest[];
};

export type StreamNote = {
  id: string;
  kind: "note" | "item";
  body: string;
  done: boolean;
  author_id: string | null;
  author_name: string | null;
  author_avatar: string | null;
  created_at: string;
};

export const streams = {
  openSlots: () => call<Slot[]>("stream_slots_open").then((r) => r ?? []),
  schedule: () => call<ScheduledStream[]>("stream_schedule").then((r) => r ?? []),
  mine: () => call<MyStream[]>("stream_mine").then((r) => r ?? []),
  book: (slot: string, title: string, pitch: string | null) => callMade("stream_request", { slot, headline: title, about: pitch || null }),
  cancel: (id: string) => call<void>("stream_cancel", { stream: id }),
  invite: (id: string, guest: string) => call<void>("stream_invite", { stream: id, guest }),
  uninvite: (id: string, guest: string) => call<void>("stream_uninvite", { stream: id, guest }),
  respond: (id: string, accept: boolean) => call<void>("stream_invite_respond", { stream: id, accept }),
  notes: (id: string) => call<StreamNote[]>("stream_notes_list", { stream: id }).then((r) => r ?? []),
  addNote: (id: string, kind: "note" | "item", body: string) => callMade("stream_note_add", { stream: id, sort: kind, words: body }),
  toggle: (note: string) => call<void>("stream_note_toggle", { note }),
  removeNote: (note: string) => call<void>("stream_note_delete", { note }),
};

export type AdminSlot = Slot & { stream_id: string | null; stream_title: string | null; stream_status: StreamStatus | null; host_name: string | null };

export type AdminStream = {
  id: string;
  title: string;
  pitch: string | null;
  status: "requested" | "approved" | "live";
  host_id: string;
  host_name: string;
  starts_at: string;
  ends_at: string;
  youtube_id: string | null;
  guest_count: number;
  created_at: string;
};

export const adminStreams = {
  slots: () => call<AdminSlot[]>("admin_stream_slots").then((r) => r ?? []),
  queue: () => call<AdminStream[]>("admin_stream_queue").then((r) => r ?? []),
  addSlot: (startsIso: string, minutes: number, note: string | null) => call<string>("admin_stream_slot_add", { starts: startsIso, minutes, label: note || null }),
  cancelSlot: (slot: string, why: string | null) => call<void>("admin_stream_slot_cancel", { slot, why: why || null }),
  decide: (id: string, decision: "approved" | "declined", why: string | null) => call<void>("admin_stream_decide", { stream: id, decision, why: why || null }),
  live: (id: string, video: string) => call<void>("admin_stream_live", { stream: id, video }),
  end: (id: string) => call<void>("admin_stream_end", { stream: id }),
};

/**
 * A YouTube video's 11-character id from what an admin pastes: the bare id,
 * a watch link, a youtu.be link, or a /live/, /embed/ or /shorts/ link.
 * Anything else is null.
 */
export function youtubeId(input: string): string | null {
  const t = input.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(t)) return t;
  let u: URL;
  try {
    u = new URL(/^[a-z]+:\/\//i.test(t) ? t : `https://${t}`);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www|m)\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = u.pathname.slice(1).split("/")[0];
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    id = u.searchParams.get("v") ?? u.pathname.match(/^\/(?:live|embed|shorts)\/([^/?#]+)/)?.[1] ?? null;
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

/** The privacy-enhanced player: no YouTube cookies until the visitor presses play. */
export const embedUrl = (id: string) => `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1`;

/** "Fri 19 Dec, 20:00" in the visitor's own time zone. Client-side only. */
export function when(iso: string, opts: { end?: string; weekday?: boolean } = {}): string {
  const d = new Date(iso);
  const day = d.toLocaleDateString(undefined, { weekday: opts.weekday === false ? undefined : "short", day: "numeric", month: "short" });
  const time = (x: Date) => x.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  return opts.end ? `${day}, ${time(d)}–${time(new Date(opts.end))}` : `${day}, ${time(d)}`;
}
