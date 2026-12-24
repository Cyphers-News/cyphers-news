"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { NotSetUp } from "@/lib/social/api";
import { adminStreams, when, youtubeId, type AdminSlot, type AdminStream } from "@/lib/social/streams";
import { Notice } from "@/components/community/ui";
import { fieldLabel, hintClass, inputClass, labelClass, miniBtn, primaryBtn } from "@/components/form-styles";

const LENGTHS = [30, 45, 60, 90, 120, 180];

/**
 * Admins: Livestream's desk. Publish free slots, approve or decline the
 * pitches members book onto them, and run the show: paste the YouTube
 * link when the stream starts (the Livestream page lights up with it) and
 * end it afterwards. Every decision goes to the admin log. Loads itself in
 * the browser; the database functions refuse anyone who isn't an admin.
 */
export function StreamDesk() {
  const [slots, setSlots] = useState<AdminSlot[] | null>(null);
  const [queue, setQueue] = useState<AdminStream[] | null>(null);
  const [off, setOff] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [why, setWhy] = useState<Record<string, string>>({});
  const [video, setVideo] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [sure, setSure] = useState<string | null>(null);

  // publishing a slot
  const [start, setStart] = useState("");
  const [minutes, setMinutes] = useState(60);
  const [label, setLabel] = useState("");

  useEffect(() => {
    let alive = true;
    Promise.all([adminStreams.slots(), adminStreams.queue()])
      .then(([sl, q]) => {
        if (!alive) return;
        setSlots(sl);
        setQueue(q);
      })
      .catch((e) => {
        if (!alive) return;
        if (e instanceof NotSetUp) setOff(true);
        else setError((e as Error).message);
      });
    return () => {
      alive = false;
    };
  }, [tick]);

  const act = useCallback(async (key: string, fn: () => Promise<unknown>) => {
    setError(null);
    setBusy(key);
    try {
      await fn();
      setSure(null);
      setTick((t) => t + 1);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(null);
    }
  }, []);

  async function publish(e: FormEvent) {
    e.preventDefault();
    if (!start) return setError("Pick a day and time.");
    const at = new Date(start);
    if (Number.isNaN(at.getTime())) return setError("That time doesn't look right.");
    if (await act("publish", () => adminStreams.addSlot(at.toISOString(), minutes, label.trim() || null))) {
      setStart("");
      setLabel("");
    }
  }

  if (off) return <Notice>The Streams desk is not set up yet: run migration 20261216000000_social_livestream.sql.</Notice>;

  const asks = (queue ?? []).filter((q) => q.status === "requested");
  const booked = (queue ?? []).filter((q) => q.status !== "requested");
  const reason = (id: string) => why[id]?.trim() || null;

  return (
    <div className="flex flex-col gap-5">
      {error && <Notice tone="bad">{error}</Notice>}

      <form onSubmit={publish} className="surface-tile flex flex-col gap-3 px-4 py-4">
        <h3 className="m-0 text-small font-semibold text-ink-1">Publish a slot</h3>
        <div className="flex flex-wrap gap-3 items-end">
          <label className={labelClass}>
            <span className={fieldLabel}>Starts</span>
            <input type="datetime-local" className={inputClass} value={start} onChange={(e) => setStart(e.target.value)} />
          </label>
          <label className={labelClass}>
            <span className={fieldLabel}>Length</span>
            <select className={inputClass} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
              {LENGTHS.map((m) => (
                <option key={m} value={m}>
                  {m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`}
                </option>
              ))}
            </select>
          </label>
          <label className={`${labelClass} flex-1 min-w-[200px]`}>
            <span className={fieldLabel}>Note (optional)</span>
            <input className={inputClass} maxLength={200} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Friday night slot" />
          </label>
          <button type="submit" className={primaryBtn} disabled={busy === "publish"}>
            {busy === "publish" ? "Publishing…" : "Publish"}
          </button>
        </div>
        <p className={`${hintClass} m-0`}>In your own time zone. Members see it in theirs; a slot can be booked until an hour before it starts.</p>
      </form>

      <section className="flex flex-col gap-2">
        <h3 className="m-0 text-small font-semibold text-ink-2">Waiting for a check · {queue === null ? "…" : asks.length}</h3>
        {queue !== null && asks.length === 0 && <p className="m-0 text-small text-ink-3">No pitches waiting.</p>}
        {asks.map((q) => (
          <article key={q.id} className="surface-tile flex flex-col gap-2 px-4 py-3">
            <p className="m-0 font-semibold text-ink-1">{q.title}</p>
            <p className="m-0 text-tiny text-ink-3">
              {when(q.starts_at, { end: q.ends_at })} · Booked by {q.host_name} · {q.guest_count} guest{q.guest_count === 1 ? "" : "s"} so far
            </p>
            {q.pitch && <p className="m-0 text-small text-ink-2 whitespace-pre-wrap">{q.pitch}</p>}
            <div className="flex flex-wrap items-center gap-2">
              <input
                className={`${inputClass} flex-1 min-w-[200px]`}
                maxLength={300}
                value={why[q.id] ?? ""}
                onChange={(e) => setWhy((w) => ({ ...w, [q.id]: e.target.value }))}
                placeholder="Reason (shown to them if you decline)"
                aria-label="Reason"
              />
              <button type="button" className={miniBtn} disabled={busy === q.id} onClick={() => act(q.id, () => adminStreams.decide(q.id, "approved", reason(q.id)))}>
                Approve
              </button>
              <button type="button" className={miniBtn} disabled={busy === q.id} onClick={() => act(q.id, () => adminStreams.decide(q.id, "declined", reason(q.id)))}>
                Decline
              </button>
            </div>
          </article>
        ))}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="m-0 text-small font-semibold text-ink-2">On the schedule · {queue === null ? "…" : booked.length}</h3>
        {queue !== null && booked.length === 0 && <p className="m-0 text-small text-ink-3">No approved streams coming up.</p>}
        {booked.map((q) => {
          const id = youtubeId(video[q.id] ?? "");
          return (
            <article key={q.id} className="surface-tile flex flex-col gap-2 px-4 py-3">
              <p className="m-0 font-semibold text-ink-1">
                {q.status === "live" && <span className="text-[#ff2b6a]">● LIVE · </span>}
                {q.title}
              </p>
              <p className="m-0 text-tiny text-ink-3">
                {when(q.starts_at, { end: q.ends_at })} · Hosted by {q.host_name} · {q.guest_count} guest{q.guest_count === 1 ? "" : "s"}
                {q.youtube_id && ` · video ${q.youtube_id}`}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  className={`${inputClass} flex-1 min-w-[220px]`}
                  value={video[q.id] ?? ""}
                  onChange={(e) => setVideo((v) => ({ ...v, [q.id]: e.target.value }))}
                  placeholder={q.status === "live" ? "Swap the YouTube link" : "YouTube link of the stream"}
                  aria-label="YouTube link"
                />
                <button type="button" className={miniBtn} disabled={!id || busy === q.id} onClick={() => id && act(q.id, () => adminStreams.live(q.id, id))}>
                  {q.status === "live" ? "Swap video" : "Go live"}
                </button>
                {q.status === "live" && (
                  <button type="button" className={miniBtn} disabled={busy === q.id} onClick={() => act(q.id, () => adminStreams.end(q.id))}>
                    End stream
                  </button>
                )}
              </div>
              {video[q.id] && !id && <p className={`${hintClass} m-0`}>Paste a YouTube watch, live or youtu.be link, or the 11-character video id.</p>}
            </article>
          );
        })}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="m-0 text-small font-semibold text-ink-2">Slots · {slots === null ? "…" : slots.length}</h3>
        {slots !== null && slots.length === 0 && <p className="m-0 text-small text-ink-3">No slots published. Members can&apos;t book until there are some.</p>}
        <ul className="m-0 p-0 list-none flex flex-col gap-1">
          {(slots ?? []).map((sl) => (
            <li key={sl.id} className="surface-tile flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2">
              <span className="num text-small text-ink-1 min-w-[190px]">{when(sl.starts_at, { end: sl.ends_at })}</span>
              <span className="flex-1 min-w-[160px] text-small text-ink-3">
                {sl.stream_id ? (
                  <>
                    {sl.stream_status === "requested" ? "Pitched" : sl.stream_status === "live" ? "Live" : "Booked"}: <b className="text-ink-2">{sl.stream_title}</b> by {sl.host_name ?? "a member"}
                  </>
                ) : (
                  "Open"
                )}
                {sl.note && ` · ${sl.note}`}
              </span>
              {sl.stream_status !== "live" &&
                (sure === sl.id ? (
                  <span className="flex flex-wrap items-center gap-2">
                    {sl.stream_id && <span className="text-tiny text-ink-3">Its host and guests are told.</span>}
                    <button type="button" className={miniBtn} disabled={busy === sl.id} onClick={() => act(sl.id, () => adminStreams.cancelSlot(sl.id, null))}>
                      Yes, cancel it
                    </button>
                    <button type="button" className={miniBtn} onClick={() => setSure(null)}>
                      Keep
                    </button>
                  </span>
                ) : (
                  <button type="button" className={miniBtn} onClick={() => setSure(sl.id)}>
                    Cancel slot
                  </button>
                ))}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
