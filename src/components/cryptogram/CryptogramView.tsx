"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { CATEGORIES, CYPHER_BY_NAME, CYPHERS, cyphersNamed, type Cypher } from "@/lib/cyphers/engine";
import { useCalc } from "@/components/calc/store";
import { Confirm, PageHead, Skeleton, Tabs } from "@/components/community/ui";
import { inputClass, labelClass, fieldLabel, hintClass, primaryBtn, secondaryBtn } from "@/components/form-styles";
import { CypherPicker } from "@/components/legion/CypherPicker";
import { CHARS_MAX, VALUE_MAX, STARTS, copyOf, fromShared, newId, own, sendToCalculator, shareLink, startTable, toCypher, useOwnCyphers, type OwnCypher, type Start } from "@/lib/cryptogram/own";
import { AFFINE_A, DEFAULT_KEY, LETTER_BY_ID, LETTER_CIPHERS, keyLabel, type CipherKey, type LetterCipher } from "@/lib/cryptogram/letters";
import k from "./cryptogram.module.css";

/**
 * Cryptogram (Encoder pack): two halves. Make a cypher: a letter table you
 * edit in place, started from a classic run of numbers or a copy of any of
 * the calculator's cyphers, tried live on a phrase beside the cyphers on in
 * the calculator, kept in this browser (lib/cryptogram/own.ts), sent to the
 * calculator's own Edit Ciphers, or shared as a link. Secret writing: the
 * ciphers history used (lib/cryptogram/letters.ts) as cards to explore, one
 * message hidden or revealed, or every cipher at once to compare.
 * The view mounts after hydration: the address, the shared link and your
 * cyphers are all read on the reader's own device.
 */
export function CryptogramView() {
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  if (!mounted) return <Skeleton rows={4} />;
  return <Cryptogram />;
}

type Tab = "make" | "secret";

/** A name nobody has yet, here or in the calculator: "Lemur", then "Lemur 2", "Lemur 3"… */
function freeName(name: string, taken: string[]): string {
  const used = new Set(taken.map((n) => n.toLowerCase()));
  const free = (n: string) => !used.has(n.toLowerCase()) && !CYPHER_BY_NAME.has(n);
  if (free(name)) return name;
  for (let i = 2; i < 100; i++) {
    const n = `${name.slice(0, 36)} ${i}`;
    if (free(n)) return n;
  }
  return `${name.slice(0, 30)} ${Date.now() % 10000}`;
}

type Draft = { id: string | null; name: string; cat: string; chars: string[]; values: number[]; fold: boolean; cs: boolean; hue: number };

const newDraft = (): Draft => ({ id: null, name: "", cat: "Custom", ...startTable("ordinal"), fold: true, cs: false, hue: 190 });
const draftOf = (c: OwnCypher): Draft => ({ id: c.id, name: c.name, cat: c.cat, chars: [...c.chars], values: [...c.values], fold: c.fold, cs: c.cs, hue: c.hue });

