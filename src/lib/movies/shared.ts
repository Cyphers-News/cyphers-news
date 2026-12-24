"use client";

import { supabaseBrowser } from "@/lib/supabase/client";
import type { Who } from "@/lib/community/profile-extras";
import { messageProblem } from "@/lib/community/precheck";
import { KINDS, SCENES, type FilmType, type Kind, type Scene, type ShelfId } from "./types";

/*
 * The part of the video store members fill together: the tapes they add to
 * the shelves, the segments they point out in a film, and the comments
 * under it. They live in public.movie_tapes, movie_segments and
 * movie_comments (supabase/migrations/20261223120000_movie_store.sql):
 * everyone reads them, a member writes and deletes only their own. A film
 * is known everywhere by its English Wikipedia title with underscores
 * (They_Live), whether it came with the shop or a member added it.
 *
 * The facts on a tape are never the browser's: addTape sends the link
 * alone, and the site's server looks the film up and writes the row. Names
 * come through movie_names, which leaves private profiles out, so a private
 * member reads "A member"; only members may ask it, so a visitor sees every
 * name so.
 */

/** A film a member put on the shelves. `added_by` is null once that member's account is gone: the tape stays. */
export type SharedTape = {
  id: string;
  wiki: string;
  title: string;
  year: number | null;
  director: string | null;
  minutes: number | null;
  imdb: string | null;
  poster: string | null;
  blurb: string | null;
  shelf: ShelfId | null;
  /** Both missing while the database has no room for them, and null when nobody could say. */
  type?: FilmType | null;
  /** Its trailer on YouTube, by the video's id. */
  trailer?: string | null;
  added_by: string | null;
  created_at: string;
};

export type SharedSegment = {
  id: string;
  wiki: string;
  user_id: string;
  title: string;
  scene: Scene;
  at: string | null;
  kind: Kind;
  what: string;
  message: string;
  source_url: string | null;
  created_at: string;
};

export type TapeComment = { id: string; wiki: string; user_id: string; body: string; created_at: string };
export type { Who };
export { POINTS } from "./points";
export type SegmentDraft = { title: string; scene: Scene; at: string | null; kind: Kind; what: string; message: string; source_url: string | null };

/** The longest comment. */
export const MAX_COMMENT = 500;

const TAPE = "id, wiki, title, year, director, minutes, imdb, poster, blurb, shelf, added_by, created_at";
/** With what migration 20261223210000 adds. */
const TAPE_NOW = `${TAPE}, type, trailer`;
const SEGMENT = "id, wiki, user_id, title, scene, at, kind, what, message, source_url, created_at";
const COMMENT = "id, wiki, user_id, body, created_at";

/** The database answers at most this many rows at a time. */
const PAGE = 1000;
const MAX_SEGMENTS = 2000;
/** Comments are counted from the latest this many pages of them. */
const COUNT_PAGES = 5;
/** movie_names answers for this many members at a time. */
const NAMES = 100;

/** True when the tables are not there yet (or the server cannot write to them yet): the page then shows the shop's own stock alone. */
export function sharedMissing(message: string): boolean {
  return /relation .*movie_(tapes|segments|comments).* does not exist|schema cache|not available right now|could not find the (table|function)|permission denied/i.test(message);
}

/** What the database says, in words a member can read. The rules' own sentences (the chat rules, the hourly limits) pass through as they are. */
function friendly(message: string, writing = false): string {
  if (/not signed in|jwt|not authenticated|row-level security/i.test(message)) return "Log in to do that.";
  if (writing && /permission denied/i.test(message)) return "Log in to do that.";
  if (sharedMissing(message)) return "This part of Movies is not available right now.";
  if (/failed to fetch|networkerror|load failed/i.test(message)) return "The site could not be reached. Check your connection and try again.";
  if (/violates|invalid input|out of range/i.test(message)) return "That could not be saved. Check what you wrote and try again.";
  return message;
}

/** What is wrong with a comment before it is sent, or null: the chat's own rules (plain text, no links), at a comment's length. */
export function commentProblem(text: string): string | null {
  return messageProblem(text, MAX_COMMENT);
}

/** On one line: runs of spaces and line breaks become one space. */
const oneLine = (t: string) => t.replace(/\s+/g, " ").trim();
/** Characters as the database counts them (an emoji is one). */
const count = (t: string) => [...t].length;

