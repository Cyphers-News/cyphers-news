"use client";

import { useImperativeHandle, type Ref, useId, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { CYPHER_BY_NAME, CYPHERS, type Cypher } from "@/lib/cyphers/engine";
import { calcUnderneath } from "@/lib/calculator";
import { publishPhrase } from "@/lib/community/publish";
import { MAX_TAGS } from "@/lib/community/api";
import { type CypherTagRow, type Reaction } from "@/lib/community/types";
import { useCalc } from "@/components/calc/store";
import { Notice } from "@/components/community/ui";
import { inputClass, primaryBtn } from "@/components/form-styles";
import s from "@/components/community/chart.module.css";
import { CypherPicker } from "./CypherPicker";
import { combos, sameCombo, useCombos, type Combo } from "./combos";

/*
 * Legion's parts: the sections and the publish box. (What happened to your
 * own phrases is on /notifications.)
 */

export type Section = "new" | "trending" | "loved" | "ufo" | "ccru" | "funny" | "mind" | "facts" | "oracle";
export type Order = "recent" | "top";

/**
 * The sections of the feed. New is every phrase as it lands. Every reaction
 * a phrase takes has a section that sorts phrases by it: Trending, Loved,
 * CCRU and Funny, and since 16 Dec Mind blown, Facts, Out there and
 * Prophetic (the feed takes all eight since
 * 20261217110000_reaction_feed_all_kinds.sql). Out there is two in one:
 * the phrases members marked 🛸 and the phrases whose words talk conspiracy
 * (see topics.ts; phrases carry no tags), newest first, in the old
 * Conspiracy tab's place.
 */
export const SECTIONS: { key: Section; label: string; glyph: string; eyebrow: string; blurb: string; reaction: Reaction | null; order: Order }[] = [
  { key: "new", label: "New", glyph: "✦", eyebrow: "Just in", blurb: "Every published phrase, newest first", reaction: null, order: "recent" },
  { key: "trending", label: "Trending", glyph: "🔥", eyebrow: "Trending now", blurb: "The phrases catching fire", reaction: "like", order: "recent" },
  { key: "loved", label: "Loved", glyph: "❤️", eyebrow: "Most loved", blurb: "The phrases members hold dear", reaction: "heart", order: "top" },
  { key: "ufo", label: "Out there", glyph: "🛸", eyebrow: "Way out there", blurb: "Phrases marked 🛸 Out there or talking conspiracy, newest first", reaction: null, order: "recent" },
  { key: "ccru", label: "CCRU", glyph: "📖", eyebrow: "CCRU pick", blurb: "The phrases backed by the CCRU fans", reaction: "ccru", order: "top" },
  { key: "funny", label: "Funny", glyph: "😂", eyebrow: "Funniest", blurb: "The phrases that got the laughs", reaction: "laugh", order: "top" },
  { key: "mind", label: "Mind blown", glyph: "🤯", eyebrow: "Mind blown", blurb: "The phrases that blew members' minds", reaction: "mind", order: "top" },
  { key: "facts", label: "Facts", glyph: "💯", eyebrow: "Facts", blurb: "The phrases members call facts", reaction: "facts", order: "top" },
  { key: "oracle", label: "Prophetic", glyph: "🔮", eyebrow: "Prophetic", blurb: "The phrases members call prophetic", reaction: "oracle", order: "top" },
];

const noSubscribe = () => () => {};
/** Whether this page is open in the panel that drops down over the calculator (false on the server and on a page of its own). */
function useOverCalculator() {
  return useSyncExternalStore(
    noSubscribe,
    () => calcUnderneath() !== null,
    () => false,
  );
}

/**
 * Publish a phrase in any cypher, picked by typing its name, and tag it with
 * more: a collision (the same number in several cyphers) is offered with one
 * press each. Enter publishes. The box starts empty; From the calculator
 * fills the phrase with the first enabled cypher only. Opened
 * in the panel over the calculator, it fills itself that way once. It lands
 * first in Just in as the spotlight. Under an empty box sit your recent
 * phrases from the calculator (the box offers more as you type); over the
 * calculator, its calculation stays in sight; and the cyphers you publish
 * with can be kept as combinations (combos.ts) and swapped in one press.
 */
/** The rules, one line each: an emoji, an accent, and the words that matter picked out in it. Kept in step with QUORUM_NOTE (community/ui.tsx). */
const RULES: { emoji: string; accent: string; text: ReactNode }[] = [
  { emoji: "✍️", accent: "#a2ff57", text: <><b>Plain text</b>, up to <b>500 characters</b>.</> },
  { emoji: "🚫", accent: "#ff7ac6", text: <>Nothing already in the <b>phrase database</b>, and nothing <b>already published</b>.</> },
  { emoji: "⚡", accent: "#7fe7ff", text: <>It lands first in <b>Just in</b>, for every member to see.</> },
  { emoji: "🏆", accent: "#ffd166", text: <>A phrase that <b>three</b> other members react to (or <b>two</b>, when one is the <b>CCRU 📖</b>) is <b>put forward for the phrase database</b>.</> },
];

/**
 * The rules for publishing, in a pop-up of their own: a big title, one row per
 * rule that lights in its colour on hover. A modal dialog, so the page dims
 * behind it, and Escape, the ✕, Got it or a press outside close it.
 */
function Rules() {
  const ref = useRef<HTMLDialogElement>(null);
  const downOutside = useRef(false);
  return (
    <>
      <button type="button" onClick={() => ref.current?.showModal()} className={s.rulesBtn} aria-haspopup="dialog">
        Rules
      </button>
      <dialog
        ref={ref}
        aria-labelledby="rules-title"
        className={s.rulesDialog}
        onPointerDown={(e) => {
          downOutside.current = e.target === e.currentTarget;
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget && downOutside.current) e.currentTarget.close();
          downOutside.current = false;
        }}
      >
        <div className={s.rulesInner}>
          <header className={s.rulesHead}>
            <div className="min-w-0">
              <p className="microcap m-0 text-ink-4">Before you publish</p>
              <h2 id="rules-title" className={`display ${s.rulesTitle}`}>
                The rules
              </h2>
            </div>
            <button type="button" aria-label="Close the rules" className={s.rulesX} onClick={() => ref.current?.close()}>
              ✕
            </button>
          </header>
          <ol className={s.rulesList}>
            {RULES.map((r, i) => (
              <li key={i} className={s.rule} style={{ "--a": r.accent } as CSSProperties}>
                <span className={s.ruleEmoji} aria-hidden="true">
                  {r.emoji}
                </span>
                <span className={s.ruleText}>{r.text}</span>
              </li>
            ))}
          </ol>
          <button type="button" className={s.rulesOk} onClick={() => ref.current?.close()}>
            Got it
          </button>
        </div>
      </dialog>
    </>
  );
}

