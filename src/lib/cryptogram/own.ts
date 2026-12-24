import { useSyncExternalStore } from "react";
import { Cypher, CYPHER_BY_NAME } from "@/lib/cyphers/engine";
import { CYPHER_TABLES } from "@/lib/cyphers/tables";

/**
 * Your own cyphers, made on the Cryptogram page: a name, a family, the
 * characters and the number each one carries, two switches (accents count
 * as the plain letter, capitals have their own values) and a hue. Kept in
 * this browser under cyphers.cryptogram.v1; nothing goes to the database.
 * "Send to the calculator" hands one to the calculator's own Edit Ciphers
 * (see sendToCalculator), so the calculator keeps its cyphers in its own
 * format and the two never fork. A cypher travels to a friend as a link
 * (shareLink / fromShared), the whole table in the address.
 */
export type OwnCypher = {
  id: string;
  name: string;
  cat: string;
  /** one character per value, in order */
  chars: string[];
  values: number[];
  fold: boolean;
  cs: boolean;
  hue: number;
  added: string;
  updated: string;
};

export const OWN_MAX = 60;
export const CHARS_MAX = 120;
export const VALUE_MAX = 99_999;

const KEY = "cyphers.cryptogram.v1";
const EVENT = "cyphers:cryptogram";
const NONE: OwnCypher[] = [];
let list: OwnCypher[] | null = null;

const int = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(-VALUE_MAX, Math.min(VALUE_MAX, Math.trunc(v))) : 0);

/** A cypher as the page keeps it, or null for one it cannot use. */
export function cleanOwn(v: unknown): OwnCypher | null {
  if (!v || typeof v !== "object") return null;
  const r = v as Partial<OwnCypher>;
  if (typeof r.name !== "string" || !r.name.trim() || !Array.isArray(r.chars) || !Array.isArray(r.values)) return null;
  const chars: string[] = [];
  const values: number[] = [];
  const seen = new Set<string>();
  r.chars.forEach((ch, i) => {
    // one UTF-16 unit each, as the engine and the calculator read text
    if (typeof ch !== "string" || ch.length !== 1 || /\s/.test(ch) || seen.has(ch) || chars.length >= CHARS_MAX) return;
    seen.add(ch);
    chars.push(ch);
    values.push(int(r.values?.[i]));
  });
  const now = new Date().toISOString();
  return {
    id: typeof r.id === "string" && r.id ? r.id.slice(0, 40) : newId(),
    name: r.name.trim().slice(0, 40),
    cat: typeof r.cat === "string" && r.cat.trim() ? r.cat.trim().slice(0, 30) : "Custom",
    chars,
    values,
    fold: r.fold !== false,
    cs: r.cs === true,
    hue: typeof r.hue === "number" && Number.isFinite(r.hue) ? ((Math.round(r.hue) % 360) + 360) % 360 : 190,
    added: typeof r.added === "string" ? r.added.slice(0, 40) : now,
    updated: typeof r.updated === "string" ? r.updated.slice(0, 40) : now,
  };
}