/** The same shapes the database checks for. */
const TIME = /^[0-9]{1,2}:[0-5][0-9](:[0-5][0-9])?$/;
const HTTPS = /^https:\/\/[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+(:[0-9]{1,5})?([/?#][^\s<>"]*)?$/;

/** An https address as the browser would open it, or null when it is not one. */
function httpsAddress(text: string): string | null {
  try {
    const href = new URL(text.trim()).href;
    return HTTPS.test(href) && href.length <= 500 ? href : null;
  } catch {
    return null;
  }
}

/** Why one line of a segment cannot be sent, or null. */
function lineProblem(name: string, text: string, min: number, max: number): string | null {
  const n = count(text);
  if (!n) return `${name}: write something first`;
  if (n < min) return `${name}: ${min} characters or more`;
  if (n > max) return `${name}: ${max} characters at most`;
  const rule = messageProblem(text, text.length);
  return rule ? `${name}: ${rule.replace(/^Not sent: /, "")}` : null;
}

/** What is wrong with a segment before it is sent, or null. The database checks all of it again. */
export function segmentProblem(d: SegmentDraft): string | null {
  const title = lineProblem("Title", oneLine(d.title), 2, 90);
  if (title) return title;
  if (!SCENES.includes(d.scene)) return "Pick where in the film it is";
  if (d.at?.trim() && !TIME.test(d.at.trim())) return "Time: write it as 1:04:30 or 12:30";
  if (!KINDS.includes(d.kind)) return "Pick what kind it is";
  const what = lineProblem("What to look for", d.what.trim(), 10, 400);
  if (what) return what;
  const message = lineProblem("What it sells", oneLine(d.message), 2, 120);
  if (message) return message;
  if (d.source_url?.trim() && !httpsAddress(d.source_url)) return "Source: a full address starting with https://";
  return null;
}

export const shared = {
  /** The tapes members have added, newest first. */
  async tapes(): Promise<SharedTape[]> {
    const ask = (columns: string) => supabaseBrowser().from("movie_tapes").select(columns).order("created_at", { ascending: false }).order("id").limit(PAGE);
    let { data, error } = await ask(TAPE_NOW);
    // 42703: a database without those two columns yet
    if (error?.code === "42703") ({ data, error } = await ask(TAPE));
    if (error) throw new Error(friendly(error.message));
    return (data ?? []) as unknown as SharedTape[];
  },

  /** Every member's segments, on every film, oldest first. Past MAX_SEGMENTS it is the latest ones that come, so a new one is never missing. */
  async segments(): Promise<SharedSegment[]> {
    const rows = new Map<string, SharedSegment>();
    for (let from = 0; from < MAX_SEGMENTS; from += PAGE) {
      const { data, error } = await supabaseBrowser()
        .from("movie_segments")
        .select(SEGMENT)
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, from + PAGE - 1);
      if (error) throw new Error(friendly(error.message));
      for (const r of (data ?? []) as SharedSegment[]) rows.set(r.id, r);
      if ((data ?? []).length < PAGE) break;
    }
    return [...rows.values()].reverse();
  },

  /** The latest hundred comments on one film, oldest first. */
  async comments(wiki: string): Promise<TapeComment[]> {
    const { data, error } = await supabaseBrowser().from("movie_comments").select(COMMENT).eq("wiki", wiki).order("created_at", { ascending: false }).order("id").limit(100);
    if (error) throw new Error(friendly(error.message));
    return ((data ?? []) as TapeComment[]).reverse();
  },

  /** How many comments each film has, for the ones that have any. */
  async commentCounts(): Promise<Map<string, number>> {
    const out = new Map<string, number>();
    for (let n = 0; n < COUNT_PAGES; n++) {
      const { data, error } = await supabaseBrowser()
        .from("movie_comments")
        .select("wiki")
        .order("created_at", { ascending: false })
        .order("id")
        .range(n * PAGE, (n + 1) * PAGE - 1);
      if (error) throw new Error(friendly(error.message));
      for (const r of (data ?? []) as { wiki: string }[]) out.set(r.wiki, (out.get(r.wiki) ?? 0) + 1);
      if ((data ?? []).length < PAGE) break;
    }
    return out;
  },

  /** Names and pictures for some members, a hundred to a question. Everybody asked about is in the answer; a private profile, or anyone at all to a visitor, as "A member". */
  async names(ids: string[]): Promise<Map<string, Who>> {
    const want = [...new Set(ids.filter(Boolean))];
    const who = new Map<string, Who>(want.map((id) => [id, { name: "A member", avatar: null }]));
    const sb = supabaseBrowser();
    if (!want.length || !(await sb.auth.getSession()).data.session) return who;
    const lots = Array.from({ length: Math.ceil(want.length / NAMES) }, (_, n) => want.slice(n * NAMES, (n + 1) * NAMES));
    await Promise.all(
      lots.map(async (lot) => {
        // an error leaves them as "A member"
        const { data } = await sb.rpc("movie_names", { ids: lot });
        for (const m of (data ?? []) as { id: string; name: string; avatar: string | null }[]) who.set(m.id, { name: m.name, avatar: m.avatar });
      }),
    );
    return who;
  },

  /** Put a film on the shelves from its Wikipedia or IMDb link. A film already there comes back as it is, with isNew false and no points; one that was among the new releases goes up for no points. */
  async addTape(link: string): Promise<{ tape: SharedTape; isNew: boolean; points: number }> {
    if (!link.trim()) throw new Error("Paste a Wikipedia or IMDb link first.");
    let res: Response;
    try {
      res = await fetch("/api/movies/tapes", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ link: link.trim() }), credentials: "same-origin" });
    } catch {
      throw new Error("The film could not be sent. Check your connection and try again.");
    }
    const body = (await res.json().catch(() => ({}))) as { tape?: SharedTape; isNew?: boolean; points?: number; error?: string };
    if (!res.ok || !body.tape) throw new Error(body.error || "The film could not be added. Try again in a minute.");
    return { tape: body.tape, isNew: body.isNew === true, points: body.points ?? 0 };
  },

  /** Point out a segment of a film. It has to be one of the shop's own or a member's tape: the database says so when it is on no shelf. */
  async addSegment(userId: string, wiki: string, d: SegmentDraft): Promise<SharedSegment> {
    const problem = segmentProblem(d);
    if (problem) throw new Error(`${problem}.`);
    const { data, error } = await supabaseBrowser()
      .from("movie_segments")
      .insert({
        user_id: userId,
        wiki,
        title: oneLine(d.title),
        scene: d.scene,
        at: d.at?.trim() || null,
        kind: d.kind,
        what: d.what.trim(),
        message: oneLine(d.message),
        source_url: d.source_url?.trim() ? httpsAddress(d.source_url) : null,
      })
      .select(SEGMENT)
      .single();
    if (error) throw new Error(friendly(error.message, true));
    return data as SharedSegment;
  },

  /** Say something about a film, one of the shop's own or a member's tape (as addSegment). */
  async addComment(userId: string, wiki: string, body: string): Promise<TapeComment> {
    const problem = commentProblem(body);
    if (problem) throw new Error(problem);
    const { data, error } = await supabaseBrowser().from("movie_comments").insert({ user_id: userId, wiki, body: body.trim() }).select(COMMENT).single();
    if (error) throw new Error(friendly(error.message, true));
    return data as TapeComment;
  },

  /**
   * Take down a tape of your own, while nobody else has added a segment or a
   * comment on that film. What you wrote about it goes with it, unless the
   * shop stocks the film too. An administrator may take down any member's
   * tape, with everything written about it; only an administrator can then
   * put that film back.
   */
  async removeTape(id: string): Promise<void> {
    const { error } = await supabaseBrowser().rpc("movie_tape_remove", { tape: id });
    if (error) throw new Error(friendly(error.message, true));
  },

  /** Take a segment of your own down. */
  async removeSegment(id: string): Promise<void> {
    const { error } = await supabaseBrowser().from("movie_segments").delete().eq("id", id);
    if (error) throw new Error(friendly(error.message, true));
  },

  /** Take a comment of your own down. */
  async removeComment(id: string): Promise<void> {
    const { error } = await supabaseBrowser().from("movie_comments").delete().eq("id", id);
    if (error) throw new Error(friendly(error.message, true));
  },
};
