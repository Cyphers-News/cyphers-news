"use client";

import Link from "next/link";
import { useDeferredValue, useEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { CYPHER_BY_NAME, DEFAULT_SET, cyphersNamed, type Cypher } from "@/lib/cyphers/engine";
import { phrasesWithValue } from "@/lib/cyphers/database";
import { useCalc } from "@/components/calc/store";
import { useSession } from "@/components/session-store";
import { Confirm, PageHead, Skeleton } from "@/components/community/ui";
import { inputClass, labelClass, fieldLabel, hintClass, primaryBtn, secondaryBtn } from "@/components/form-styles";
import { CypherPicker } from "@/components/legion/CypherPicker";
import { toCypher, useOwnCyphers } from "@/lib/cryptogram/own";
import { DEFAULT_KEY, LETTER_BY_ID, LETTER_CIPHERS, keyLabel } from "@/lib/cryptogram/letters";
import { CYPHERS_MAX, KINDS, TEXT_MAX, draftAsText, drafts, newDraftId, parseTargets, readDraft, useDrafts, type Draft, type DraftKind } from "@/lib/encrypt/drafts";
import k from "@/components/cryptogram/cryptogram.module.css";
import e from "./encrypt.module.css";

/**
 * Encrypt (Encoder pack): a writing studio that counts as you write. Songs,
 * poems, papers, names and messages, each with the numbers it aims at and
 * the cyphers it is counted in; every line's values, the whole text's
 * totals and the gap to each number, every run of words that lands on one,
 * the text written another way (numbers, or a cipher from Cryptogram), and
 * the draft downloaded or copied with its numbers. Members also get words
 * from the phrase database that close the gap. Drafts stay in this browser
 * (lib/encrypt/drafts.ts). The view mounts after hydration, so the drafts
 * are read on the reader's own device.
 */
export function EncryptStudio() {
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  if (!mounted) return <Skeleton rows={4} />;
  return <Studio />;
}

function fresh(enabled: string[]): Draft {
  const now = new Date().toISOString();
  const names = enabled.filter((n) => CYPHER_BY_NAME.has(n)).slice(0, 4);
  return { id: newDraftId(), title: "", kind: "lyrics", text: "", targets: [], cyphers: names.length ? names : DEFAULT_SET.slice(0, 4), added: now, updated: now };
}

const shortDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
};

function Studio() {
  const list = useDrafts();
  const calc = useCalc();
  const [open, setOpen] = useState<Draft>(() => list[0] ?? fresh(calc.enabled));
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<DraftKind | "all">("all");

  const needle = q.trim().toLowerCase();
  const shown = list.filter((d) => (kind === "all" || d.kind === kind) && (!needle || d.title.toLowerCase().includes(needle) || d.text.toLowerCase().includes(needle)));
  const kindsHere = KINDS.filter((x) => list.some((d) => d.kind === x.id));
  const fallback = (gone: string) => list.find((d) => d.id !== gone) ?? fresh(calc.enabled);

  return (
    <div className="flex flex-col gap-5 max-w-[1200px]">
      <PageHead kicker="Encoder" title="Encrypt">
        <p className="m-0 text-small text-ink-3 max-w-[40em]">Write to a number. Set the numbers you are aiming at, write, and every line is counted as you go, with the gap to each number and every phrase that lands on one. Drafts stay in this browser.</p>
      </PageHead>
      <div className={e.studio}>
        <aside className={e.rail} aria-label="Your drafts">
          <button type="button" className={primaryBtn} onClick={() => setOpen(fresh(calc.enabled))}>
            + New draft
          </button>
          {list.length > 3 && <input className={inputClass} type="search" value={q} placeholder="Search drafts" aria-label="Search drafts" onChange={(ev) => setQ(ev.target.value)} />}
          {kindsHere.length > 1 && (
            <div className={k.chips} role="group" aria-label="Show drafts of a kind">
              <button type="button" className={k.chip} aria-pressed={kind === "all"} onClick={() => setKind("all")}>
                All
              </button>
              {kindsHere.map((x) => (
                <button key={x.id} type="button" className={k.chip} aria-pressed={kind === x.id} onClick={() => setKind(x.id)}>
                  {x.label}
                </button>
              ))}
            </div>
          )}
          <div className={e.draftList}>
            {!list.some((d) => d.id === open.id) && (
              <button type="button" className={e.draftBtn} aria-current="true">
                <span className={e.draftTitle}>{open.title || "New draft"}</span>
                <span className={e.draftMeta}>not saved yet: start writing</span>
              </button>
            )}
            {shown.map((d) => (
              <button key={d.id} type="button" className={e.draftBtn} aria-current={d.id === open.id} onClick={() => d.id !== open.id && setOpen(d)}>
                <span className={e.draftTitle}>{d.title || d.text.trim().split("\n")[0].slice(0, 40) || "Untitled"}</span>
                <span className={e.draftMeta}>
                  {KINDS.find((x) => x.id === d.kind)?.label} · {shortDate(d.updated)}
                  {d.targets.length ? ` · aims at ${d.targets.join(", ")}` : ""}
                </span>
              </button>
            ))}
            {list.length > 0 && shown.length === 0 && <p className={hintClass}>No draft matches.</p>}
          </div>
        </aside>
        <DraftEditor key={open.id} start={open} onNew={() => setOpen(fresh(calc.enabled))} onDeleted={() => setOpen(fallback(open.id))} />
      </div>
    </div>
  );
}