export function newId(): string {
  return `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

function load(): OwnCypher[] {
  if (list) return list;
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    list = Array.isArray(parsed) ? parsed.map(cleanOwn).filter((c): c is OwnCypher => !!c).slice(0, OWN_MAX) : [];
  } catch {
    list = [];
  }
  return list;
}

function save(next: OwnCypher[]) {
  list = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // private mode or full: kept for this visit only
  }
  window.dispatchEvent(new Event(EVENT));
}

export function useOwnCyphers(): OwnCypher[] {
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

export const own = {
  /** Keeps one: a new one goes first, a known id is replaced where it is. */
  put(c: OwnCypher) {
    const cur = load();
    const clean = cleanOwn({ ...c, updated: new Date().toISOString() });
    if (!clean) return;
    const at = cur.findIndex((x) => x.id === clean.id);
    save(at < 0 ? [clean, ...cur].slice(0, OWN_MAX) : cur.map((x, i) => (i === at ? clean : x)));
  },
  remove(id: string) {
    save(load().filter((x) => x.id !== id));
  },
};

/** The engine's cypher for one of yours, so it counts exactly as the calculator's do. */
export function toCypher(c: Pick<OwnCypher, "name" | "cat" | "chars" | "values" | "fold" | "cs" | "hue">): Cypher {
  const chars = c.chars.map((ch) => ch.charCodeAt(0));
  return new Cypher({
    name: c.name || "Untitled",
    cat: c.cat || "Custom",
    hsl: [c.hue, 70, 62],
    chars,
    values: c.values.slice(0, chars.length),
    fold: c.fold,
    cs: c.cs,
    base: false,
    latin: chars.every((x) => x < 128),
  });
}

/** Ways to start a table: a blank one, the classic number runs, or a copy of any cypher the calculator has. */
export type Start = "blank" | "ordinal" | "reverse" | "reduction" | "reverse-reduction" | "primes" | "squares" | "triangular" | "fibonacci";

export const STARTS: { id: Start; label: string }[] = [
  { id: "blank", label: "Blank" },
  { id: "ordinal", label: "Ordinal" },
  { id: "reverse", label: "Reverse" },
  { id: "reduction", label: "Reduction" },
  { id: "reverse-reduction", label: "Reverse reduction" },
  { id: "primes", label: "Primes" },
  { id: "squares", label: "Squares" },
  { id: "triangular", label: "Triangular" },
  { id: "fibonacci", label: "Fibonacci" },
];

const ABC = [..."abcdefghijklmnopqrstuvwxyz"];

function primes(n: number): number[] {
  const out: number[] = [];
  for (let x = 2; out.length < n; x++) if (out.every((p) => x % p !== 0)) out.push(x);
  return out;
}

export function startTable(kind: Start): { chars: string[]; values: number[] } {
  const ord = ABC.map((_, i) => i + 1);
  switch (kind) {
    case "blank":
      return { chars: [], values: [] };
    case "ordinal":
      return { chars: ABC, values: ord };
    case "reverse":
      return { chars: ABC, values: ord.map((n) => 27 - n) };
    case "reduction":
      return { chars: ABC, values: ord.map((n) => ((n - 1) % 9) + 1) };
    case "reverse-reduction":
      return { chars: ABC, values: ord.map((n) => ((27 - n - 1) % 9) + 1) };
    case "primes":
      return { chars: ABC, values: primes(26) };
    case "squares":
      return { chars: ABC, values: ord.map((n) => n * n) };
    case "triangular":
      return { chars: ABC, values: ord.map((n) => (n * (n + 1)) / 2) };
    case "fibonacci": {
      const f = [1, 1];
      while (f.length < 26) f.push(f[f.length - 1] + f[f.length - 2]);
      return { chars: ABC, values: f };
    }
  }
}

/** A copy of one of the calculator's cyphers: its characters, values and switches (never its name). */
export function copyOf(name: string): { chars: string[]; values: number[]; fold: boolean; cs: boolean } | null {
  if (!CYPHER_BY_NAME.has(name)) return null;
  const def = CYPHER_TABLES.find((d) => d.name === name);
  if (!def) return null;
  const chars: string[] = [];
  const values: number[] = [];
  def.chars.forEach((code, i) => {
    if (chars.length >= CHARS_MAX) return;
    chars.push(String.fromCharCode(code));
    values.push(def.values[i]);
  });
  return { chars, values, fold: def.fold, cs: def.cs };
}

/** Where a cypher waits for the calculator's Edit Ciphers (public/calc/edit-ciphers.js, ecTakeSent, reads and clears it). */
const SEND = "cyphers.calc.cypher";

/**
 * Hands a cypher to the calculator: it opens with Edit Ciphers already
 * filled in (name, family, characters, values, switches) and you press Add
 * there yourself, so it is saved the calculator's own way. The cypher rides
 * in this tab's sessionStorage for a minute; a full load on purpose (the
 * calculator is the original page with its own scripts).
 */
export function sendToCalculator(c: Pick<OwnCypher, "name" | "cat" | "chars" | "values" | "fold" | "cs">) {
  try {
    sessionStorage.setItem(SEND, JSON.stringify({ at: Date.now(), name: c.name, cat: c.cat, chars: c.chars.join(""), values: c.values, fold: c.fold, cs: c.cs }));
  } catch {
    return false;
  }
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign("/?open=ciphers");
  return true;
}

/** A link that carries the whole cypher in the address (after #, so it is never sent to the server). */
export function shareLink(c: OwnCypher): string {
  const body = JSON.stringify({ n: c.name, k: c.cat, c: c.chars.join(""), v: c.values, f: c.fold ? 1 : 0, s: c.cs ? 1 : 0, h: c.hue });
  const b64 = btoa(String.fromCharCode(...new TextEncoder().encode(body)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return `${window.location.origin}/cryptogram#cypher=${b64}`;
}

/** The cypher a shared link carries, or null. */
export function fromShared(hash: string): OwnCypher | null {
  const m = /(?:^#|&)cypher=([A-Za-z0-9_-]{4,6000})/.exec(hash);
  if (!m) return null;
  try {
    const bin = atob(m[1].replace(/-/g, "+").replace(/_/g, "/"));
    const body = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0)))) as Record<string, unknown>;
    return cleanOwn({ id: newId(), name: body.n, cat: body.k, chars: typeof body.c === "string" ? [...body.c] : [], values: body.v, fold: body.f !== 0, cs: body.s === 1, hue: body.h });
  } catch {
    return null;
  }
}