function Cryptogram() {
  const [tab, setTab] = useState<Tab>(() => (new URLSearchParams(window.location.search).get("tab") === "secret" ? "secret" : "make"));
  const [shared, setShared] = useState<OwnCypher | null>(() => fromShared(window.location.hash));
  const mine = useOwnCyphers();
  // the cypher the maker opens with; a new key remounts it (a shared one kept, say)
  const [opened, setOpened] = useState<{ key: string; draft: Draft }>(() => ({ key: "new", draft: newDraft() }));

  const pick = (t: Tab) => {
    setTab(t);
    const q = new URLSearchParams(window.location.search);
    if (t === "make") q.delete("tab");
    else q.set("tab", t);
    const s = q.toString();
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${s ? `?${s}` : ""}${window.location.hash}`);
  };
  const dropHash = () => window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);

  return (
    <div className="flex flex-col gap-5 max-w-[1100px]">
      <PageHead kicker="Encoder" title="Cryptogram">
        <p className="m-0 text-small text-ink-3 max-w-[40em]">Make a cypher of your own, give every letter its number and try it on a phrase. Or hide a message in one of the ciphers history used. Everything here stays in this browser.</p>
      </PageHead>

      {shared && (
        <div className={k.banner} role="status">
          <span>
            A cypher was shared with you: <b>{shared.name}</b> ({shared.chars.length} characters).
          </span>
          <span className="flex gap-2">
            <button
              type="button"
              className={primaryBtn}
              onClick={() => {
                const kept = { ...shared, id: newId(), name: freeName(shared.name, mine.map((c) => c.name)) };
                own.put(kept);
                setOpened({ key: kept.id, draft: draftOf(kept) });
                setShared(null);
                dropHash();
                pick("make");
              }}
            >
              Keep it
            </button>
            <button
              type="button"
              className={secondaryBtn}
              onClick={() => {
                setShared(null);
                dropHash();
              }}
            >
              Not now
            </button>
          </span>
        </div>
      )}

      <Tabs
        value={tab}
        onChange={pick}
        label="Cryptogram"
        items={[
          { key: "make", label: "Make a cypher" },
          { key: "secret", label: "Secret writing" },
        ]}
      />
      {tab === "make" ? <Maker key={opened.key} start={opened.draft} onOpen={(d) => setOpened({ key: d.id ?? newId(), draft: d })} /> : <Secret />}
    </div>
  );
}

/* ---------------------------------------------------------------------------- */
/* Make a cypher                                                                 */
/* ---------------------------------------------------------------------------- */

const MARKS = /[̀-ͯ]/g;

/** A character as the table keeps it: lower case unless capitals count, accents off when they count as plain letters. */
function normChar(ch: string, d: Pick<Draft, "fold" | "cs">): string {
  let c = ch;
  if (d.fold) c = c.normalize("NFD").replace(MARKS, "");
  if (!d.cs) c = c.toLowerCase();
  return c.slice(0, 1);
}

/** The table again after a switch changes: every character re-read, a repeat dropped (the first stays). */
function retidy(d: Draft): Draft {
  const chars: string[] = [];
  const values: number[] = [];
  d.chars.forEach((ch, i) => {
    const c = normChar(ch, d);
    if (!c || /\s/.test(c) || chars.includes(c)) return;
    chars.push(c);
    values.push(d.values[i] ?? 0);
  });
  return { ...d, chars, values };
}

const clampValue = (n: number) => Math.max(-VALUE_MAX, Math.min(VALUE_MAX, Math.trunc(n)));

function Maker({ start, onOpen }: { start: Draft; onOpen: (d: Draft) => void }) {
  const mine = useOwnCyphers();
  const calc = useCalc();
  const [d, setD] = useState<Draft>(start);
  const [startSel, setStartSel] = useState<string | null>(start.id ? null : "ordinal");
  const [phrase, setPhrase] = useState(() => calc.phrase.trim() || "Cyphers News");
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [typing, setTyping] = useState<{ chars: string; values: string } | null>(null);

  const cy = useMemo(() => toCypher({ ...d, name: d.name.trim() || "Your cypher" }), [d]);
  const on = useMemo(() => cyphersNamed(calc.enabled), [calc.enabled]);
  const colour = `hsl(${d.hue} 70% 62%)`;
  const br = useMemo(() => cy.breakdown(phrase, calc.mode), [cy, phrase, calc.mode]);
  const otherMine = useMemo(() => mine.filter((c) => c.id !== d.id).map((c) => ({ c, cy: toCypher(c) })), [mine, d.id]);
  const saved = d.id ? mine.find((c) => c.id === d.id) : undefined;
  const dirty = !saved || JSON.stringify(draftOf(saved)) !== JSON.stringify(d);

  const change = (next: Partial<Draft>) => {
    setD((cur) => ({ ...cur, ...next }));
    setNote(null);
  };
  const startFrom = (kind: Start) => {
    change(startTable(kind));
    setStartSel(kind);
  };
  const copyFrom = (c: Cypher) => {
    const t = copyOf(c.name);
    if (!t) return;
    setD((cur) => retidy({ ...cur, ...t }));
    setStartSel(`copy:${c.name}`);
    setNote({ text: `Copied ${c.name}'s table. Give yours its own name.` });
  };
  const setChar = (i: number, raw: string) => {
    const c = normChar([...raw].pop() ?? "", d);
    if (!c || /\s/.test(c)) return;
    if (d.chars.some((x, j) => x === c && j !== i)) return setNote({ text: `“${c}” is in the table already.`, bad: true });
    change({ chars: d.chars.map((x, j) => (j === i ? c : x)) });
    setStartSel(null);
  };
  const setVal = (i: number, raw: string) => {
    const n = Number(raw);
    change({ values: d.values.map((x, j) => (j === i ? (raw === "" || !Number.isFinite(n) ? 0 : clampValue(n)) : x)) });
    setStartSel(null);
  };
  const removeAt = (i: number) => {
    change({ chars: d.chars.filter((_, j) => j !== i), values: d.values.filter((_, j) => j !== i) });
    setStartSel(null);
  };
  const addChar = (raw: string) => {
    const c = normChar([...raw].pop() ?? "", d);
    if (!c || /\s/.test(c)) return;
    if (d.chars.includes(c)) return setNote({ text: `“${c}” is in the table already.`, bad: true });
    if (d.chars.length >= CHARS_MAX) return setNote({ text: `A table holds up to ${CHARS_MAX} characters.`, bad: true });
    const at = d.chars.length;
    change({ chars: [...d.chars, c], values: [...d.values, (d.values[at - 1] ?? 0) + 1] });
    setStartSel(null);
    // the new character's number is the next thing to type
    requestAnimationFrame(() => (document.getElementById(`cg-val-${at}`) as HTMLInputElement | null)?.select());
  };
  const applyTyped = () => {
    if (!typing) return;
    const chars = [...typing.chars.replace(/\s/g, "")];
    const values = typing.values.split(/[\s,;]+/).filter(Boolean).map(Number);
    setD((cur) => retidy({ ...cur, chars: chars.slice(0, CHARS_MAX), values: chars.slice(0, CHARS_MAX).map((_, i) => (Number.isFinite(values[i]) ? clampValue(values[i]) : 0)) }));
    setTyping(null);
    setStartSel(null);
  };

  /** Why it cannot be kept yet, or null. */
  const problem = (): string | null => {
    const name = d.name.trim();
    if (!name) return "Give it a name first.";
    if (CYPHER_BY_NAME.has(name)) return `The calculator already has a cypher called ${name}. Pick another name.`;
    if (mine.some((c) => c.id !== d.id && c.name.toLowerCase() === name.toLowerCase())) return `You have a cypher called ${name} already.`;
    if (!d.chars.length) return "Add at least one letter.";
    return null;
  };
  const keep = (asNew = false): OwnCypher | null => {
    const why = problem();
    if (why) {
      setNote({ text: why, bad: true });
      return null;
    }
    const now = new Date().toISOString();
    const id = asNew || !d.id ? newId() : d.id;
    const c: OwnCypher = { ...d, id, name: d.name.trim(), cat: d.cat.trim() || "Custom", added: saved && !asNew ? saved.added : now, updated: now };
    own.put(c);
    setD((cur) => ({ ...cur, id, name: c.name, cat: c.cat }));
    setNote({ text: asNew || !d.id ? "Kept in this browser." : "Saved." });
    return c;
  };
  const copyLink = async () => {
    const c = keep();
    if (!c) return;
    try {
      await navigator.clipboard.writeText(shareLink(c));
      setNote({ text: "Link copied. Anyone who opens it can keep a copy of this cypher." });
    } catch {
      setNote({ text: "Could not copy here. Try again from a normal browser tab.", bad: true });
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* your cyphers */}
      <div className={k.shelf} role="group" aria-label="Your cyphers">
        <button type="button" className={`${k.shelfCard} ${k.shelfNew}`} onClick={() => onOpen(newDraft())}>
          + New cypher
        </button>
        {mine.map((c) => {
          const v = toCypher(c).value(phrase, calc.mode);
          return (
            <button key={c.id} type="button" className={k.shelfCard} aria-pressed={c.id === d.id} onClick={() => c.id !== d.id && onOpen(draftOf(c))}>
              <span className={k.shelfName}>
                <span className={k.dot} style={{ background: `hsl(${c.hue} 70% 62%)`, color: `hsl(${c.hue} 70% 62%)` }} />
                {c.name}
              </span>
              <span className="text-tiny text-ink-3">
                {c.chars.length} characters · <span className="num text-ink-2">{v}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className={k.two}>
        {/* the table */}
        <section className={k.panel} aria-labelledby="cg-table">
          <h2 id="cg-table" className={k.panelTitle}>
            <span className={k.step}>1</span>
            {d.id ? "Your cypher" : "A new cypher"}
          </h2>
          <div className={k.fields}>
            <label className={labelClass}>
              <span className={fieldLabel}>Name</span>
              <input className={inputClass} value={d.name} maxLength={40} placeholder="My Cypher" onChange={(e) => change({ name: e.target.value })} />
            </label>
            <label className={labelClass}>
              <span className={fieldLabel}>Family</span>
              <input className={inputClass} value={d.cat} maxLength={30} list="cg-families" onChange={(e) => change({ cat: e.target.value })} />
              <datalist id="cg-families">
                {["Custom", ...CATEGORIES.filter((c) => c !== "Custom")].map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </label>
            <label className={labelClass}>
              <span className={fieldLabel}>Colour</span>
              <input type="range" min={0} max={359} value={d.hue} className={k.hue} style={{ ["--thumb" as string]: colour }} aria-label="Colour" onChange={(e) => change({ hue: Number(e.target.value) })} />
            </label>
          </div>

          <div className="flex flex-col gap-2">
            <span className={fieldLabel}>Start from</span>
            <div className={k.chips}>
              {STARTS.map((s) => (
                <button key={s.id} type="button" className={k.chip} aria-pressed={startSel === s.id} onClick={() => startFrom(s.id)}>
                  {s.label}
                </button>
              ))}
              <CypherPicker
                value={startSel?.startsWith("copy:") ? (CYPHER_BY_NAME.get(startSel.slice(5)) ?? null) : null}
                onChange={copyFrom}
                on={on}
                valueOf={(c) => c.value(phrase, calc.mode)}
                placeholder="Copy a cypher…"
                label="Copy one of the calculator's cyphers"
                className="min-w-[11em] flex-[0_1_14em]"
              />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <span className={fieldLabel}>
              Letters and numbers <span className="normal-case tracking-normal text-ink-4">· tap a number to change it</span>
            </span>
            <div className={k.grid}>
              {d.chars.map((ch, i) => (
                <div key={`${i}-${ch}`} className={k.tile}>
                  <input className={k.tileChar} value={ch} aria-label={`Character ${i + 1}`} onChange={(e) => setChar(i, e.target.value)} onFocus={(e) => e.target.select()} />
                  <input
                    id={`cg-val-${i}`}
                    className={k.tileVal}
                    type="number"
                    inputMode="numeric"
                    step={1}
                    value={d.values[i] ?? 0}
                    aria-label={`Number for ${ch}`}
                    onChange={(e) => setVal(i, e.target.value)}
                    onFocus={(e) => e.target.select()}
                  />
                  <button type="button" className={k.tileX} aria-label={`Take ${ch} out`} onClick={() => removeAt(i)}>
                    ×
                  </button>
                </div>
              ))}
              <div className={`${k.tile} ${k.plus}`}>
                <input className={k.tileChar} value="" placeholder="+" aria-label="Add a character" onChange={(e) => addChar(e.target.value)} />
                <span className={`${k.tileVal} select-none`} aria-hidden="true">
                  add
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className="text-tiny text-ink-3 underline bg-transparent border-0 p-0 cursor-pointer hover:text-ink-1" aria-expanded={!!typing} onClick={() => setTyping(typing ? null : { chars: d.chars.join(""), values: d.values.join(", ") })}>
                {typing ? "Close the typed table" : "Type the table instead"}
              </button>
              <span className={hintClass}>
                {d.chars.length} of {CHARS_MAX} characters
              </span>
            </div>
            {typing && (
              <div className="flex flex-col gap-2">
                <label className={labelClass}>
                  <span className={fieldLabel}>Characters, in order</span>
                  <input className={inputClass} value={typing.chars} onChange={(e) => setTyping({ ...typing, chars: e.target.value })} />
                </label>
                <label className={labelClass}>
                  <span className={fieldLabel}>Their numbers, split by commas</span>
                  <textarea className={`${inputClass} min-h-[4.5em]`} value={typing.values} onChange={(e) => setTyping({ ...typing, values: e.target.value })} />
                </label>
                <span>
                  <button type="button" className={secondaryBtn} onClick={applyTyped}>
                    Use this table
                  </button>
                </span>
              </div>
            )}
          </div>

          <div className={k.switches}>
            <label className={k.sw}>
              <input type="checkbox" checked={d.fold} onChange={(e) => setD((cur) => retidy({ ...cur, fold: e.target.checked }))} />
              <span className={k.swTrack} aria-hidden="true" />
              Accents count as plain letters (é = e)
            </label>
            <label className={k.sw}>
              <input type="checkbox" checked={d.cs} onChange={(e) => setD((cur) => retidy({ ...cur, cs: e.target.checked }))} />
              <span className={k.swTrack} aria-hidden="true" />
              Capitals have their own numbers
            </label>
          </div>
        </section>

        {/* try it */}
        <section className={k.panel} aria-labelledby="cg-try">
          <h2 id="cg-try" className={k.panelTitle}>
            <span className={k.step}>2</span>
            Try it
          </h2>
          <input className={inputClass} value={phrase} maxLength={200} aria-label="A phrase to try" placeholder="Type a phrase" onChange={(e) => setPhrase(e.target.value)} />
          <div className={k.total}>
            <span className={k.big} style={{ color: colour }}>
              {br.total}
            </span>
            <span className="text-small text-ink-3">
              in {d.name.trim() || "your cypher"}
              {br.letters ? ` · ${br.letters} letters counted` : ""}
            </span>
          </div>
          {br.words.length > 0 && (
            <div className={k.words} aria-label="Letter by letter">
              {br.words.map((w, i) => (
                <div key={i} className={k.word}>
                  <div className={k.glyphs}>
                    {w.glyphs.map((g, j) => (
                      <span key={j} className={`${k.glyph} ${g.value === null ? k.glyphOff : ""}`}>
                        {g.ch}
                        <small>{g.value ?? "·"}</small>
                      </span>
                    ))}
                  </div>
                  <span className={k.wordSum}>= {w.sum}</span>
                </div>
              ))}
            </div>
          )}
          <div className="flex flex-col gap-2">
            <span className={fieldLabel}>Beside your calculator&apos;s cyphers</span>
            <div className={k.compare}>
              {[...on.map((c) => ({ c, mineToo: false })), ...otherMine.map((m) => ({ c: m.cy, mineToo: true }))].map(({ c, mineToo }) => {
                const v = c.value(phrase, calc.mode);
                const same = v === br.total && br.total !== 0;
                return (
                  <span key={`${mineToo ? "m" : "c"}-${c.name}`} className={`${k.cmp} ${same ? k.cmpMatch : ""}`} title={same ? "The same number as yours" : undefined}>
                    <span className={k.dot} style={{ background: c.colour, color: c.colour }} />
                    {c.name}
                    <b>{v}</b>
                    {same && <span aria-label="matches">◆</span>}
                  </span>
                );
              })}
            </div>
            <span className={hintClass}>A ◆ marks a cypher where the phrase comes to the same number as in yours.</span>
          </div>

          <div className={k.actions}>
            <button type="button" className={primaryBtn} onClick={() => keep()} disabled={!dirty && !!saved}>
              {d.id ? (dirty ? "Save changes" : "Saved") : "Keep it"}
            </button>
            {d.id && (
              <button type="button" className={secondaryBtn} onClick={() => keep(true)}>
                Keep as a copy
              </button>
            )}
            <button
              type="button"
              className={secondaryBtn}
              onClick={() => {
                const c = keep();
                if (c && !sendToCalculator(c)) setNote({ text: "Could not reach the calculator from here.", bad: true });
              }}
              title="Opens the calculator's Edit Ciphers with this cypher filled in; you press Add there"
            >
              Send to the calculator
            </button>
            <button type="button" className={secondaryBtn} onClick={copyLink}>
              Copy a share link
            </button>
            {d.id && (
              <Confirm
                label="Delete"
                confirm="Delete it?"
                danger
                onConfirm={() => {
                  own.remove(d.id as string);
                  onOpen(newDraft());
                }}
              />
            )}
          </div>
          {note && (
            <p className={`${k.note} ${note.bad ? k.noteBad : ""}`} role={note.bad ? "alert" : "status"}>
              {note.text}
            </p>
          )}
          <p className={hintClass}>
            Your cyphers are kept in this browser only. Send one to the calculator to use it there: it opens with the table filled in, and you press Add.
          </p>
        </section>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------------- */
/* Secret writing                                                                */
/* ---------------------------------------------------------------------------- */

const ORDINAL = CYPHER_BY_NAME.get("Ordinal") ?? CYPHERS[0];

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  return (
    <span className="inline-flex items-center gap-2 text-small text-ink-2">
      {label}
      <span className={k.stepper}>
        <button type="button" aria-label={`${label} down`} onClick={() => onChange(value <= min ? max : value - 1)}>
          −
        </button>
        <output aria-live="polite">{value}</output>
        <button type="button" aria-label={`${label} up`} onClick={() => onChange(value >= max ? min : value + 1)}>
          +
        </button>
      </span>
    </span>
  );
}

function KeyControls({ c, keyv, set }: { c: LetterCipher; keyv: CipherKey; set: (k: CipherKey) => void }) {
  if (c.key === "shift") return <Stepper label="Shift" value={keyv.shift} min={0} max={25} onChange={(n) => set({ ...keyv, shift: n })} />;
  if (c.key === "rails") return <Stepper label="Rails" value={keyv.rails} min={2} max={12} onChange={(n) => set({ ...keyv, rails: n })} />;
  if (c.key === "word")
    return (
      <label className="inline-flex items-center gap-2 text-small text-ink-2">
        Key word
        <input className={`${inputClass} w-[12em] font-mono uppercase`} value={keyv.word} maxLength={60} onChange={(e) => set({ ...keyv, word: e.target.value })} />
      </label>
    );
  if (c.key === "affine")
    return (
      <span className="inline-flex flex-wrap items-center gap-4">
        <label className="inline-flex items-center gap-2 text-small text-ink-2">
          a
          <select className={`${inputClass} w-auto`} value={keyv.a} onChange={(e) => set({ ...keyv, a: Number(e.target.value) })}>
            {AFFINE_A.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <Stepper label="b" value={keyv.b} min={0} max={25} onChange={(n) => set({ ...keyv, b: n })} />
      </span>
    );
  return <span className="text-tiny text-ink-3">No key: the same every time.</span>;
}

function Secret() {
  const [id, setId] = useState("caesar");
  const [keyv, setKeyv] = useState<CipherKey>(DEFAULT_KEY);
  const [dir, setDir] = useState<"hide" | "reveal">("hide");
  const [text, setText] = useState("Meet me where the numbers line up");
  const [all, setAll] = useState(false);
  const [measure, setMeasure] = useState<Cypher>(ORDINAL);
  const [copied, setCopied] = useState(false);
  const calc = useCalc();
  const on = useMemo(() => cyphersNamed(calc.enabled), [calc.enabled]);
  const c = LETTER_BY_ID.get(id) ?? LETTER_CIPHERS[0];
  const out = dir === "hide" ? c.encode(text, keyv) : c.decode(text, keyv);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(out);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <section className={k.panel} aria-labelledby="sw-pick">
        <div className={k.panelHead}>
          <h2 id="sw-pick" className={k.panelTitle}>
            Ciphers through history
          </h2>
          <span className="text-tiny text-ink-3">pick one to use it</span>
        </div>
        <div className={k.cards}>
          {LETTER_CIPHERS.map((x) => (
            <button key={x.id} type="button" className={k.card} aria-pressed={x.id === id} onClick={() => setId(x.id)}>
              <span className={k.cardName}>{x.name}</span>
              <span className={k.cardEra}>{x.era}</span>
              <span className={k.fam}>{x.family === "code" ? "code" : x.family}</span>
            </button>
          ))}
        </div>
      </section>

      <section className={k.panel} aria-labelledby="sw-use">
        <div className={k.panelHead}>
          <h2 id="sw-use" className={k.panelTitle}>
            {c.name}
          </h2>
          <span className="text-tiny text-ink-3">{c.era}</span>
        </div>
        <p className="m-0 text-small text-ink-2 max-w-[60em]">{c.blurb}</p>
        <div className={k.keyRow}>
          <span className={k.seg} role="group" aria-label="Hide or reveal">
            <button type="button" aria-pressed={dir === "hide"} onClick={() => setDir("hide")}>
              Hide it
            </button>
            <button type="button" aria-pressed={dir === "reveal"} onClick={() => setDir("reveal")}>
              Reveal it
            </button>
          </span>
          <KeyControls c={c} keyv={keyv} set={setKeyv} />
        </div>
        <div className={k.boxes}>
          <label className={labelClass}>
            <span className={fieldLabel}>{dir === "hide" ? "Your message" : "The secret text"}</span>
            <textarea className={`${inputClass} min-h-[8em]`} value={text} maxLength={4000} onChange={(e) => setText(e.target.value)} />
          </label>
          <button
            type="button"
            className={k.swap}
            aria-label="Swap: work the other way on the result"
            title="Swap: work the other way on the result"
            onClick={() => {
              setText(out);
              setDir(dir === "hide" ? "reveal" : "hide");
            }}
          >
            ⇄
          </button>
          <div className={labelClass}>
            <span className={fieldLabel}>{dir === "hide" ? "Hidden" : "Revealed"}</span>
            <div className={`${inputClass} ${k.out} min-h-[8em]`} aria-live="polite">
              {out || <span className="text-ink-4">Nothing yet</span>}
            </div>
            <span className="flex gap-2">
              <button type="button" className={secondaryBtn} onClick={copy} disabled={!out}>
                {copied ? "Copied" : "Copy"}
              </button>
            </span>
          </div>
        </div>
      </section>

      <section className={k.panel} aria-labelledby="sw-all">
        <div className={k.panelHead}>
          <h2 id="sw-all" className={k.panelTitle}>
            Every cipher at once
          </h2>
          <button type="button" className={secondaryBtn} aria-expanded={all} onClick={() => setAll((v) => !v)}>
            {all ? "Hide the list" : "Compare them all"}
          </button>
        </div>
        {all && (
          <>
            <div className="flex flex-wrap items-center gap-3 text-small text-ink-2">
              Your message hidden every way, each counted in
              <CypherPicker value={measure} onChange={setMeasure} on={on} valueOf={() => null} label="The cypher to count each one in" className="min-w-[11em] flex-[0_1_14em]" />
            </div>
            <div className={k.allList}>
              {LETTER_CIPHERS.map((x) => {
                const o = x.encode(text, keyv);
                return (
                  <div key={x.id} className={k.allRow}>
                    <span className={k.allName}>
                      {x.name}
                      {keyLabel(x, keyv) && <small>{keyLabel(x, keyv)}</small>}
                    </span>
                    <span className={k.out}>{o}</span>
                    <span className={k.allVal} title={x.family === "code" ? "Numbers and symbols: not counted" : `In ${measure.name}`}>
                      {x.family === "code" ? "–" : measure.value(o, calc.mode)}
                    </span>
                  </div>
                );
              })}
            </div>
            <span className={hintClass}>The keys above (shift, key word, rails) are the ones each cipher uses here.</span>
          </>
        )}
      </section>
    </div>
  );
}
