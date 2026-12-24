"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NotSetUp } from "@/lib/social/api";
import { embedUrl, streams, when, type ScheduledStream, type Slot } from "@/lib/social/streams";
import { PageHead } from "@/components/community/ui";
import { primaryBtn, successClass } from "@/components/form-styles";
import { NavIcon } from "@/components/nav/NavIcon";
import { Avatar } from "@/components/ui";
import { usePoll } from "@/components/community/use-poll";
import { previewFeedback } from "@/lib/community/posts";
import { ChannelPitch } from "./ChannelPitch";
import { BookSheet } from "./BookSheet";
import { OnlineRail } from "./OnlineRail";
import { YourStreams } from "./YourStreams";
import { useNow } from "./use-now";
import s from "./social.module.css";

const STEPS = [
  { title: "Pick a slot", text: "Choose an open time on the Cyphers YouTube channel." },
  { title: "Pitch your topic", text: "A title and a few lines on what you'll cover." },
  { title: "Get the yes", text: "An admin checks it, and your stream goes on the schedule." },
  { title: "Bring your guests", text: "Invite members, then plan the show together in shared notes." },
];

type Load<T> = { state: "loading" } | { state: "ready"; items: T } | { state: "off" } | { state: "error"; message: string };

const settle = <T,>(p: Promise<T>): Promise<Load<T>> =>
  p.then(
    (items) => ({ state: "ready", items }) as const,
    (e) => (e instanceof NotSetUp ? { state: "off" } : { state: "error", message: (e as Error).message }),
  );

/** Days, hours, minutes and seconds until `at`, or null once it has come. */
function countdown(at: string, now: number | null): string[] | null {
  if (now === null) return null;
  let left = Math.floor((new Date(at).getTime() - now) / 1000);
  if (left <= 0) return null;
  const d = Math.floor(left / 86400);
  left -= d * 86400;
  const h = Math.floor(left / 3600);
  left -= h * 3600;
  const m = Math.floor(left / 60);
  return [d, h, m, left - m * 60].map((n) => String(n).padStart(2, "0"));
}

/**
 * Livestream (Social pack): the stage where a member's stream plays from
 * the Cyphers YouTube channel (the privacy-enhanced player, once an admin
 * marks it live), what is on air next with a countdown, who is online, the
 * schedule, open slots to book, and the member's own streams and invites
 * with their shared show notes (migration 20261216000000). Before that
 * migration has run, every section shows its empty state honestly.
 */
