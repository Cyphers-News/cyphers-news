"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { inputClass, miniBtn } from "@/components/form-styles";
import { akashic, LIMITS, newId, useAkashic, type CentreState, type Source } from "@/lib/akashic/store";
import css from "./akashic.module.css";

/**
 * The seven energy centres as the yoga and tantra traditions name them, top
 * to bottom. The rainbow colours are a 20th-century Western addition; here
 * they are drawn in the site's own palette. Lines written for this platform.
 */
const CENTRES = [
  { id: "crown", name: "Crown", sk: "Sahasrara", g: "✧", c: "#f6ffee", line: "Connection beyond yourself: spirit, meaning, the bigger picture." },
  { id: "third-eye", name: "Third eye", sk: "Ajna", g: "◉", c: "#9cc8ff", line: "Intuition and inner sight: knowing before you can explain it." },
  { id: "throat", name: "Throat", sk: "Vishuddha", g: "◌", c: "#3ae1da", line: "Expression and truth: saying what you mean, being heard." },
  { id: "heart", name: "Heart", sk: "Anahata", g: "♡", c: "#a2ff57", line: "Love and compassion, for others and for yourself." },
  { id: "solar", name: "Solar plexus", sk: "Manipura", g: "☀︎", c: "#ffd447", line: "Will and confidence: your power to act and choose." },
  { id: "sacral", name: "Sacral", sk: "Svadhisthana", g: "◡", c: "#ff8fc8", line: "Pleasure, creativity and feeling: what moves you." },
  { id: "root", name: "Root", sk: "Muladhara", g: "▽", c: "#ff5a6e", line: "Safety and belonging: body, home, money, ground." },
] as const;

const STATE_LABEL: Record<CentreState, string> = { "": "Not sure", open: "Open", balanced: "Balanced", blocked: "Blocked" };
const SOURCE_LABEL: Record<Exclude<Source, "">, string> = { self: "My own Records session", practitioner: "A practitioner's reading", intuition: "Meditation and intuition" };