/** How many recent phrases sit under an empty box; the typing list offers more. */
const RECENT_CHIPS = 6;
const RECENT_LIST = 40;

export function Publish({ userId, fillDraft, preferCalculator = false }: { preferCalculator?: boolean; userId: string; fillDraft?: Ref<(phrase: string) => void> }) {
  const c = useCalc();
  const listId = useId();
  const saved = useCombos();
  const enabled = useMemo(() => c.enabled.map(name => CYPHER_BY_NAME.get(name)).filter((x): x is Cypher => !!x), [c.enabled]);
  const draft = useSyncExternalStore(
    noSubscribe,
    () => {
      if (preferCalculator) return calcUnderneath()?.draft?.() ?? c.phrase.trim();
      return new URLSearchParams(window.location.search).get("draft") === "calculator" ? calcUnderneath()?.draft?.() ?? "" : "";
    },
    () => "",
  );
  const [edited, setPhrase] = useState<string | null>(null);
  const phrase = edited ?? draft;
  const [cypher, setCypher] = useState<Cypher | null>(null);
  const [extra, setExtra] = useState<Cypher[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  useImperativeHandle(fillDraft, () => (value: string) => {
    if (busy) return;
    setPhrase(value);
    setCypher(null);
    setExtra([]);
    setNote(null);
    inputRef.current?.focus({ preventScroll: true });
    inputRef.current?.closest("form")?.scrollIntoView({ block: "center" });
  }, [busy]);

  const text = phrase.trim();
  const inCalc = preferCalculator ? draft : draft || c.phrase.trim();
  const overCalc = useOverCalculator();
  const [filled, setFilled] = useState(false);
  const chosen = cypher ?? enabled[0] ?? null;
  const value = chosen && text ? chosen.value(phrase, c.mode) : null;
  const more = extra.filter((x) => x.name !== chosen?.name);
  const tags: CypherTagRow[] = more.map((x) => ({ cipher: x.name, value: text ? x.value(phrase, c.mode) : null }));

  // the other cyphers the phrase comes to the same number in, the ones on in the calculator first
  const same = useMemo(() => {
    if (!chosen || value === null || !text) return [];
    const taken = new Set([chosen.name, ...extra.map((x) => x.name)]);
    const on = new Set(enabled.map((x) => x.name));
    return [...enabled, ...CYPHERS.filter((x) => !on.has(x.name))].filter((x) => !taken.has(x.name) && x.value(phrase, c.mode) === value).slice(0, 8);
  }, [chosen, value, text, extra, enabled, phrase, c.mode]);

  // Extra tags and saved combinations are always explicit choices.
  const fromCalc = () => {
    if (!inCalc) return;
    const first = enabled[0] ?? null;
    setPhrase(inCalc);
    setCypher(first);
    setExtra([]);
    setNote(null);
    setFilled(true);
  };
  // opened over the calculator: filled from it once, as it arrives (an update during render, not an effect)
  if (overCalc && !filled && inCalc && edited === null && !phrase) fromCalc();
  const isFromCalc = !!inCalc && text === inCalc;

  // the calculator's history, newest first: offered while typing, and a few as chips under an empty box
  const recent = useMemo(() => {
    const newest = c.newestFirst ? c.history : [...c.history].reverse();
    return newest.filter((h) => h.trim()).slice(0, RECENT_LIST);
  }, [c.history, c.newestFirst]);
  const recentChips = recent.filter((h) => h !== inCalc).slice(0, RECENT_CHIPS);

  // the calculation underneath, kept in sight while this box sits over it: the phrase and what it comes to in each cypher on
  const calcValues = useMemo(() => (inCalc ? enabled.slice(0, 8).map((x) => ({ x, v: x.value(inCalc, c.mode) })) : []), [inCalc, enabled, c.mode]);
  const fromCalcIn = (x: Cypher) => {
    setPhrase(inCalc);
    setCypher(x);
    setExtra([]);
    setNote(null);
  };

  // saved combinations: the main cypher and its tags, one press to switch
  const current = chosen ? { main: chosen.name, tags: more.map((x) => x.name) } : null;
  const canSave = !!current && current.tags.length > 0 && !saved.some((k) => sameCombo(k, current));
  const pickCombo = (k: Combo) => {
    const main = CYPHER_BY_NAME.get(k.main);
    if (main) setCypher(main);
    setExtra(k.tags.map((t) => CYPHER_BY_NAME.get(t)).filter((x): x is Cypher => !!x && x.name !== main?.name).slice(0, MAX_TAGS));
    setNote(null);
  };
  const comboOn = (k: Combo) => !!current && sameCombo(k, current);

  const add = (x: Cypher) => setExtra((e) => (x.name === chosen?.name || e.some((y) => y.name === x.name) || e.length >= MAX_TAGS ? e : [...e, x]));
  // every cypher that is on in the calculator, in one press (as many as a phrase can carry)
  const onToTag = enabled.filter((x) => x.name !== chosen?.name && !extra.some((y) => y.name === x.name));
  const tagAllOn = () => setExtra((e) => [...e, ...onToTag].slice(0, MAX_TAGS));
  const drop = (x: Cypher) => setExtra((e) => e.filter((y) => y.name !== x.name));

  async function publish(e: FormEvent) {
    e.preventDefault();
    if (busy || !text || phrase.length > 500) return;
    setBusy(true);
    setNote(null);
    try {
      setNote({ tone: "ok", text: await publishPhrase(userId, phrase, chosen?.name ?? null, value, tags) });
      setPhrase("");
      setCypher(null);
      setExtra([]);
    } catch (err) {
      setNote({ tone: "bad", text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={publish} className={`${s.publish} px-4 py-3 desk:px-5 desk:py-4 flex flex-col gap-[10px]`} style={chosen ? ({ "--c": chosen.colour } as CSSProperties) : undefined}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
        <h2 className={`display ${s.publishTitle}`}>Publish a phrase</h2>
        {/* the rules, one press away instead of always on show */}
        <Rules />
        {inCalc && !isFromCalc && <button type="button" onClick={fromCalc} disabled={!inCalc} title={inCalc ? `Fill this with “${inCalc}” using the first active cypher` : "Type a phrase in the calculator first"} className={s.fromCalc}>
          <span aria-hidden="true">⇣</span> {inCalc && !text ? `Use “${inCalc.length > 24 ? inCalc.slice(0, 23) + "…" : inCalc}”` : "From the calculator"}
        </button>}
        {isFromCalc && <span className={s.draftSource}>Calculator draft</span>}
      </div>
      {phrase.length > 500 && <p role="alert">Shorten your phrase to 500 characters before publishing.</p>}
      {/* over the calculator, its calculation stays in sight: the phrase and its value in each cypher on (press one to publish in it) */}
      {overCalc && inCalc && calcValues.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-small min-w-0" role="group" aria-label="The calculation underneath">
          <span className="text-ink-3">Choose one cypher</span>
          <span className="text-ink-1 truncate max-w-[18em]" title={inCalc}>
            “{inCalc}”
          </span>
          {calcValues.map(({ x, v }) => (
            <button key={x.name} type="button" aria-pressed={chosen?.name === x.name && isFromCalc} onClick={() => fromCalcIn(x)} className={`${s.tagChip} ${chosen?.name === x.name && isFromCalc ? s.tagSame : ""}`} style={{ "--c": x.colour } as CSSProperties} title={`Select only ${x.name} (${v})`}>
              <b className="font-mono">{v}</b>
              {x.name}
            </button>
          ))}
        </div>
      )}
      <div className={`${s.publishFields} flex flex-wrap gap-2 items-stretch`}>
        <input ref={inputRef} value={phrase} onChange={(e) => { setPhrase(e.target.value); if (!e.target.value.trim()) { setExtra([]); setCypher(null); } }} placeholder="Type a phrase to publish…" aria-label="Phrase to publish" className={`${inputClass} flex-1 min-w-[12em]`} maxLength={500} enterKeyHint="send" list={recent.length ? listId : undefined} autoComplete="off" />
        {recent.length > 0 && (
          <datalist id={listId}>
            {recent.map((h) => (
              <option key={h} value={h} />
            ))}
          </datalist>
        )}
        <CypherPicker value={chosen} onChange={(x) => { setCypher(x); setExtra(e => e.filter(t => t.name !== x?.name)); }} on={enabled} valueOf={(x) => (text ? x.value(phrase, c.mode) : null)} />
        <span className="inline-flex items-center font-mono text-value px-2" style={{ color: chosen?.colour }} aria-label="Value">
          {value ?? "–"}
        </span>
        <button type="submit" disabled={busy || !text || phrase.length > 500} className={`${primaryBtn} ${s.publishGo} min-w-[8.5em] text-small`}>
          {busy ? "Publishing…" : more.length ? `Publish in ${more.length + 1} cyphers ↗` : chosen ? `Publish in ${chosen.name} ↗` : "Publish ↗"}
        </button>
      </div>
      {!text && recentChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-small min-w-0" role="group" aria-label="Recent phrases">
          <span className="text-ink-3">Recent</span>
          {recentChips.map((h) => (
            <button key={h} type="button" onClick={() => (setPhrase(h), setExtra([]), setCypher(null), setNote(null))} className={`${s.tagSuggest} max-w-[16em] truncate`} title={`Fill the box with “${h}”`}>
              {h}
            </button>
          ))}
        </div>
      )}
      {(saved.length > 0 || canSave) && (
        <div className="flex flex-wrap items-center gap-2 text-small" role="group" aria-label="Saved cypher combinations">
          <span className="text-ink-3">Combos</span>
          {saved.map((k) => {
            const main = CYPHER_BY_NAME.get(k.main);
            const all = [k.main, ...k.tags].join(", ");
            return (
              <span key={k.id} className={`${s.tagChip} ${comboOn(k) ? s.tagSame : ""} pr-1`} style={{ "--c": main?.colour ?? "var(--cyphers-primary)" } as CSSProperties}>
                <button type="button" onClick={() => pickCombo(k)} className="bg-transparent border-0 p-0 text-inherit cursor-pointer font-[inherit]" title={`Use ${all}`} aria-label={`Use the combination ${all}`}>
                  {k.main}
                  {k.tags.length > 0 && <b className="font-mono"> +{k.tags.length}</b>}
                </button>
                <button type="button" onClick={() => combos.remove(k.id)} className="bg-transparent border-0 px-1 text-inherit opacity-60 hover:opacity-100 cursor-pointer" aria-label={`Forget the combination ${all}`} title="Forget this combination">
                  ×
                </button>
              </span>
            );
          })}
          {canSave && current && (
            <button type="button" onClick={() => combos.add(current.main, current.tags)} className={s.tagSuggest} style={{ "--c": "var(--cyphers-primary)" } as CSSProperties} title={`Keep ${[current.main, ...current.tags].join(", ")} as a combination in this browser`}>
              ☆ Save this combo
            </button>
          )}
        </div>
      )}
      {text && (
      <div className="flex flex-wrap items-center gap-2 text-small" role="group" aria-label="More cyphers">
        {/* first what the phrase also lands on, one press each: the quickest way to tag */}
        {same.length > 0 && more.length < MAX_TAGS && (
          <>
            <span className="text-ink-3">Also {value} in</span>
            {same.map((x) => (
              <button key={x.name} type="button" onClick={() => add(x)} className={s.tagSuggest} style={{ "--c": x.colour } as CSSProperties} title={`Tag ${x.name} too: “${text}” is ${value} there as well`}>
                + {x.name}
              </button>
            ))}
          </>
        )}
        {more.length > 0 && <span className="text-ink-3">Tagged</span>}
        {more.map((x, i) => {
          const v = tags[i].value;
          return (
            <button key={x.name} type="button" onClick={() => drop(x)} className={`${s.tagChip} ${v !== null && v === value ? s.tagSame : ""}`} style={{ "--c": x.colour } as CSSProperties} aria-label={`${x.name} ${v ?? ""}: press to take it off`} title="Press to take it off">
              <b className="font-mono">{v ?? "–"}</b>
              {x.name}
              <span aria-hidden="true">×</span>
            </button>
          );
        })}
        {more.length < MAX_TAGS && <CypherPicker value={null} onChange={add} on={enabled} valueOf={(x) => (text ? x.value(phrase, c.mode) : null)} placeholder="+ Tag any cypher" label="Tag another cypher: type to search every cypher" className="min-w-[10em] flex-[0_1_13em]" />}
        {more.length < MAX_TAGS && onToTag.length > 0 && (
          <button type="button" onClick={tagAllOn} className={s.tagSuggest} style={{ "--c": "var(--cyphers-primary)" } as CSSProperties} title="Tag every cypher that is on in your calculator">
            + Add {Math.min(onToTag.length, MAX_TAGS - more.length)} more from calculator
          </button>
        )}
        <span className="text-tiny text-ink-4 font-mono">
          {more.length}/{MAX_TAGS}
        </span>
      </div>
      )}
      {note && <Notice tone={note.tone}>{note.text}</Notice>}
    </form>
  );
}
