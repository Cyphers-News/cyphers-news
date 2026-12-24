"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { PLACES_CREDIT, countryName, loadPlaces, nearestPlace, placeLabel, regionName, searchPlaces, type Place } from "@/lib/astro/places";
import { birthInstant } from "@/lib/astro/from-birth";
import { browserZone, offsetAt, zoneList } from "@/lib/astro/time";
import { useBirthSync } from "@/lib/legacy/birth-sync";
import { SyncLine } from "@/components/legacy/ui";
import { birthComplete, storeFor, useStoreBirth, type Birth, type BirthStore, type Who } from "./birth-store";

/* The form's own fields: rounder and roomier than the site's plain inputs. */
const field =
  "w-full rounded-xl bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.12)] px-3.5 py-2.5 text-[15px] text-ink-1 placeholder:text-ink-4 outline-none focus:border-primary focus:bg-[rgba(162,255,87,0.05)] disabled:opacity-50 [color-scheme:dark]";
const label = "microcap mb-1.5 block";
const link = "bg-transparent border-0 p-0 text-tiny text-ink-3 hover:text-primary cursor-pointer underline-offset-2 hover:underline";

/** "America/New_York" as "New York". */
function zoneCity(zone: string): string {
  return (zone.split("/").pop() ?? zone).replace(/_/g, " ");
}

/** "UTC−5" for an offset in minutes. */
function utcOffset(min: number): string {
  if (!min) return "UTC";
  const h = Math.floor(Math.abs(min) / 60);
  const m = Math.abs(min) % 60;
  return `UTC${min < 0 ? "−" : "+"}${h}${m ? `:${String(m).padStart(2, "0")}` : ""}`;
}

/** The zone's offset on the birth date (clocks changed over the years, so the date matters). */
function offsetAtBirth(b: Birth): string | null {
  const when = birthInstant(b);
  if (!when || !b.zone) return null;
  try {
    return utcOffset(offsetAt(b.zone, when));
  } catch {
    return null;
  }
}