/** The soul energy profile: what the member received, kept in their own words. */
export function SoulProfile() {
  const { profile } = useAkashic();
  const [centre, setCentre] = useState<string | null>(null);
  const picked = CENTRES.find((c) => c.id === centre) ?? null;
  const [gift, setGift] = useState("");
  const [block, setBlock] = useState("");

  return (
    <div className="flex flex-col gap-5">
      <div className="rounded-[22px] border border-[rgba(156,200,255,0.25)] p-4 desk:p-5 flex flex-col gap-2" style={{ background: "radial-gradient(120% 120% at 0% 0%, rgba(156,200,255,0.14), transparent 60%), rgba(5,8,7,0.6)" }}>
        <p className="m-0 text-small text-ink-1 leading-[1.6]">
          In Theosophy and in modern spiritual practice, the Akashic Records are a record of every soul&apos;s journey, read in meditation or by a trained reader. This site can&apos;t read them for you. This is a place to keep what you receive: from your own Records work, a practitioner&apos;s reading, or your own intuition.
        </p>
        <p className="m-0 text-tiny text-ink-3">A spiritual practice, not a fact the site can check. Kept in this browser only, and removed if you delete your account.</p>
      </div>

      <div className="grid grid-cols-1 gap-5 desk:grid-cols-[300px_1fr] items-start">
        {/* the energy column: tap a centre to say how it is */}
        <section aria-labelledby="ak-centres" className="rounded-[24px] border border-[rgba(255,255,255,0.1)] bg-[rgba(5,8,7,0.6)] p-4 flex flex-col gap-3">
          <h3 id="ak-centres" className="m-0 font-display font-normal text-[24px] leading-none tracking-[0.03em] text-ink-1">
            Your energy centres
          </h3>
          <div className="relative flex flex-col items-center gap-3 py-1">
            <span aria-hidden="true" className={css.spine} />
            {CENTRES.map((c) => {
              const st = profile.centres[c.id]?.state ?? "";
              return (
                <button
                  key={c.id}
                  type="button"
                  className={css.centre}
                  data-state={st}
                  aria-pressed={centre === c.id}
                  aria-label={`${c.name}: ${STATE_LABEL[st]}`}
                  title={`${c.name} (${c.sk})`}
                  style={{ "--c": c.c } as CSSProperties}
                  onClick={() => setCentre(centre === c.id ? null : c.id)}
                >
                  <span aria-hidden="true">{c.g}</span>
                </button>
              );
            })}
          </div>
          {picked ? (
            <div className="flex flex-col gap-2 rounded-[16px] border p-3" style={{ borderColor: `${picked.c}55`, background: `${picked.c}0f` }}>
              <p className="m-0 text-small font-semibold" style={{ color: picked.c }}>
                {picked.name} <span className="text-ink-4 font-normal">· {picked.sk}</span>
              </p>
              <p className="m-0 text-tiny text-ink-2">{picked.line}</p>
              <div role="group" aria-label={`How the ${picked.name} centre is`} className="flex flex-wrap gap-1">
                {(["open", "balanced", "blocked", ""] as CentreState[]).map((s) => {
                  const on = (profile.centres[picked.id]?.state ?? "") === s;
                  return (
                    <button key={s || "unsure"} type="button" aria-pressed={on} className={`${miniBtn} ${on ? "bg-btn-active text-ink-1" : ""}`} onClick={() => akashic.setProfile({ centres: { ...profile.centres, [picked.id]: { state: s, note: profile.centres[picked.id]?.note ?? "" } } })}>
                      {STATE_LABEL[s]}
                    </button>
                  );
                })}
              </div>
              <Blurred
                key={picked.id}
                label={`Notes on the ${picked.name} centre`}
                value={profile.centres[picked.id]?.note ?? ""}
                max={LIMITS.centreNote}
                rows={3}
                onSave={(note) => akashic.setProfile({ centres: { ...profile.centres, [picked.id]: { state: profile.centres[picked.id]?.state ?? "", note } } })}
              />
            </div>
          ) : (
            <p className="m-0 text-tiny text-ink-3">Tap a centre to note how it feels: open, balanced or blocked. The seven centres come from the yoga and tantra traditions.</p>
          )}
        </section>

        <div className="flex flex-col gap-4">
          <Panel title="Where you come from" tint="#9cc8ff" hint="What you sense about your soul's beginnings, in your own words. Leave it blank if nothing has come to you yet.">
            <Blurred label="Where you come from" value={profile.origin} max={LIMITS.origin} rows={3} onSave={(origin) => akashic.setProfile({ origin })} />
          </Panel>

          <Panel title="Natural gifts" tint="#ffd447" hint="What comes naturally to you and lights you up.">
            <ul className="m-0 p-0 list-none flex flex-wrap gap-1.5">
              {profile.gifts.map((g, i) => (
                <li key={`${g}-${i}`} className="inline-flex max-w-full items-center gap-1 [overflow-wrap:anywhere] rounded-full border border-[rgba(255,212,71,0.4)] bg-[rgba(255,212,71,0.08)] pl-3 pr-1 py-0.5 text-tiny text-ink-1">
                  {g}
                  <button type="button" aria-label={`Remove ${g}`} className="grid place-items-center w-5 h-5 rounded-full border-0 bg-transparent text-ink-3 hover:text-ink-1 cursor-pointer" onClick={() => akashic.setProfile({ gifts: profile.gifts.filter((_, j) => j !== i) })}>
                    ×
                  </button>
                </li>
              ))}
            </ul>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const t = gift.trim();
                if (!t || profile.gifts.length >= LIMITS.gifts) return;
                akashic.setProfile({ gifts: [...profile.gifts, t] });
                setGift("");
              }}
            >
              <input className={`${inputClass} text-[16px] desk:text-small`} value={gift} maxLength={LIMITS.text} onChange={(e) => setGift(e.target.value)} placeholder={profile.gifts.length >= LIMITS.gifts ? `${LIMITS.gifts} is the most` : "Add a gift, e.g. calming people down"} aria-label="Add a gift" disabled={profile.gifts.length >= LIMITS.gifts} />
              <button type="submit" className={miniBtn} disabled={!gift.trim() || profile.gifts.length >= LIMITS.gifts}>
                Add
              </button>
            </form>
          </Panel>

          <Panel title="Patterns you're working on" tint="#ff5a6e" hint="Fears, habits or old patterns you are working through. Tick one when it feels resolved.">
            <ul className="m-0 p-0 list-none flex flex-col gap-1">
              {profile.blocks.map((bl) => (
                <li key={bl.id} className="flex items-center gap-2 text-small">
                  <label className="flex flex-1 items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={bl.cleared} onChange={() => akashic.setProfile({ blocks: profile.blocks.map((x) => (x.id === bl.id ? { ...x, cleared: !x.cleared } : x)) })} className="accent-[#a2ff57] w-4 h-4" />
                    <span className={`min-w-0 [overflow-wrap:anywhere] ${bl.cleared ? "text-ink-4 line-through" : "text-ink-1"}`}>{bl.text}</span>
                  </label>
                  <button type="button" aria-label={`Remove ${bl.text}`} className="grid place-items-center w-6 h-6 rounded-full border-0 bg-transparent text-ink-3 hover:text-ink-1 cursor-pointer" onClick={() => akashic.setProfile({ blocks: profile.blocks.filter((x) => x.id !== bl.id) })}>
                    ×
                  </button>
                </li>
              ))}
            </ul>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const t = block.trim();
                if (!t || profile.blocks.length >= LIMITS.blocks) return;
                akashic.setProfile({ blocks: [...profile.blocks, { id: newId(), text: t, cleared: false }] });
                setBlock("");
              }}
            >
              <input className={`${inputClass} text-[16px] desk:text-small`} value={block} maxLength={LIMITS.text} onChange={(e) => setBlock(e.target.value)} placeholder={profile.blocks.length >= LIMITS.blocks ? `${LIMITS.blocks} is the most` : "Add one, e.g. fear of being seen"} aria-label="Add a pattern you're working on" disabled={profile.blocks.length >= LIMITS.blocks} />
              <button type="submit" className={miniBtn} disabled={!block.trim() || profile.blocks.length >= LIMITS.blocks}>
                Add
              </button>
            </form>
          </Panel>

          <Panel title="Lessons and purpose" tint="#a2ff57" hint="What this life is for, as you've received it: the lessons, the work, the direction.">
            <Blurred label="Lessons and purpose" value={profile.lessons} max={LIMITS.lessons} rows={5} onSave={(lessons) => akashic.setProfile({ lessons })} />
          </Panel>

          <Panel title="Where this came from" tint="#3ae1da">
            <div className="flex flex-wrap items-center gap-2">
              <select className={`${inputClass} w-auto text-[16px] desk:text-small`} value={profile.source} onChange={(e) => akashic.setProfile({ source: e.target.value as Source })} aria-label="Where this reading came from">
                <option value="">Choose…</option>
                {(Object.keys(SOURCE_LABEL) as Exclude<Source, "">[]).map((k) => (
                  <option key={k} value={k}>
                    {SOURCE_LABEL[k]}
                  </option>
                ))}
              </select>
              <label className="inline-flex items-center gap-2 text-tiny text-ink-3">
                Received on
                <input type="date" className={`${inputClass} w-auto text-[16px] desk:text-small`} value={profile.readOn} onChange={(e) => akashic.setProfile({ readOn: e.target.value })} />
              </label>
            </div>
            {profile.updated && <p className="m-0 text-micro text-ink-4">Last changed {new Date(profile.updated).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</p>}
          </Panel>
        </div>
      </div>
    </div>
  );
}

