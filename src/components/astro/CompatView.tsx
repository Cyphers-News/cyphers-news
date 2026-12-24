"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import fx from "./astro.module.css";
import { compatibilityReport } from "@/lib/reports/builders";
import { compatBoard } from "@/lib/reports/compat-board";
import { CompatBoard, MODE_LOOK, ModeChooser, useCompatMode } from "./CompatBoard";
import { AstroStrip } from "./AstroStrip";
import { BirthCard } from "./BirthForm";
import { ZodiacSwitch } from "./ChartView";
import { birth, birthComplete, movePartnerToPeople, people, setZodiac, usePeople, useStoreBirth, useZodiac, type Person } from "./birth-store";
import { useMyAvatar } from "./my-avatar";

const ME = "self";
/** A side nobody has been picked for yet (after Start over). */
const BLANK = "";

/**
 * Compatibility, as a tab of Astrology: pick two people (you and anyone in
 * your People list, or any two of them) and read the pair. Their details are
 * edited here or in the chart's People panel; it follows the zodiac switch.
 */
export function CompatView() {
  const zodiac = useZodiac();
  const saved = usePeople();
  const [a, setA] = useState<string>(ME);
  const [b, setB] = useState<string | null>(null);

  // the old compatibility form kept one "other person": they join People, once (and so become a pick below)
  useEffect(() => {
    movePartnerToPeople();
  }, []);

  const pic = useMyAvatar();
  // the second person defaults to the first saved one who is not the first pick; Start over leaves both blank
  const second = b === BLANK ? BLANK : b && (b === ME || saved.some((p) => p.id === b)) ? b : (saved.find((p) => p.id !== a)?.id ?? null);
  const blank = a === BLANK || second === BLANK;
  const storeOf = (id: string | null) => (id === ME ? birth : id ? people.store(id) : null);
  const sa = storeOf(a) ?? birth;
  const sb = storeOf(second);
  const ba = useStoreBirth(sa);
  const bb = useStoreBirth(sb ?? birth);
  const today = useMemo(() => new Date(), []);
  const ready = !blank && sb !== null && second !== a && birthComplete(ba) && birthComplete(bb);
  const report = useMemo(() => (ready ? compatibilityReport(ba, bb, today, zodiac) : null), [ready, ba, bb, today, zodiac]);
  const mode = useCompatMode();
  const look = MODE_LOOK[mode ?? "lovers"];
  // the board: both charts, the numbers, and the match scored as lovers or friends (shared with
  // the Reports library, which draws a saved reading's board again the same way)
  const board = useMemo(() => (ready && mode && report ? compatBoard(ba, bb, mode, zodiac, today, report) : null), [ready, mode, report, ba, bb, zodiac, today]);

  const addSomeone = (name: string) => {
    const id = people.add(name.trim());
    if (id) setB(id);
  };
  /** Both sides back to a blank pick. Nobody is removed from People and your own birth details stay. */
  const startOver = () => {
    setA(BLANK);
    setB(BLANK);
    requestAnimationFrame(() => document.getElementById("pick-first-person")?.focus());
  };

  return (
    <div className="flex flex-col gap-4 max-w-[1180px]">
      <div className="print:hidden">
        <AstroStrip kicker={`Astrology · ${zodiac === "sidereal" ? "Sidereal" : "Tropical"}`} title="Compatibility">
          <ZodiacSwitch value={zodiac} onChange={setZodiac} />
        </AstroStrip>
      </div>

      {mode === null && (
        <div className="print:hidden">
          <ModeChooser />
        </div>
      )}

      <div className="print:hidden flex items-center justify-between gap-3 -mb-1">
        <p className="m-0 microcap text-ink-3">Who’s in the match</p>
        {!(a === BLANK && second === BLANK) && (
          <button
            type="button"
            onClick={startOver}
            title="Empty both sides and pick again. Nobody is deleted."
            className="rounded-full border border-[rgba(255,255,255,0.18)] bg-[rgba(5,8,7,0.6)] px-4 py-[7px] text-tiny font-semibold text-ink-1 cursor-pointer hover:border-primary hover:-translate-y-px transition-transform"
          >
            <span aria-hidden="true">↺</span> Start over
          </button>
        )}
      </div>

      <div className="print:hidden grid gap-3 desk:grid-cols-[1fr_auto_1fr] items-start">
        <Side
          tint="#a2ff57"
          label="First person"
          value={a}
          pic={pic}
          onChange={setA}
          other={second}
          saved={saved}
          storeId={a}
          onAdd={(name) => {
            const id = people.add(name.trim());
            if (id) setA(id);
          }}
        />
        <span
          aria-hidden="true"
          className={`hidden desk:grid place-items-center self-center w-14 h-14 rounded-full border text-[24px] ${ready ? fx.pop : ""}`}
          style={{ color: look.c, borderColor: `${look.c}88`, background: `radial-gradient(closest-side, ${look.c}38, transparent)`, boxShadow: `0 0 26px ${look.c}4d, inset 0 0 18px rgba(162,255,87,0.18)`, textShadow: `0 0 14px ${look.c}` }}
        >
          {look.glyph}
        </span>
        {second !== null ? (
          <Side tint="#ff8fc8" label="Second person" value={second} onChange={setB} other={a} saved={saved} storeId={second} onAdd={addSomeone} pic={pic} />
        ) : (
          <div className="rounded-[22px] border border-dashed p-5 flex flex-col gap-3" style={{ borderColor: "rgba(255,143,200,0.45)", background: "radial-gradient(120% 100% at 100% 0%, rgba(255,143,200,0.1), transparent 60%)" }}>
            <p className="m-0 microcap">Second person</p>
            <AddPerson onAdd={addSomeone} autoFocus />
          </div>
        )}
      </div>

      {!report ? (
        <p className="m-0 text-small text-ink-3 print:hidden">{blank ? "Pick two people to read the pair." : second === a ? "Pick two different people." : "Fill in both dates of birth to read the pair."}</p>
      ) : mode === null ? (
        <p className="m-0 text-small text-ink-3 print:hidden">Pick lovers or friends above and the reading opens.</p>
      ) : board ? (
        <CompatBoard match={board.match} a={board.ca} b={board.cb} da={board.da} db={board.db} ea={board.ea} eb={board.eb} exprNote={board.exprNote} names={board.names} zodiac={zodiac} report={board.report} />
      ) : null}
      <p className="m-0 text-micro text-ink-4 print:hidden">Written from an open-source ephemeris (astronomy-engine) and the numbers of the name and date. A reading, not a prediction; what you do with it is yours.</p>
    </div>
  );
}

