"use client";

import { supabaseBrowser } from "@/lib/supabase/client";
import { namesFor } from "@/lib/community/profile-extras";
import { messageProblem } from "@/lib/community/precheck";

/*
 * Notes on the news: what a member decoded in a headline. Open to everyone:
 * under each story, and all together, newest first, in Notes on News. They live in
 * public.headline_notes (supabase/migrations/20261213230000_headline_notes.sql):
 * everyone reads them, a member writes and deletes only their own. A note
 * hangs on the wire's id for the headline and keeps the headline's words
 * and link, so it still reads once the story has gone. Names come through
 * member_profile, so a private member's note says "A member"; a visitor,
 * who cannot ask member_profile, sees every author so.
 */

export type HeadlineNote = {
  id: string;
  user_id: string;
  headline_id: string;
  headline: string;
  link: string;
  /** The words picked out of the headline, or null when the note is a line alone. */
  phrase: string | null;
  cipher: string | null;
  value: number | null;
  body: string;
  created_at: string;
  author_name: string;
  author_avatar: string | null;
};

type Row = Omit<HeadlineNote, "author_name" | "author_avatar">;

const COLUMNS = "id, user_id, headline_id, headline, link, phrase, cipher, value, body, created_at";

/** The longest note. */
export const MAX_NOTE = 500;

/** True when the notes table is not there yet: the page then shows no notes at all. */
export function notesMissing(message: string): boolean {
  return /relation .*headline_notes.* does not exist|schema cache|not available right now|could not find the table|permission denied/i.test(message);
}

/** What is wrong with a note before it is sent, or null: the chat's own rules (plain text, no links), at the note's length. */
export function noteProblem(text: string): string | null {
  return messageProblem(text, MAX_NOTE);
}

async function withAuthors(rows: Row[]): Promise<HeadlineNote[]> {
  const who = await namesFor([...new Set(rows.map((r) => r.user_id))]).catch(() => new Map());
  return rows.map((r) => ({ ...r, author_name: who.get(r.user_id)?.name ?? "A member", author_avatar: who.get(r.user_id)?.avatar ?? null }));
}

export const notes = {
  /** How many notes each of these headlines has, for the ones that have any. */
  async counts(headlineIds: string[]): Promise<Map<string, number>> {
    const out = new Map<string, number>();
    if (!headlineIds.length) return out;
    const { data, error } = await supabaseBrowser().from("headline_notes").select("headline_id").in("headline_id", headlineIds).limit(2000);
    if (error) throw new Error(error.message);
    for (const r of (data ?? []) as { headline_id: string }[]) out.set(r.headline_id, (out.get(r.headline_id) ?? 0) + 1);
    return out;
  },

  /** One headline's notes, newest first. */
  async list(headlineId: string): Promise<HeadlineNote[]> {
    const { data, error } = await supabaseBrowser().from("headline_notes").select(COLUMNS).eq("headline_id", headlineId).order("created_at", { ascending: false }).limit(100);
    if (error) throw new Error(error.message);
    return withAuthors((data ?? []) as Row[]);
  },

  /** The latest notes on every story, newest first: the open feed on News. `before` (a note's time) reads the page after it. */
  async latest(limit: number, before?: string): Promise<HeadlineNote[]> {
    let q = supabaseBrowser().from("headline_notes").select(COLUMNS).order("created_at", { ascending: false }).limit(limit);
    if (before) q = q.lt("created_at", before);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return withAuthors((data ?? []) as Row[]);
  },

  /** How many notes there are on the news, all told (only those anyone can read). */
  async total(): Promise<number> {
    const { count, error } = await supabaseBrowser().from("headline_notes").select("id", { count: "exact", head: true });
    if (error) throw new Error(error.message);
    return count ?? 0;
  },

  /** A member's own notes across every story, newest first: they still read once the story has left the wire. */
  async mine(userId: string): Promise<HeadlineNote[]> {
    const { data, error } = await supabaseBrowser().from("headline_notes").select(COLUMNS).eq("user_id", userId).order("created_at", { ascending: false }).limit(200);
    if (error) throw new Error(error.message);
    return withAuthors((data ?? []) as Row[]);
  },

  /** Leave a note on a headline: the phrase decoded, with its cypher and value, and a line, at least one of the two. */
  async create(userId: string, on: { headline_id: string; headline: string; link: string }, note: { phrase?: string | null; cipher?: string | null; value?: number | null; body: string }): Promise<HeadlineNote> {
    const body = note.body.trim();
    const phrase = note.phrase?.trim() || null;
    if (!body && !phrase) throw new Error("Pick a word from the headline or write a line.");
    const problem = body ? noteProblem(body) : null;
    if (problem) throw new Error(problem);
    const { data, error } = await supabaseBrowser()
      .from("headline_notes")
      .insert({ user_id: userId, headline_id: on.headline_id, headline: on.headline.slice(0, 300), link: on.link, phrase, cipher: phrase ? (note.cipher ?? null) : null, value: phrase ? (note.value ?? null) : null, body })
      .select(COLUMNS)
      .single();
    if (error) throw new Error(error.message);
    return (await withAuthors([data as Row]))[0];
  },

  /** Take a note of your own down. */
  async remove(id: string): Promise<void> {
    const { error } = await supabaseBrowser().from("headline_notes").delete().eq("id", id);
    if (error) throw new Error(error.message);
  },
};
