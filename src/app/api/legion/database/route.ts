import { readFile } from "node:fs/promises";
import path from "node:path";
import { connection, NextResponse, type NextRequest } from "next/server";
import { CYPHERS, DEFAULT_SET } from "@/lib/cyphers/engine";
import { clientKey, retryAfter, withinLimit } from "@/lib/http/rate-limit";

/**
 * A few phrases from the calculator's phrase database (public/db.txt, about
 * 96,000 lines), picked at random, for Legion to slip in among the members'
 * phrases: only those that come to an angel number in some cypher, each
 * with the cypher and the number. The file is read once per server
 * instance and kept; a page asks for `?n=` finds (at most 24) and gets
 * different ones each time. The file is public already, so this needs no
 * sign-in. next.config.ts traces the file into this route, so it is there
 * on Vercel too.
 */
let pool: string[] | null = null;

async function phrases(): Promise<string[]> {
  if (pool) return pool;
  const text = await readFile(path.join(process.cwd(), "public", "db.txt"), "utf8");
  pool = text.split(/\r?\n/).map((l) => l.trim()).filter(keep);
  return pool;
}

/** A line worth showing: words, not a bare date or number, nor the file's header. */
function keep(t: string): boolean {
  if (t.length < 4 || t.length > 80) return false;
  if (t === "CREATE_GEMATRO_DB") return false;
  if (!/[a-z]{3}/i.test(t)) return false;
  return !/^[\d/:. -]+$/.test(t);
}

/** An angel number: one digit repeated, three digits or more (111 to 999, 1111, 2222 and so on). */
function angel(v: number): boolean {
  return v >= 111 && /^(\d)\1+$/.test(String(v));
}

/**
 * The phrases are English, so the cyphers made for other alphabets and other
 * languages are left out: Hebrew, Greek, and the Languages shelf (Arabic,
 * Russian, and the Spanish, German, Turkish and other ordinals, which map
 * a to z too and so put an English phrase on a number in a language it is
 * not in). Latin stays: it is the alphabet English is written in.
 */
const NOT_ENGLISH = new Set(["Languages", "Hebrew", "Greek"]);
const ENGLISH = CYPHERS.filter((c) => !NOT_ENGLISH.has(c.cat));

/** The four base cyphers are tried first, so a find shows in one of those when it can; then every other English cypher. */
const ORDER = [...ENGLISH.filter((c) => DEFAULT_SET.includes(c.name)), ...ENGLISH.filter((c) => !DEFAULT_SET.includes(c.name))];

export type DatabaseFind = { phrase: string; cipher: string; value: number };

/** The first cypher in which the phrase comes to an angel number, in the calculator's default number mode. */
function angelFind(phrase: string): DatabaseFind | null {
  for (const c of ORDER) {
    const value = c.value(phrase);
    if (angel(value)) return { phrase, cipher: c.name, value };
  }
  return null;
}

/**
 * Finds already made on this instance. Once there are enough, a call just
 * picks from them and evaluates nothing, so the route costs the same however
 * often it is asked; until then each call adds what it finds.
 */
const found = new Map<string, DatabaseFind>();
const ENOUGH = 600;

function pick(n: number): DatabaseFind[] {
  const all = [...found.values()];
  const out: DatabaseFind[] = [];
  const used = new Set<number>();
  while (out.length < n && used.size < all.length) {
    const i = Math.floor(Math.random() * all.length);
    if (used.has(i)) continue;
    used.add(i);
    out.push(all[i]);
  }
  return out;
}

/** 30 calls a minute per address, per server instance (see lib/http/rate-limit.ts). */
const PER_MINUTE = 30;

export async function GET(request: NextRequest) {
  await connection();
  if (!withinLimit(`legion-db:${clientKey(request)}`, PER_MINUTE, 60_000)) {
    return NextResponse.json({ error: "Too many requests. Try again in a minute." }, { status: 429, headers: { "retry-after": retryAfter(60_000) } });
  }
  const n = Math.max(1, Math.min(24, Number(request.nextUrl.searchParams.get("n")) || 6));
  if (found.size >= ENOUGH) return NextResponse.json({ finds: pick(n) }, { headers: { "cache-control": "no-store" } });

  const all = await phrases();
  const finds = new Map<string, DatabaseFind>();
  // about half the phrases land on one somewhere, so a few tries per find is plenty
  for (let k = 0; finds.size < n && k < n * 12; k++) {
    const p = all[Math.floor(Math.random() * all.length)];
    if (finds.has(p)) continue;
    const f = angelFind(p);
    if (f) {
      finds.set(p, f);
      found.set(p, f);
    }
  }
  return NextResponse.json({ finds: [...finds.values()] }, { headers: { "cache-control": "no-store" } });
}
