"use client";

import { supabaseBrowser } from "@/lib/supabase/client";
import { countColumns, members, talliesFor } from "@/lib/community/api";
import { shrinkImage } from "@/lib/community/image";
import type { PhraseRow, ReactionTally } from "@/lib/community/types";
import { uploadPicture } from "@/lib/uploads/client";

/*
 * The profile page's extras: a banner picture, a featured phrase and the
 * pinned phrases. They are three columns on the member's own profiles row
 * (supabase/migrations/20261213150000_profile_banner_and_pins.sql), read by
 * other members through member_profile_extras, which keeps member_profile's
 * rules. The banner file lives in the avatars bucket, under the member's own
 * folder, in a banner/ subfolder the avatar housekeeping leaves alone.
 */

/** A link the member shows on their page: a label and an https address. */
export type ProfileLink = { label: string; url: string };
export type ProfileExtras = { banner_url: string | null; featured_phrase: string | null; pinned_phrases: string[]; links: ProfileLink[] };

/** The site shows up to six pins; the database's check constraint says the same. */
export const MAX_PINS = 6;
/** Up to eight links; the database's check says the same. */
export const MAX_LINKS = 8;
export const EMPTY_EXTRAS: ProfileExtras = { banner_url: null, featured_phrase: null, pinned_phrases: [], links: [] };

/** Why a link cannot be saved, or null when it can. */
export function linkProblem(l: ProfileLink): string | null {
  if (!l.label.trim()) return "Give the link a name.";
  if (l.label.length > 40) return "Keep the name under 40 characters.";
  if (l.url.length > 200) return "That address is too long.";
  try {
    const u = new URL(l.url);
    if (u.protocol !== "https:" || !u.hostname.includes(".")) return "Addresses start with https://";
  } catch {
    return "Addresses start with https://";
  }
  return null;
}

function cleanLinks(raw: unknown): ProfileLink[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((l): l is ProfileLink => !!l && typeof l === "object" && typeof (l as ProfileLink).label === "string" && typeof (l as ProfileLink).url === "string")
    .map((l) => ({ label: l.label.trim(), url: l.url.trim() }))
    .filter((l) => !linkProblem(l))
    .slice(0, MAX_LINKS);
}

const COLUMNS = "banner_url, featured_phrase, pinned_phrases";
const BUCKET = "avatars";

type Sub = { id: string; user_id: string; phrase: string; cipher: string | null; value: number | null; created_at: string };
export type Who = { name: string; avatar: string | null };

/** True when the database has not had the migration yet: the columns or the function are not there. */
export function schemaMissing(message: string): boolean {
  return /does not exist|schema cache|not available right now/i.test(message);
}

function normalise(row: Partial<ProfileExtras> | null | undefined): ProfileExtras {
  return {
    banner_url: row?.banner_url ?? null,
    featured_phrase: row?.featured_phrase ?? null,
    pinned_phrases: Array.isArray(row?.pinned_phrases) ? row.pinned_phrases.filter((x): x is string => typeof x === "string") : [],
    links: cleanLinks(row?.links),
  };
}

function toRow(r: Sub, t: ReactionTally | undefined, who: Who | undefined, rank: number): PhraseRow {
  return {
    submission_id: r.id,
    phrase: r.phrase,
    cipher: r.cipher,
    value: r.value,
    user_id: r.user_id,
    contributor_name: who?.name,
    contributor_avatar: who?.avatar ?? null,
    created_at: r.created_at,
    published_at: r.created_at,
    ...countColumns(t),
    rank,
  };
}

/** The reactions on some phrases, by id, every kind; a phrase with none has no entry. A failure here leaves the phrases unreacted rather than missing. */
const countsFor = (ids: string[]) => talliesFor(ids).catch(() => new Map<string, ReactionTally>());

/** Who published these: through member_profile, so a private member stays "A member". */
export async function namesFor(userIds: string[]): Promise<Map<string, Who>> {
  const who = new Map<string, Who>();
  await Promise.all(
    [...new Set(userIds)].map(async (uid) => {
      const m = await members.profile(uid).catch(() => null);
      who.set(uid, { name: m?.display_name ?? "A member", avatar: m?.avatar ?? null });
    }),
  );
  return who;
}