/** Saves what is waiting, now (on leaving a draft or the page). */
function flushPending(pending: RefObject<Draft | null>, timer: RefObject<ReturnType<typeof setTimeout> | null>) {
  if (timer.current) clearTimeout(timer.current);
  timer.current = null;
  if (pending.current) drafts.put(pending.current);
  pending.current = null;
}

type Translate = "numbers" | string;

function DraftEditor({ start, onNew, onDeleted }: { start: Draft; onNew: () => void; onDeleted: () => void }) {
  const calc = useCalc();
  const mine = useOwnCyphers();
  const session = useSession();
  const [d, setD] = useState<Draft>(start);
  const [targetsRaw, setTargetsRaw] = useState(start.targets.join(", "));
  const [saveState, setSaveState] = useState<"saved" | "editing" | "full" | "new">(start.text || start.title ? "saved" : "new");
  const [translate, setTranslate] = useState<Translate>("numbers");
  const [gapFor, setGapFor] = useState<{ target: number; gap: number; rows: string[]; total: number } | "loading" | "failed" | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const pending = useRef<Draft | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);

  // leaving the draft or the page saves what is waiting
  useEffect(() => {
    const onHide = () => flushPending(pending, timer);
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      flushPending(pending, timer);
    };
  }, []);

  const edit = (patch: Partial<Draft>) => {
    const next = { ...d, ...patch };
    setD(next);
    setNote(null);
    if (!next.text.trim() && !next.title.trim()) return;
    pending.current = next;
    setSaveState("editing");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      pending.current = null;
      setSaveState(drafts.put(next) ? "saved" : "full");
    }, 500);
  };

  const cyphers = useMemo(() => {
    const out: Cypher[] = [];
    for (const n of d.cyphers) {
      const c = CYPHER_BY_NAME.get(n);
      if (c) out.push(c);
      else {
        const o = mine.find((m) => m.name === n);
        if (o) out.push(toCypher(o));
      }
    }
    return out;
  }, [d.cyphers, mine]);
  const on = useMemo(() => cyphersNamed(calc.enabled), [calc.enabled]);
  const text = useDeferredValue(d.text);
  const read = useMemo(() => readDraft(text, cyphers, d.targets, calc.mode), [text, cyphers, d.targets, calc.mode]);
  const words = d.text.trim() ? d.text.trim().split(/\s+/).length : 0;
  const lead = cyphers[0] ?? null;

  const addCypher = (c: Cypher) => {
    if (d.cyphers.includes(c.name)) return;
    if (d.cyphers.length >= CYPHERS_MAX) return setNote(`Up to ${CYPHERS_MAX} cyphers at a time.`);
    edit({ cyphers: [...d.cyphers, c.name] });
  };
  const insert = (phrase: string) => {
    const el = area.current;
    const at = el ? el.selectionEnd : d.text.length;
    const before = d.text.slice(0, at);
    const after = d.text.slice(at);
    const piece = `${before && !/\s$/.test(before) ? " " : ""}${phrase}${after && !/^\s/.test(after) ? " " : ""}`;
    edit({ text: (before + piece + after).slice(0, TEXT_MAX) });
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(at + piece.length, at + piece.length);
    });
  };
  const findWords = (target: number, gap: number) => {
    if (!lead) return;
    setGapFor("loading");
    phrasesWithValue(lead, calc.mode, gap, 40)
      .then((r) => setGapFor({ target, gap, rows: r.rows, total: r.total }))
      .catch(() => setGapFor("failed"));
  };

  const translated = useMemo(() => {
    if (translate === "numbers") {
      if (!lead) return "";
      return d.text
        .split("\n")
        .map((line) =>
          line
            .split(/\s+/)
            .filter(Boolean)
            .map((w) => lead.value(w, calc.mode))
            .join(" "),
        )
        .join("\n")
        .trim();
    }
    const c = LETTER_BY_ID.get(translate);
    return c ? c.encode(d.text, DEFAULT_KEY) : "";
  }, [translate, d.text, lead, calc.mode]);

  const download = () => {
    const blob = new Blob([draftAsText(d, cyphers, calc.mode)], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${(d.title || "draft").replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-").slice(0, 60) || "draft"}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const copy = async (s: string, what: string) => {
    try {
      await navigator.clipboard.writeText(s);
      setNote(`${what} copied.`);
    } catch {
      setNote("Could not copy here. Try again from a normal browser tab.");
    }
  };

  return (
    <div className="flex flex-col gap-4 min-w-0">
      {/* the writing */}
      <section className={k.panel} aria-label="The draft">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] items-end">
          <label className={labelClass}>
            <span className={fieldLabel}>Title</span>
            <input className={inputClass} value={d.title} maxLength={80} placeholder="Untitled" onChange={(ev) => edit({ title: ev.target.value })} />
          </label>
          <div className={k.chips} role="group" aria-label="What it is">
            {KINDS.map((x) => (
              <button key={x.id} type="button" className={k.chip} aria-pressed={d.kind === x.id} onClick={() => edit({ kind: x.id })}>
                {x.label}
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-3 md:grid-cols-[minmax(0,14em)_minmax(0,1fr)] items-start">
          <label className={labelClass}>
            <span className={fieldLabel}>Numbers to hit</span>
            <input
              className={`${inputClass} font-mono`}
              value={targetsRaw}
              inputMode="numeric"
              placeholder="33, 93, 777"
              onChange={(ev) => {
                setTargetsRaw(ev.target.value);
                edit({ targets: parseTargets(ev.target.value) });
              }}
            />
          </label>
          <div className="flex flex-col gap-[0.45em] min-w-0">
            <span className={fieldLabel}>Counted in</span>
            <div className={e.cyRow}>
              {cyphers.map((c, i) => (
                <span key={c.name} className={e.cyChip}>
                  <span className={k.dot} style={{ background: c.colour, color: c.colour }} />
                  {c.name}
                  <b>{read.totals[i]}</b>
                  <button type="button" aria-label={`Stop counting in ${c.name}`} onClick={() => edit({ cyphers: d.cyphers.filter((n) => n !== c.name) })}>
                    ×
                  </button>
                </span>
              ))}
              <CypherPicker value={null} onChange={addCypher} on={on} valueOf={(c) => c.value(d.text, calc.mode)} placeholder="+ Add a cypher" label="Add a cypher to count in" className="min-w-[10em] flex-[0_1_13em]" />
              {mine
                .filter((m) => !d.cyphers.includes(m.name))
                .slice(0, 4)
                .map((m) => (
                  <button key={m.id} type="button" className={k.chip} onClick={() => edit({ cyphers: [...d.cyphers, m.name].slice(0, CYPHERS_MAX) })} title="One of your own, from Cryptogram">
                    + {m.name}
                  </button>
                ))}
            </div>
          </div>
        </div>
        <textarea
          ref={area}
          className={`${inputClass} ${e.area}`}
          value={d.text}
          maxLength={TEXT_MAX}
          placeholder={"Write here. Every line is counted as you go.\n\nSet the numbers you are aiming at above, and each line or phrase that lands on one lights up below."}
          aria-label="Your writing"
          onChange={(ev) => edit({ text: ev.target.value })}
        />
        <div className={e.status}>
          <span className={saveState === "saved" ? e.saved : ""} role="status">
            {saveState === "saved" ? "Saved in this browser" : saveState === "editing" ? "Saving…" : saveState === "full" ? "This browser would not save it: copy or download it to keep it" : "Not saved yet: start writing"}
          </span>
          <span>
            {read.lines.length} lines · {words} words · {d.text.length.toLocaleString("en-GB")} of {TEXT_MAX.toLocaleString("en-GB")} characters
          </span>
        </div>
      </section>

      <div className={k.two}>
        {/* line by line */}
        <section className={k.panel} aria-labelledby="en-lines">
          <h2 id="en-lines" className={k.panelTitle}>
            Line by line
          </h2>
          {!cyphers.length ? (
            <p className={hintClass}>Add a cypher above to count in.</p>
          ) : read.lines.length === 0 ? (
            <p className={hintClass}>Each line you write shows here with its number in every cypher, lit when it lands on one you are aiming at.</p>
          ) : (
            <div className={e.tableWrap}>
              <table className={e.table}>
                <thead>
                  <tr>
                    <th scope="col">
                      <span className="sr-only">Line</span>
                    </th>
                    <th scope="col">Line</th>
                    {cyphers.map((c) => (
                      <th key={c.name} scope="col" title={c.name}>
                        <span className={k.dot} style={{ background: c.colour, color: c.colour, display: "inline-block", marginRight: 6, width: 8, height: 8 }} />
                        {c.name.length > 12 ? `${c.name.slice(0, 11)}…` : c.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {read.lines.map((l) => (
                    <tr key={l.line}>
                      <td>{l.line}</td>
                      <td className={e.lineText}>{l.text}</td>
                      {l.values.map((v, i) => (
                        <td key={i} className={`${e.num} ${d.targets.includes(v) ? e.numHit : ""}`} title={d.targets.includes(v) ? "Lands on a number you are aiming at" : undefined}>
                          {v}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* where it lands */}
        <section className={k.panel} aria-labelledby="en-hits">
          <h2 id="en-hits" className={k.panelTitle}>
            Where your numbers land
          </h2>
          {!d.targets.length ? (
            <p className={hintClass}>Put the numbers you are aiming at in “Numbers to hit” and every line, and every run of up to eight words, that comes to one shows here.</p>
          ) : (
            <>
              {lead && (
                <div className={e.gaps}>
                  {d.targets.map((t) => {
                    const gap = t - (read.totals[0] ?? 0);
                    return (
                      <div key={t} className={e.gap}>
                        <span>
                          <b>{t}</b> in {lead.name}:
                        </span>
                        {gap === 0 ? (
                          <span className={e.gapOn}>◆ the whole text lands on it</span>
                        ) : gap > 0 ? (
                          <>
                            <span>
                              <b>{gap}</b> to go
                            </span>
                            {session.status === "in" && (
                              <button type="button" className={k.chip} onClick={() => findWords(t, gap)}>
                                Words worth {gap}
                              </button>
                            )}
                          </>
                        ) : (
                          <span>
                            <b>{-gap}</b> over
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
              {session.status === "out" && (
                <p className={hintClass}>
                  Members get words from the phrase database that close the gap: <Link href="/login?next=/encrypt">log in</Link> or <Link href="/signup">join free</Link>.
                </p>
              )}
              {gapFor === "loading" && <p className={hintClass}>Looking through the database…</p>}
              {gapFor === "failed" && <p className={hintClass}>The phrase database did not load. Try again in a moment.</p>}
              {gapFor && typeof gapFor === "object" && (
                <div className="flex flex-col gap-2">
                  <span className={fieldLabel}>
                    Worth {gapFor.gap} in {lead?.name} · {gapFor.total.toLocaleString("en-GB")} found · tap one to put it where your cursor is
                  </span>
                  {gapFor.rows.length ? (
                    <div className={e.words}>
                      {gapFor.rows.map((p) => (
                        <button key={p} type="button" className={k.chip} onClick={() => insert(p)}>
                          {p}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className={hintClass}>Nothing in the database comes to exactly {gapFor.gap}.</p>
                  )}
                </div>
              )}
              <div className={e.hits}>
                {read.hits.length === 0 ? (
                  <p className={hintClass}>Nothing lands on {d.targets.join(" or ")} yet.</p>
                ) : (
                  read.hits.map((h, i) => (
                    <div key={i} className={`${e.hit} ${h.whole ? e.hitWhole : ""}`}>
                      <span className={e.hitText}>{h.text}</span>
                      <span className={e.hitMeta}>
                        line {h.line}
                        {h.whole ? ", the whole line" : ""} · <span className={k.dot} style={{ background: h.colour, color: h.colour, display: "inline-block", width: 7, height: 7 }} /> {h.cypher}
                      </span>
                      <span className={e.hitVal}>{h.value}</span>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </section>
      </div>

      {/* written another way */}
      <section className={k.panel} aria-labelledby="en-tr">
        <div className={k.panelHead}>
          <h2 id="en-tr" className={k.panelTitle}>
            Written another way
          </h2>
          <span className="text-tiny text-ink-3">your text as numbers, or in one of Cryptogram&apos;s ciphers</span>
        </div>
        <div className={k.chips} role="group" aria-label="Write it as">
          <button type="button" className={k.chip} aria-pressed={translate === "numbers"} onClick={() => setTranslate("numbers")} disabled={!lead}>
            Numbers{lead ? ` in ${lead.name}` : ""}
          </button>
          {LETTER_CIPHERS.map((c) => (
            <button key={c.id} type="button" className={k.chip} aria-pressed={translate === c.id} onClick={() => setTranslate(c.id)}>
              {c.name}
            </button>
          ))}
        </div>
        <div className={`${inputClass} ${k.out} min-h-[5em]`} aria-live="polite">
          {translated || <span className="text-ink-4">Write something above</span>}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={secondaryBtn} disabled={!translated} onClick={() => copy(translated, "It")}>
            Copy
          </button>
          {translate !== "numbers" && LETTER_BY_ID.get(translate) && (
            <span className={hintClass}>
              {keyLabel(LETTER_BY_ID.get(translate)!, DEFAULT_KEY) ? `With ${keyLabel(LETTER_BY_ID.get(translate)!, DEFAULT_KEY)}. ` : ""}
              To change the key or reveal a reply, use <Link href="/cryptogram?tab=secret">Cryptogram</Link>.
            </span>
          )}
        </div>
      </section>

      {/* keep it */}
      <div className={k.actions}>
        <button type="button" className={secondaryBtn} onClick={download} disabled={!d.text.trim()}>
          Download with its numbers
        </button>
        <button type="button" className={secondaryBtn} onClick={() => copy(draftAsText(d, cyphers, calc.mode), "The draft and its numbers")} disabled={!d.text.trim()}>
          Copy with its numbers
        </button>
        <button type="button" className={secondaryBtn} onClick={onNew}>
          New draft
        </button>
        {saveState !== "new" && (
          <Confirm
            label="Delete draft"
            confirm="Delete it?"
            danger
            onConfirm={() => {
              if (timer.current) clearTimeout(timer.current);
              timer.current = null;
              pending.current = null;
              drafts.remove(d.id);
              onDeleted();
            }}
          />
        )}
        {note && (
          <span className={k.note} role="status">
            {note}
          </span>
        )}
      </div>
    </div>
  );
}