function Side({ tint, label, value, onChange, other, saved, storeId, onAdd, pic }: { tint: string; label: string; value: string; onChange: (id: string) => void; other: string | null; saved: Person[]; storeId: string; onAdd?: (name: string) => void; pic: string | null }) {
  const store = storeId === ME || storeId === BLANK ? undefined : people.store(storeId);
  const pickId = `pick-${label.toLowerCase().replace(/\s+/g, "-")}`;
  const [adding, setAdding] = useState(false);
  return (
    <div
      className="flex flex-col gap-2 min-w-0 rounded-[22px] rounded-bl-[6px] border p-3"
      style={{ borderColor: `color-mix(in srgb, ${tint} 35%, transparent)`, background: `radial-gradient(120% 90% at 0% 0%, color-mix(in srgb, ${tint} 12%, transparent), transparent 60%)`, boxShadow: `0 0 30px -14px ${tint}` } as CSSProperties}
    >
      <div className="flex items-center gap-2">
        <label className="microcap shrink-0" htmlFor={pickId} style={{ color: tint }}>
          <span aria-hidden="true" className="inline-block w-2 h-2 rounded-full mr-1.5 align-middle" style={{ background: tint, boxShadow: `0 0 8px ${tint}` }} />
          {label}
        </label>
        <select
          id={pickId}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="min-w-0 flex-1 rounded-full bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.12)] px-3.5 py-1.5 text-small text-ink-1 [color-scheme:dark]"
        >
          {value === BLANK && (
            <option value={BLANK} disabled>
              Pick someone…
            </option>
          )}
          <option value={ME} disabled={other === ME}>
            You
          </option>
          {saved.map((p) => (
            <option key={p.id} value={p.id} disabled={other === p.id}>
              {p.birth.name.trim() || "Unnamed"}
            </option>
          ))}
        </select>
        {onAdd && (
          <button type="button" onClick={() => setAdding(!adding)} aria-expanded={adding} className="shrink-0 rounded-full border border-dashed border-line-ctrl bg-transparent px-3 py-1.5 text-small text-ink-2 hover:border-primary hover:text-ink-1 cursor-pointer">
            {adding ? "Cancel" : "+ New"}
          </button>
        )}
      </div>
      {adding && onAdd && (
        <AddPerson
          autoFocus
          onAdd={(name) => {
            onAdd(name);
            setAdding(false);
          }}
        />
      )}
      {storeId === BLANK ? (
        !adding && (
          <p className="m-0 rounded-2xl border border-dashed px-3.5 py-3 text-tiny text-ink-3" style={{ borderColor: `color-mix(in srgb, ${tint} 40%, transparent)` }}>
            Pick someone above{onAdd ? ", or + New to add them" : ""}.
          </p>
        )
      ) : (
        <BirthCard
          key={storeId}
          store={store}
          title={storeId === ME ? "You" : "Kept in this browser only"}
          badge={
            storeId === ME && pic ? (
              // eslint-disable-next-line @next/next/no-img-element -- the member's own picture, as on their chart
              <img src={pic} alt="" className="w-9 h-9 shrink-0 rounded-full object-cover" style={{ boxShadow: `0 0 0 2px ${tint}, 0 0 14px -2px ${tint}` }} />
            ) : undefined
          }
        />
      )}
    </div>
  );
}

/** Name someone and add them in one go; their birth details open under it, ready to fill. */
function AddPerson({ onAdd, autoFocus }: { onAdd: (name: string) => void; autoFocus?: boolean }) {
  const [name, setName] = useState("");
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        onAdd(name);
        setName("");
      }}
    >
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Their name"
        aria-label="Their name"
        autoFocus={autoFocus}
        maxLength={60}
        className="min-w-0 flex-1 rounded-xl bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.12)] px-3.5 py-2 text-[15px] text-ink-1 placeholder:text-ink-4 outline-none focus:border-primary"
      />
      <button type="submit" className="shrink-0 rounded-full border-0 bg-primary px-5 py-2 text-small font-semibold cursor-pointer" style={{ color: "#06100a" }}>
        Add
      </button>
    </form>
  );
}
