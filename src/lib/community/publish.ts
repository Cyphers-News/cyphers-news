"use client";

import { loadDatabase } from "@/lib/cyphers/database";
import { phrases as api } from "./api";
import type { CypherTagRow } from "./types";

/** The longest phrase a member can publish. */
export const MAX_PHRASE = 500;

/**
 * Publish a phrase to Legion as the member, after the checks Legion's own
 * composer makes: not empty, not too long, not already in the phrase
 * database, not already published by anyone. Resolves to the line to show
 * the member; rejects with the reason it could not. Fires the event the
 * rails reload on, naming the phrase so Just in can light its card. Tags
 * are the further cyphers the member tagged it with, beyond the first.
 */
export async function publishPhrase(userId: string, text: string, cipher: string | null, value: number | null, tags: CypherTagRow[] = []): Promise<string> {
  const phrase = text.trim();
  if (!phrase) throw new Error("Type a phrase first.");
  if (phrase.length > MAX_PHRASE) throw new Error(`Keep it under ${MAX_PHRASE} characters.`);
  const db = await loadDatabase().catch(() => [] as string[]);
  const key = phrase.toLowerCase();
  if (db.some((p) => p.toLowerCase() === key)) throw new Error("That phrase is already in the database.");
  const existing = await api.published(phrase);
  if (existing) throw new Error(existing.user_id === userId ? "You have already published that phrase." : "Someone else has already published that phrase.");
  const kept = await api.publish(userId, phrase, cipher, value, tags);
  window.dispatchEvent(new CustomEvent("cyphers:published", { detail: { phrase } }));
  const lost = tags.length && !kept ? " Its extra cyphers were not kept: the database needs an update for those." : "";
  return `Published “${phrase}”. It is first in the Log's Just in now; reactions from other members put it forward for the database.${lost}`;
}
