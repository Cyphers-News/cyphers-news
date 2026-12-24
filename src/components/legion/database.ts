"use client";

import { supabaseBrowser } from "@/lib/supabase/client";

/** A phrase from the database that comes to an angel number, with the cypher and the number. */
export type DatabaseFind = { phrase: string; cipher: string; value: number };

/** About n angel-number finds from random places in the calculator's phrase database (see app/api/legion/database). */
export async function sampleFinds(n: number): Promise<DatabaseFind[]> {
  const res = await fetch(`/api/legion/database?n=${n}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`database ${res.status}`);
  const body = (await res.json()) as { finds?: unknown };
  if (!Array.isArray(body.finds)) return [];
  return body.finds.filter(
    (f): f is DatabaseFind => !!f && typeof f === "object" && typeof (f as DatabaseFind).phrase === "string" && typeof (f as DatabaseFind).cipher === "string" && typeof (f as DatabaseFind).value === "number",
  );
}

/* ---- likes: public.db_phrase_likes, see supabase/migrations/20261214000000_database_phrase_likes.sql ---- */

export type DbLikes = Map<string, { likes: number; mine: boolean }>;

/** Each phrase's likes and whether they are yours; null while the table is not there yet, so the heart stays off. */
export async function likesFor(phrases: string[]): Promise<DbLikes | null> {
  if (phrases.length === 0) return new Map();
  const { data, error } = await supabaseBrowser().rpc("db_phrase_like_counts", { phrases });
  if (error) return null;
  return new Map(((data ?? []) as { phrase: string; likes: number; mine: boolean }[]).map((r) => [r.phrase, { likes: r.likes, mine: r.mine }]));
}

export async function setLike(phrase: string, userId: string, on: boolean): Promise<void> {
  const t = supabaseBrowser().from("db_phrase_likes");
  const { error } = on ? await t.insert({ phrase, user_id: userId }) : await t.delete().eq("phrase", phrase).eq("user_id", userId);
  if (error && !(on && error.code === "23505")) throw new Error(error.message);
}