export function LivestreamView({ userId }: { userId: string }) {
  const [own, setOwn] = useState(false);
  const book = useRef<HTMLElement>(null);
  const [flash, setFlash] = useState(0);
  const [sched, setSched] = useState<Load<ScheduledStream[]>>({ state: "loading" });
  const [slots, setSlots] = useState<Load<Slot[]>>({ state: "loading" });
  const [picked, setPicked] = useState<Slot | null>(null);
  const [sent, setSent] = useState(false);
  const [version, setVersion] = useState(0);
  const now = useNow();

  // the schedule is checked every half minute, so the stage lights up when a stream goes live
  const loadSchedule = useCallback(async () => setSched(await settle(streams.schedule())), []);
  usePoll(loadSchedule, 30_000);

  useEffect(() => {
    let alive = true;
    void settle(streams.openSlots()).then((r) => alive && setSlots(r));
    return () => {
      alive = false;
    };
  }, [version]);

  const goBook = () => {
    book.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    setFlash((n) => n + 1);
  };

  const list = sched.state === "ready" ? sched.items : [];
  const live = list.find((x) => x.status === "live" && x.youtube_id) ?? null;
  const upcoming = list.filter((x) => x.status === "approved");
  const next = upcoming[0] ?? null;
  const clock = next ? countdown(next.starts_at, now) : null;

  // open slots, a row per day in the visitor's own time zone
  const days = useMemo(() => {
    if (slots.state !== "ready") return [];
    const out: { day: string; slots: Slot[] }[] = [];
    for (const sl of slots.items) {
      const day = new Date(sl.starts_at).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
      const last = out[out.length - 1];
      if (last?.day === day) last.slots.push(sl);
      else out.push({ day, slots: [sl] });
    }
    return out;
  }, [slots]);

  return (
    <div className={`${s.page} flex flex-col gap-9`}>
      <PageHead title="Livestream">
        <button
          type="button"
          className={primaryBtn}
          onClick={() => {
            setOwn(false);
            goBook();
          }}
        >
          <NavIcon name="live" size={17} />
          Pitch a stream
        </button>
      </PageHead>

      <div className="flex flex-wrap items-center gap-3">
        <p className="m-0 text-ink-1 flex-[1_1_340px]">
          Members can request a slot on the <strong>Cyphers YouTube channel</strong>. An admin reviews each pitch and sets up
          the broadcast link.
        </p>
        {previewFeedback && (
          <button
            type="button"
            className={s.chip}
            onClick={() => {
              setOwn(true);
              goBook();
            }}
          >
            Pitch my own YouTube stream ↗
          </button>
        )}
      </div>
      {/* the stage: the stream plays here when it is live */}
      <section aria-label="On air" className={s.stage}>
        {live ? (
          <div className={`${s.glass} ${s.screen} ${s.screenLive}`}>
            <iframe
              className={s.player}
              src={embedUrl(live.youtube_id as string)}
              title={`${live.title}, live on the Cyphers YouTube channel`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
            />
            <span className={`${s.badge} ${s.badgeLive}`}>
              <span className={s.badgeDot} aria-hidden="true" />
              LIVE
            </span>
          </div>
        ) : (
          <div className={`${s.glass} ${s.screen}`}>
            <span className={s.badge}>
              <span className={s.badgeDot} aria-hidden="true" />
              OFF AIR
            </span>
            <div>
              <div className={s.beacon} aria-hidden="true">
                <NavIcon name="live" size={34} />
              </div>
              <p className={`display m-0 text-[clamp(1.9rem,4vw,2.8rem)] leading-[0.95] ${s.grad}`}>Nothing live right now</p>
              <p className="m-0 mt-2 text-small text-ink-3 max-w-[44ch] mx-auto">
                When a member goes live on the Cyphers YouTube channel, the stream plays right here, with their guests beside
                it.
              </p>
            </div>
          </div>
        )}

        <div className={s.side}>
          {live ? (
            <div className={`${s.glass} ${s.next}`}>
              <p className={s.eyebrow}>
                <span className={`${s.dot} ${s.dotLive}`} aria-hidden="true" />
                On air now
              </p>
              <p className="m-0 font-semibold text-ink-1 text-[1.1rem] leading-tight">{live.title}</p>
              <Crew host={live} />
              {live.pitch && <p className="m-0 text-small text-ink-3 line-clamp-4">{live.pitch}</p>}
              <a
                href={`https://www.youtube.com/watch?v=${live.youtube_id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="self-start mt-auto text-small font-semibold text-ink-2 hover:text-ink-1 underline underline-offset-4"
              >
                Watch on YouTube ↗
              </a>
            </div>
          ) : (
            <div className={`${s.glass} ${s.next}`}>
              {!next && sched.state === "ready" ? (
                <>
                  <p className={s.eyebrow}>Example pitch · Unscheduled</p>
                  <h2 className="display text-[2rem] leading-none m-0">The numbers behind the music</h2>
                  <p className="m-0 text-ink-2">
                    Two members compare album titles and release dates live, then try three tracks picked by the chat.
                  </p>
                  <p className="m-0 text-small text-ink-2">30 minutes · Host + guest · Cyphers YouTube</p>
                </>
              ) : (
                <>
                  <p className={s.eyebrow}>On air next</p>
                  <div className={s.clock} aria-hidden={!clock}>
                    {["Days", "Hrs", "Min", "Sec"].map((u, i) => (
                      <span key={u} className={s.clockCell}>
                        <span className={s.clockNum}>{clock ? clock[i] : "--"}</span>
                        <span className={s.clockUnit}>{u}</span>
                      </span>
                    ))}
                  </div>
                  {next ? (
                    <>
                      <p className="m-0 font-semibold text-ink-1">{next.title}</p>
                      <p className="m-0 text-small text-ink-3">{when(next.starts_at, { end: next.ends_at })}</p>
                      <Crew host={next} />
                    </>
                  ) : (
                    <>
                      <p className="m-0 font-semibold text-ink-1">
                        {sched.state === "loading" ? "Checking the schedule…" : "Nothing booked yet"}
                      </p>
                      <p className="m-0 text-small text-ink-3">
                        The next stream counts down here once it&apos;s on the schedule.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setOwn(false);
                          goBook();
                        }}
                        className="self-start mt-auto bg-transparent border-0 p-0 text-small font-semibold text-ink-2 hover:text-ink-1 cursor-pointer underline underline-offset-4"
                      >
                        View slots →
                      </button>
                    </>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </section>

      {sched.state === "error" && (
        <p className="m-0 text-small text-danger-text">The schedule didn&apos;t load: {sched.message}</p>
      )}

      <OnlineRail userId={userId} />

      {upcoming.length > 0 && (
        <section aria-labelledby="coming-up" className="flex flex-col gap-3">
          <h2 id="coming-up" className={s.eyebrow}>
            Coming up
          </h2>
          <ul className="m-0 p-0 list-none flex flex-col gap-2">
            {upcoming.map((x) => (
              <li key={x.id} className={`${s.glass} ${s.lift} ${s.slotRow}`}>
                <span className={s.slotWhen}>{when(x.starts_at, { end: x.ends_at })}</span>
                <span className="flex-1 min-w-[220px] flex flex-col gap-1">
                  <span className="font-semibold text-ink-1">{x.title}</span>
                  {x.pitch && <span className="text-small text-ink-3 line-clamp-2">{x.pitch}</span>}
                </span>
                <Crew host={x} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* booking: Calendly-style, slots published by an admin */}
      <section ref={book} id="book" aria-labelledby="book-title" className="flex flex-col gap-4 scroll-mt-24">
        <h2 id="book-title" className="display m-0 text-[clamp(1.8rem,3.4vw,2.4rem)] leading-none">
          Pitch a stream
        </h2>
        {previewFeedback && (
          <div className="flex flex-wrap gap-2">
            <button className={s.chip} aria-pressed={!own} onClick={() => setOwn(false)}>
              Cyphers channel
            </button>
            <button className={s.chip} aria-pressed={own} onClick={() => setOwn(true)}>
              My YouTube channel
            </button>
          </div>
        )}
        {previewFeedback && (
          <div hidden={!own}>
            <ChannelPitch userId={userId} />
          </div>
        )}
        {!own && (
          <>
            <ol className={`${s.steps} m-0 p-0 list-none`}>
              {STEPS.map((st) => (
                <li key={st.title} className={`${s.glass} ${s.lift} ${s.step}`}>
                  <p className={s.stepTitle}>{st.title}</p>
                  <p className={s.stepText}>{st.text}</p>
                </li>
              ))}
            </ol>

            {sent && (
              <p className={`${successClass} m-0`} role="status">
                {previewFeedback
                  ? "Pitch preview added to your local notifications. No slot was booked."
                  : "Pitch submitted. Check Notifications for the decision."}
              </p>
            )}

            {slots.state === "loading" ? (
              <div className={s.chips} aria-label="Loading open slots">
                {Array.from({ length: 4 }, (_, i) => (
                  <span key={i} className={`${s.chip} opacity-40`} aria-hidden="true">
                    --:--
                  </span>
                ))}
              </div>
            ) : days.length > 0 ? (
              <div key={flash} className={`flex flex-col gap-4 ${flash ? s.flash : ""}`}>
                {days.map((d) => (
                  <div key={d.day} className="flex flex-col gap-2">
                    <p className="m-0 text-small font-semibold text-ink-2">{d.day}</p>
                    <div className={s.chips}>
                      {d.slots.map((sl) => (
                        <button
                          key={sl.id}
                          type="button"
                          className={s.chip}
                          onClick={() => setPicked(sl)}
                          title={sl.note ?? undefined}
                        >
                          <span className="num">
                            {new Date(sl.starts_at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}–
                            {new Date(sl.ends_at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
                          </span>
                          {sl.note && <span className="text-ink-3"> · {sl.note}</span>}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                <p className="m-0 text-tiny text-ink-3">Times are in your own time zone. Pick one to pitch your stream.</p>
              </div>
            ) : (
              <div key={flash} className={`${s.ghost} ${flash ? s.flash : ""}`}>
                <p className={s.ghostTitle}>{slots.state === "off" ? "Booking opens soon" : "No open slots yet"}</p>
                {slots.state === "error"
                  ? `The slots didn't load: ${slots.message}`
                  : "When slots for the Cyphers YouTube channel are published, they show here as a calendar of open times. Pick one, pitch your topic, and you're in the queue. Times show in your own time zone."}
              </div>
            )}
          </>
        )}
      </section>

      <YourStreams userId={userId} version={version} />

      {picked && (
        <BookSheet
          userId={userId}
          slot={picked}
          onClose={() => setPicked(null)}
          onSent={() => {
            setPicked(null);
            setSent(true);
            setVersion((v) => v + 1);
          }}
        />
      )}
    </div>
  );
}

/** The host and accepted guests, as overlapping faces with the host's name. */
function Crew({ host }: { host: ScheduledStream }) {
  const others = host.guests.length;
  return (
    <span className="inline-flex items-center gap-2 text-small text-ink-2">
      <span className="flex -space-x-2">
        <Avatar src={host.host_avatar} name={host.host_name ?? "Host"} size={28} />
        {host.guests.slice(0, 5).map((g) => (
          <Avatar key={g.id} src={g.avatar} name={g.name ?? "Guest"} size={28} />
        ))}
      </span>
      <span>
        <b className="text-ink-1 font-semibold">{host.host_name ?? "A member"}</b>
        {others > 0 && ` with ${others === 1 ? (host.guests[0].name ?? "a guest") : `${others} guests`}`}
      </span>
    </span>
  );
}