async function tidyBanners(userId: string, keep: string | null) {
  try {
    const sb = supabaseBrowser();
    const { data } = await sb.storage.from(BUCKET).list(`${userId}/banner`, { limit: 100 });
    const doomed = ((data ?? []) as { name: string }[]).map((f) => `${userId}/banner/${f.name}`).filter((path) => path !== keep);
    if (doomed.length) await sb.storage.from(BUCKET).remove(doomed);
  } catch {
    // housekeeping only
  }
}

export const extras = {
  /** The member's own extras. Throws the database's message when the columns are not there yet. */
  async loadOwn(userId: string): Promise<ProfileExtras> {
    const { data, error } = await supabaseBrowser().from("profiles").select(COLUMNS).eq("id", userId).maybeSingle();
    if (error) throw new Error(error.message);
    // links came later (20261213190000_posts_and_links.sql): read apart, so the rest of the page stands until that runs
    const { data: more } = await supabaseBrowser().from("profiles").select("links").eq("id", userId).maybeSingle();
    return normalise({ ...(data as Partial<ProfileExtras> | null), links: (more as { links?: unknown } | null)?.links as ProfileLink[] | undefined });
  },

  async save(userId: string, fields: Partial<ProfileExtras>) {
    const { error } = await supabaseBrowser().from("profiles").update(fields).eq("id", userId);
    if (error) throw new Error(error.message);
  },

  /** Another member's extras, or null when you may not see them (or the function is not there yet). */
  async ofMember(id: string): Promise<ProfileExtras | null> {
    const { data, error } = await supabaseBrowser().rpc("member_profile_extras", { target: id });
    if (error) {
      if (schemaMissing(error.message)) return null;
      throw new Error(error.message);
    }
    const row = (data as Partial<ProfileExtras>[] | null)?.[0];
    return row ? normalise(row) : null;
  },

  /** Shrink the picture, put it under the member's banner folder, point the profile at it, drop the old ones. */
  async uploadBanner(userId: string, file: File): Promise<string> {
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) throw new Error("Use a PNG, JPEG, WebP or GIF.");
    const { blob } = await shrinkImage(file, 1600);
    const sb = supabaseBrowser();
    // checked, cleaned and moderated on the server before it is stored
    const { url, path } = await uploadPicture("banner", blob);
    try {
      await extras.save(userId, { banner_url: url });
    } catch (e) {
      void sb.storage.from(BUCKET).remove([path]);
      throw e;
    }
    void tidyBanners(userId, path);
    return url;
  },

  async removeBanner(userId: string) {
    await extras.save(userId, { banner_url: null });
    void tidyBanners(userId, null);
  },

  /** The rows behind some submission ids, in that order, with reactions and who published them. Withdrawn ones are left out. */
  async rows(ids: string[]): Promise<PhraseRow[]> {
    if (!ids.length) return [];
    const { data, error } = await supabaseBrowser().from("phrase_submissions").select("id, user_id, phrase, cipher, value, created_at").in("id", ids);
    if (error) throw new Error(error.message);
    const base = (data ?? []) as Sub[];
    const [counts, who] = await Promise.all([countsFor(base.map((b) => b.id)), namesFor(base.map((b) => b.user_id))]);
    const order = new Map(ids.map((id, i) => [id, i]));
    return base.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0)).map((r, i) => toRow(r, counts.get(r.id), who.get(r.user_id), i + 1));
  },

  /**
   * Published phrases matching what a member typed, newest first: every word
   * must be in the text (case ignored) and a whole number is a value. For the
   * picker, so no names: the pinned card looks those up for the few it shows.
   */
  async search(text: string, limit = 30): Promise<PhraseRow[]> {
    const tokens = text.trim().split(/\s+/).filter(Boolean);
    if (!tokens.length) return [];
    let q = supabaseBrowser().from("phrase_submissions").select("id, user_id, phrase, cipher, value, created_at");
    for (const t of tokens) {
      if (/^\d+$/.test(t)) q = q.eq("value", Number(t));
      else q = q.ilike("phrase", `%${t.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
    }
    const { data, error } = await q.order("created_at", { ascending: false }).limit(limit);
    if (error) throw new Error(error.message);
    const base = (data ?? []) as Sub[];
    const counts = await countsFor(base.map((b) => b.id));
    return base.map((r, i) => toRow(r, counts.get(r.id), undefined, i + 1));
  },
};
