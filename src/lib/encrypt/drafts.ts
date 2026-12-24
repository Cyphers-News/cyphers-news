import { useSyncExternalStore } from "react";
import type { Cypher, NumberMode } from "@/lib/cyphers/engine";

/**
 * Encrypt's drafts: songs, poems, papers, names and messages written to a
 * number. Each keeps its text, the numbers it aims at and the cyphers it is
 * counted in. Kept in this browser under cyphers.encrypt.v1; nothing goes
 * to the database.
 */
export type DraftKind = "lyrics" | "poem" | "paper" | "name" | "message" | "other";

export const KINDS: { id: DraftKind; label: string }[] = [
  { id: "lyrics", label: "Lyrics" },
  { id: "poem", label: "Poem" },
  { id: "paper", label: "Paper" },
  { id: "name", label: "Name" },
  { id: "message", label: "Message" },
  { id: "other", label: "Other" },
];

export type Draft = {
  id: string;
  title: string;
  kind: DraftKind;
  text: string;
  targets: number[];
  cyphers: string[];
  added: string;
  updated: string;
};

export const DRAFTS_MAX = 200;
export const TEXT_MAX = 20_000;
export const TARGETS_MAX = 6;
export const CYPHERS_MAX = 8;
export const TARGET_MAX = 9_999_999;

const KEY = "cyphers.encrypt.v1";
const EVENT = "cyphers:encrypt";
const NONE: Draft[] = [];
let list: Draft[] | null = null;
const KIND_IDS = new Set(KINDS.map((k) => k.id));

export function newDraftId(): string {
  return `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

/** The numbers in a line of text: "33, 93 777" → [33, 93, 777], each once, up to six. */
export function parseTargets(raw: string): number[] {
  const out: number[] = [];
  for (const m of raw.match(/\d+/g) ?? []) {
    const n = Number(m);
    if (n >= 1 && n <= TARGET_MAX && !out.includes(n)) out.push(n);
    if (out.length >= TARGETS_MAX) break;
  }
  return out;
}

export function cleanDraft(v: unknown): Draft | null {
  if (!v || typeof v !== "object") return null;
  const r = v as Partial<Draft>;
  if (typeof r.id !== "string" || !r.id) return null;
  const now = new Date().toISOString();
  return {
    id: r.id.slice(0, 40),
    title: typeof r.title === "string" ? r.title.slice(0, 80) : "",
    kind: KIND_IDS.has(r.kind as DraftKind) ? (r.kind as DraftKind) : "other",
    text: typeof r.text === "string" ? r.text.slice(0, TEXT_MAX) : "",
    targets: Array.isArray(r.targets) ? parseTargets(r.targets.join(" ")) : [],
    cyphers: Array.isArray(r.cyphers) ? [...new Set(r.cyphers.filter((c): c is string => typeof c === "string" && !!c).map((c) => c.slice(0, 40)))].slice(0, CYPHERS_MAX) : [],
    added: typeof r.added === "string" ? r.added.slice(0, 40) : now,
    updated: typeof r.updated === "string" ? r.updated.slice(0, 40) : now,
  };
}

function load(): Draft[] {
  if (list) return list;
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    list = Array.isArray(parsed) ? parsed.map(cleanDraft).filter((d): d is Draft => !!d).slice(0, DRAFTS_MAX) : [];
  } catch {
    list = [];
  }
  return list;
}

function save(next: Draft[]): boolean {
  list = next;
  let ok = true;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    ok = false; // private mode or full: kept for this visit only
  }
  window.dispatchEvent(new Event(EVENT));
  return ok;
}

export function useDrafts(): Draft[] {
  return useSyncExternalStore(
    (l) => {
      const onStorage = (e: StorageEvent) => {
        if (e.key === KEY) {
          list = null;
          l();
        }
      };
      window.addEventListener(EVENT, l);
      window.addEventListener("storage", onStorage);
      return () => {
        window.removeEventListener(EVENT, l);
        window.removeEventListener("storage", onStorage);
      };
    },
    load,
    () => NONE,
  );
}

export const drafts = {
  /** Keeps one, newest first; false when the browser would not store it. */
  put(d: Draft): boolean {
    const clean = cleanDraft({ ...d, updated: new Date().toISOString() });
    if (!clean) return false;
    return save([clean, ...load().filter((x) => x.id !== clean.id)].slice(0, DRAFTS_MAX));
  },
  remove(id: string) {
    save(load().filter((x) => x.id !== id));
  },
};

/* ---- reading a draft ------------------------------------------------------- */

export type LineRow = { line: number; text: string; values: number[] };
export type Hit = { line: number; text: string; cypher: string; colour: string; value: number; whole: boolean };

/** The longest run of words checked for a hit inside a line. */
const SPAN = 8;
const LINES_MAX = 400;
const HITS_MAX = 120;

/**
 * A draft read through its cyphers: every non-blank line with its value in
 * each, the whole text's totals, and every run of up to eight words in a line
 * (the whole line included) that lands on one of the target numbers.
 */
export function readDraft(text: string, cyphers: Cypher[], targets: number[], mode: NumberMode): { lines: LineRow[]; totals: number[]; hits: Hit[] } {
  const want = new Set(targets);
  const lines: LineRow[] = [];
  const hits: Hit[] = [];
  const seen = new Set<string>();
  const raw = text.split("\n");
  for (let i = 0; i < raw.length && lines.length < LINES_MAX; i++) {
    const t = raw[i].trim();
    if (!t) continue;
    lines.push({ line: i + 1, text: t, values: cyphers.map((c) => c.value(t, mode)) });
    if (!want.size || hits.length >= HITS_MAX) continue;
    const words = t.split(/\s+/);
    for (let a = 0; a < words.length && hits.length < HITS_MAX; a++) {
      for (let b = a; b < Math.min(words.length, a + SPAN); b++) {
        const span = words.slice(a, b + 1).join(" ");
        for (const c of cyphers) {
          const v = c.value(span, mode);
          if (!want.has(v)) continue;
          const key = `${span.toLowerCase()}|${c.name}`;
          if (seen.has(key)) continue;
          seen.add(key);
          hits.push({ line: i + 1, text: span, cypher: c.name, colour: c.colour, value: v, whole: a === 0 && b === words.length - 1 });
        }
      }
    }
  }
  return { lines, totals: cyphers.map((c) => c.value(text, mode)), hits };
}

/** The draft as plain text with its numbers: the title, the text, then each line's values. */
export function draftAsText(d: Draft, cyphers: Cypher[], mode: NumberMode): string {
  const { lines, totals } = readDraft(d.text, cyphers, [], mode);
  const names = cyphers.map((c) => c.name);
  const out = [d.title || "Untitled", "", d.text.trim(), "", "—", ""];
  if (d.targets.length) out.push(`Numbers aimed at: ${d.targets.join(", ")}`, "");
  out.push(`Whole text: ${names.map((n, i) => `${n} ${totals[i]}`).join(" · ")}`, "");
  for (const l of lines) out.push(`${l.line}. ${l.text}`, `   ${names.map((n, i) => `${n} ${l.values[i]}`).join(" · ")}`);
  out.push("", "Written in Encrypt on cyphers.news");
  return out.join("\n");
}