function Panel({ title, tint, hint, children }: { title: string; tint: string; hint?: string; children: ReactNode }) {
  return (
    <section className="rounded-[22px] rounded-bl-[8px] border p-4 flex flex-col gap-2.5" style={{ borderColor: `${tint}33`, background: `radial-gradient(120% 80% at 0% 0%, ${tint}14, transparent 60%), rgba(5,8,7,0.6)` }}>
      <h3 className="m-0 font-display font-normal text-[22px] leading-none tracking-[0.03em]" style={{ color: tint }}>
        {title}
      </h3>
      {hint && <p className="m-0 text-tiny text-ink-3">{hint}</p>}
      {children}
    </section>
  );
}

/**
 * A text box that saves as you type (half a second after you stop), and
 * straight away when you leave it, switch tab, hide the page or close it, so
 * nothing typed is lost. With a character count.
 */
function Blurred({ label, value, max, rows, onSave }: { label: string; value: string; max: number; rows: number; onSave: (v: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? value;
  // the words not yet saved, and the latest save, for the timer and the leave-the-page flush
  const pending = useRef<string | null>(null);
  const save = useRef(onSave);
  useEffect(() => {
    save.current = onSave;
  });
  const timer = useRef<number | undefined>(undefined);
  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    const v = pending.current;
    pending.current = null;
    if (v !== null) save.current(v);
  }, []);
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onHide);
      flush();
    };
  }, [flush]);
  return (
    <div className="flex flex-col gap-1">
      <textarea
        aria-label={label}
        className={`${inputClass} text-[16px] desk:text-small resize-y`}
        rows={rows}
        maxLength={max}
        value={text}
        onChange={(e) => {
          const v = e.target.value;
          setDraft(v);
          pending.current = v;
          window.clearTimeout(timer.current);
          timer.current = window.setTimeout(flush, 500);
        }}
        onBlur={() => {
          flush();
          setDraft(null);
        }}
      />
      <span className="self-end text-micro text-ink-4">
        {draft !== null && draft !== value ? "Saving… · " : ""}
        {text.length}/{max}
      </span>
    </div>
  );
}