/** One line for a filled-in birth: "3 Mar 1975 · 09:30 · Austin, Texas". */
export function birthLine(b: Birth): string {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(b.date) ? new Date(`${b.date}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "No date";
  const t = b.timeKnown && /^\d{2}:\d{2}$/.test(b.time) ? b.time : "time unknown";
  const p = b.place.trim() ? b.place.trim().split(",").slice(0, 2).join(",") : b.lat !== null && b.lon !== null ? `${b.lat}°, ${b.lon}°` : "place unknown";
  return `${d} · ${t} · ${p}`;
}

/**
 * Who and when and where: the one form every astrology view shares. The
 * place box searches the world's towns and fills the coordinates and the
 * time zone from the one picked, so nobody has to know their zone. The
 * member's own details are kept on their profile once signed in; anyone
 * else's (the partner, a saved person: pass their `store`) stay in this browser.
 */
export function BirthForm({ who = "self", title, store }: { who?: Who; title?: string; store?: BirthStore }) {
  const birth = store ?? storeFor(who);
  const own = !store && who === "self";
  const b = useStoreBirth(birth);
  const sync = useBirthSync(own);
  const zones = useMemo(() => zoneList(), []);
  const [more, setMore] = useState(false);
  const [zoneOpen, setZoneOpen] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const placeId = useId();

  /** Fills the zone (and a "near" label) from the nearest town, once the list is in. */
  const zoneFromPoint = (lat: number, lon: number, place?: string) => {
    loadPlaces()
      .then((rows) => {
        const near = nearestPlace(rows, lat, lon);
        if (near) birth.set({ zone: near.zone, place: place ?? `Near ${placeLabel(near)}` });
      })
      .catch(() => setNote("The town list did not load, so the time zone was not set. Pick it below."));
  };

  function locate() {
    if (!navigator.geolocation) return setNote("This browser has no location service.");
    setNote("Asking the browser…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = +pos.coords.latitude.toFixed(4);
        const lon = +pos.coords.longitude.toFixed(4);
        birth.set({ lat, lon, zone: browserZone(), place: "Current location" });
        zoneFromPoint(lat, lon);
        setNote(null);
      },
      (err) => setNote(err.message || "Location refused."),
      { timeout: 10000 },
    );
  }

  const offset = offsetAtBirth(b);
  const hasPoint = b.lat !== null && b.lon !== null;

  return (
    <form
      onSubmit={(e) => e.preventDefault()}
      className="relative rounded-[20px] border border-[rgba(255,255,255,0.1)] p-4 desk:p-5 flex flex-col gap-4 text-small"
      style={{ background: "radial-gradient(120% 120% at 0% 0%, rgba(162,255,87,0.08), transparent 55%), linear-gradient(160deg, rgba(13,22,17,0.92), rgba(5,8,7,0.92))" }}
    >
      {title && <p className="microcap m-0 text-primary">{title}</p>}

      <div className="grid gap-4 desk:grid-cols-[1.3fr_1fr_1fr]">
        <label className="block">
          <span className={label}>Name</span>
          <input value={b.name} onChange={(e) => birth.set({ name: e.target.value })} placeholder="Whose chart" autoComplete="off" className={field} />
        </label>
        <label className="block">
          <span className={label}>Date of birth</span>
          <input type="date" value={b.date} onChange={(e) => birth.set({ date: e.target.value })} min="1800-01-01" max="2050-12-31" className={field} />
        </label>
        <div>
          <span className={label}>Time of birth</span>
          <input type="time" aria-label="Time of birth" value={b.time} disabled={!b.timeKnown} onChange={(e) => birth.set({ time: e.target.value })} className={field} />
          <label className="mt-1.5 inline-flex items-center gap-[0.45em] text-tiny text-ink-3 cursor-pointer">
            <input type="checkbox" checked={!b.timeKnown} onChange={(e) => birth.set({ timeKnown: !e.target.checked })} className="accent-primary" />
            I don&apos;t know the time
          </label>
        </div>
      </div>
      {!b.timeKnown && <p className="m-0 -mt-2 text-micro text-ink-4">Without a time there is no Ascendant and no houses, and the Moon is shown as that day&apos;s range.</p>}

      <div>
        <span className={label} id={placeId}>
          Where were you born?
        </span>
        <PlaceSearch value={b.place} labelledBy={placeId} onPick={(p) => birth.set({ place: placeLabel(p), lat: p.lat, lon: p.lon, zone: p.zone })} onClear={() => birth.set({ place: "", lat: null, lon: null })} />
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-tiny text-ink-3">
          <span>
            Time zone: <span className="text-ink-1">{zoneCity(b.zone)}</span>
            {offset && <span className="text-ink-4"> · {offset} on that date</span>}
          </span>
          <button type="button" className={link} onClick={() => setZoneOpen(!zoneOpen)} aria-expanded={zoneOpen}>
            {zoneOpen ? "done" : "change"}
          </button>
          <span className="flex-1" />
          <button type="button" className={link} onClick={() => setMore(!more)} aria-expanded={more}>
            {more ? "Fewer options" : "Coordinates or my location"}
          </button>
        </div>
        {zoneOpen && (
          <select value={b.zone} onChange={(e) => birth.set({ zone: e.target.value })} aria-label="Time zone at birth" className={`${field} mt-2`}>
            {!zones.includes(b.zone) && <option value={b.zone}>{b.zone}</option>}
            {zones.map((z) => (
              <option key={z} value={z}>
                {z.replace(/_/g, " ")}
              </option>
            ))}
          </select>
        )}
        {more && (
          <div className="mt-2 grid gap-2 grid-cols-2 desk:grid-cols-[9em_9em_auto] items-center">
            <input
              type="number"
              step="0.0001"
              min={-90}
              max={90}
              value={b.lat ?? ""}
              onChange={(e) => birth.set({ lat: e.target.value === "" ? null : Number(e.target.value), place: "" })}
              onBlur={() => hasPoint && !b.place && zoneFromPoint(b.lat!, b.lon!)}
              placeholder="Lat °N"
              aria-label="Latitude, degrees north"
              className={field}
            />
            <input
              type="number"
              step="0.0001"
              min={-180}
              max={180}
              value={b.lon ?? ""}
              onChange={(e) => birth.set({ lon: e.target.value === "" ? null : Number(e.target.value), place: "" })}
              onBlur={() => hasPoint && !b.place && zoneFromPoint(b.lat!, b.lon!)}
              placeholder="Lon °E"
              aria-label="Longitude, degrees east"
              className={field}
            />
            <button type="button" onClick={locate} className="col-span-2 desk:col-span-1 justify-self-start rounded-full border border-line-ctrl bg-transparent px-4 py-2 text-small text-ink-2 hover:border-primary hover:text-ink-1 cursor-pointer">
              ◎ Use where I am now
            </button>
            <span className="col-span-2 desk:col-span-3 text-micro text-ink-4">West and south are negative. The time zone comes from the nearest town.</span>
          </div>
        )}
        {note && <p className="m-0 mt-1.5 text-micro text-warn-1">{note}</p>}
      </div>

      <p className="m-0 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-micro text-ink-4 border-t border-[rgba(255,255,255,0.07)] pt-3">
        {own ? <SyncLine state={sync} offText="Kept in this browser. Log in and it is saved to your profile." /> : <span>Kept in this browser only. Nothing is sent anywhere.</span>}
        <span className="flex items-center gap-3">
          <span>{PLACES_CREDIT}</span>
          <button type="button" onClick={birth.clear} className="bg-transparent border-0 p-0 text-ink-4 hover:text-ink-1 cursor-pointer">
            Clear
          </button>
        </span>
      </p>
    </form>
  );
}

/**
 * The place box: type a town ("austin tx", "paris, texas") and pick from
 * the list with the mouse or the arrow keys and Enter. The world list loads
 * from this site the first time the box is used.
 */
function PlaceSearch({ value, labelledBy, onPick, onClear }: { value: string; labelledBy: string; onPick: (p: Place) => void; onClear: () => void }) {
  const [q, setQ] = useState<string | null>(null);
  const [rows, setRows] = useState<Awaited<ReturnType<typeof loadPlaces>> | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const [hi, setHi] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const typing = q !== null;
  const found = useMemo(() => (rows && q ? searchPlaces(rows, q) : []), [rows, q]);

  const load = () => {
    if (rows || state === "loading") return;
    setState("loading");
    loadPlaces()
      .then((r) => {
        setRows(r);
        setState("idle");
      })
      .catch(() => setState("error"));
  };

  // a click anywhere else closes the list
  useEffect(() => {
    if (!typing) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setQ(null);
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [typing]);

  const pick = (p: Place) => {
    onPick(p);
    setQ(null);
  };

  const keys = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" && found.length) {
      e.preventDefault();
      setHi((h) => (h + 1) % found.length);
    } else if (e.key === "ArrowUp" && found.length) {
      e.preventDefault();
      setHi((h) => (h - 1 + found.length) % found.length);
    } else if (e.key === "Enter" && found[hi]) {
      e.preventDefault();
      pick(found[hi]);
    } else if (e.key === "Escape") {
      setQ(null);
    }
  };

  let status: ReactNode = null;
  if (typing && (q ?? "").trim().length >= 2) {
    if (state === "loading" || (!rows && state !== "error")) status = "Loading the world’s towns…";
    else if (state === "error") status = "The town list did not load. Try again, or use coordinates.";
    else if (!found.length) status = "No town by that name. Try adding the state or country, or use coordinates.";
  }

  return (
    <div ref={box} className="relative">
      <span aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-4 text-[15px]">
        ⌖
      </span>
      <input
        role="combobox"
        aria-labelledby={labelledBy}
        aria-expanded={typing && found.length > 0}
        aria-controls={`${labelledBy}-list`}
        aria-autocomplete="list"
        autoComplete="off"
        value={q ?? value}
        placeholder="Start typing a town, e.g. Austin, Texas"
        onFocus={load}
        onChange={(e) => {
          setQ(e.target.value);
          setHi(0);
          if (!e.target.value) onClear();
        }}
        onKeyDown={keys}
        className={`${field} pl-9 pr-9 text-[16px] py-3`}
      />
      {(q ?? value) && (
        <button
          type="button"
          aria-label="Clear the place"
          onClick={() => {
            setQ("");
            onClear();
          }}
          className="absolute right-2 top-1/2 -translate-y-1/2 grid place-items-center w-7 h-7 rounded-full border-0 bg-transparent text-ink-4 hover:text-ink-1 cursor-pointer"
        >
          ✕
        </button>
      )}
      {typing && (found.length > 0 || status) && (
        <ul
          id={`${labelledBy}-list`}
          role="listbox"
          className="absolute left-0 right-0 top-full mt-1.5 z-20 m-0 p-1.5 list-none rounded-2xl border border-[rgba(255,255,255,0.12)] bg-[rgba(8,13,10,0.97)] backdrop-blur shadow-[0_18px_50px_rgba(0,0,0,0.55)] max-h-[320px] overflow-auto"
        >
          {found.map((p, i) => (
            <li key={`${p.name}${p.lat}${p.lon}`} role="option" aria-selected={i === hi}>
              <button
                type="button"
                onMouseEnter={() => setHi(i)}
                onClick={() => pick(p)}
                className={`w-full flex items-center justify-between gap-3 text-left rounded-xl border-0 px-3 py-2 cursor-pointer ${i === hi ? "bg-[rgba(162,255,87,0.1)]" : "bg-transparent"}`}
              >
                <span className="min-w-0">
                  <span className="block text-[15px] text-ink-1 truncate">{p.name}</span>
                  <span className="block text-tiny text-ink-3 truncate">{[regionName(p), countryName(p.country)].filter(Boolean).join(", ")}</span>
                </span>
                <span className="shrink-0 text-micro text-ink-4">{zoneCity(p.zone)} time</span>
              </button>
            </li>
          ))}
          {status && <li className="px-3 py-2 text-tiny text-ink-3">{status}</li>}
        </ul>
      )}
    </div>
  );
}

/**
 * The birth details as one line once they are filled in, opening to the
 * form with Edit. Until the details are complete the form stays open; once a
 * field is touched it stays open until Done, so the date does not fold it
 * away before the time and the place.
 */
export function BirthCard({ who = "self", store, title, badge, startOpen = false, onOpenChange }: { who?: Who; store?: BirthStore; title?: string; badge?: ReactNode; startOpen?: boolean; onOpenChange?: (open: boolean) => void }) {
  const birth = store ?? storeFor(who);
  const b = useStoreBirth(birth);
  const own = !store && who === "self";
  const sync = useBirthSync(own);
  const [openState, setOpenState] = useState<boolean | null>(startOpen ? true : null);
  const open = openState;
  // a page that shows the summary itself (the chart's header) hears when the form opens and closes
  const setOpen = (o: boolean) => {
    setOpenState(o);
    onOpenChange?.(o);
  };
  const complete = birthComplete(b);
  const editing = open ?? !complete;
  if (editing) {
    return (
      <div className="flex flex-col gap-2" onFocusCapture={() => open === null && setOpen(true)}>
        <BirthForm who={who} store={store} title={title} />
        {complete && (
          <button type="button" onClick={() => setOpen(false)} className="self-end rounded-full border-0 bg-primary px-5 py-2 text-small font-semibold cursor-pointer" style={{ color: "#06100a" }}>
            Done
          </button>
        )}
      </div>
    );
  }
  return (
    <div
      className="flex items-center gap-3 rounded-2xl border border-[rgba(255,255,255,0.09)] px-3.5 py-2.5"
      style={{ background: "linear-gradient(160deg, rgba(13,22,17,0.92), rgba(5,8,7,0.92))" }}
    >
      {badge ?? (
        <span aria-hidden="true" className="grid place-items-center w-8 h-8 shrink-0 rounded-full bg-[rgba(162,255,87,0.12)] text-primary text-[15px]">
          ☉
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="m-0 text-small text-ink-1 font-semibold truncate">{b.name.trim() || title || "Birth details"}</p>
        <p className="m-0 text-tiny text-ink-3 truncate">{birthLine(b)}</p>
        {own && <SyncLine state={sync} offText="Kept in this browser. Log in and they are saved to your profile." className="block text-micro text-ink-4" />}
      </div>
      <button type="button" onClick={() => setOpen(true)} aria-expanded={false} className="shrink-0 rounded-full border border-line-ctrl bg-transparent px-3.5 py-1 text-tiny text-ink-2 hover:border-primary hover:text-ink-1 cursor-pointer">
        Edit
      </button>
    </div>
  );
}
