import { supabaseBrowser } from "@/lib/supabase/client";
import { chat, forum, groups } from "@/lib/community/api";
import { CYPHER_BY_NAME, type NumberMode } from "@/lib/cyphers/engine";

/**
 * Share cards: a calculator match or a Log entry sent into a chat, a group
 * chat or a lodge, shown there as a card
 * (supabase/migrations/20261217150000_share_cards.sql).
 *
 * The database keeps the card beside an ordinary message whose body is the
 * card's short text, so the calculator's own chat tabs and ciphers.news
 * show that text. Until the migration is run, a card goes as that text
 * alone, through the usual send, and shows as a plain message.
 */

export type MatchCard = { kind: "match"; cipher: string; mode: NumberMode; value: number; phrases: string[] };
export type LogCard = {
  kind: "log";
  entry: "clock" | "number" | "date" | "phrase" | "dream" | "note";
  what: string;
  n?: number | null;
  at: string;
  where?: string | null;
  note?: string | null;
};
export type ShareCard = MatchCard | LogCard;

export type Dest = "chat" | "group" | "lodge";

/** The same limits the database checks (share_card_clean). */
export const LIMITS = { cipher: 60, phrase: 80, phrases: 8, what: 200, where: 120, note: 280 } as const;

const ENTRY_WORD: Record<LogCard["entry"], string> = { clock: "Clock", number: "Number", date: "Date", phrase: "Phrase", dream: "Dream", note: "Note" };
export const entryWord = (e: LogCard["entry"]) => ENTRY_WORD[e] ?? "Note";

const oneLine = (s: string) => s.replace(/[\s\p{Cc}]+/gu, " ").trim();

/** A card made tidy the way the database makes it, or null when it would be refused. */
export function tidyCard(c: ShareCard): ShareCard | null {
  if (c.kind === "match") {
    const cipher = oneLine(c.cipher);
    const phrases = c.phrases.map(oneLine).filter(Boolean).slice(0, LIMITS.phrases);
    if (!cipher || cipher.length > LIMITS.cipher || !phrases.length || phrases.some((p) => p.length > LIMITS.phrase)) return null;
    if (!Number.isInteger(c.value) || c.value < 0 || c.value > 999_999_999) return null;
    return { kind: "match", cipher, mode: c.mode, value: c.value, phrases };
  }
  const what = oneLine(c.what);
  if (!what || what.length > LIMITS.what || !/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(c.at)) return null;
  const where = c.where ? oneLine(c.where).slice(0, LIMITS.where) || null : null;
  const note = c.note ? oneLine(c.note).slice(0, LIMITS.note) || null : null;
  const n = c.n !== null && c.n !== undefined && Number.isInteger(c.n) && c.n >= 0 && c.n <= 9_999_999_999 ? c.n : null;
  return { kind: "log", entry: c.entry, what, n, at: c.at, where, note };
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The date as the card and its short text show it (as the database writes it): Wed 16 Dec 2026 23:11. */
export function cardWhen(at: string): string {
  const [y, m, d] = at.slice(0, 10).split("-").map(Number);
  const words = `${DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d} ${MONTHS[m - 1]} ${y}`;
  return at.length === 16 ? `${words} ${at.slice(11, 16)}` : words;
}

/** The short text, as the database writes it (share_card_text): used only when cards are not switched on yet. */
export function cardText(c: ShareCard): string {
  let s =
    c.kind === "match"
      ? `Match · ${c.value} in ${c.cipher}: ${c.phrases.map((p) => `"${p}"`).join(" = ")}`
      : `From my Log · ${entryWord(c.entry)}: ${c.what} · ${cardWhen(c.at)}${c.where ? ` · ${c.where}` : ""}${c.note ? `\n${c.note}` : ""}`;
  s = s.replace(/@/g, "＠");
  return s.length > 480 ? `${s.slice(0, 479)}…` : s;
}

/**
 * What a match card's numbers come to here, worked out again with the
 * site's own ciphers: the database cannot, so a card's number is never
 * taken on trust. "unknown" for a cipher the site does not have (a custom
 * one), whose number is shown as sent.
 */
export function checkMatch(c: MatchCard): { status: "ok" | "off" | "unknown"; values: (number | null)[] } {
  const cy = CYPHER_BY_NAME.get(c.cipher);
  if (!cy) return { status: "unknown", values: c.phrases.map(() => null) };
  const values = c.phrases.map((p) => cy.value(p, c.mode));
  return { status: values.every((v) => v === c.value) ? "ok" : "off", values };
}

export function cipherColour(name: string): string | null {
  return CYPHER_BY_NAME.get(name)?.colour ?? null;
}

const missing = (e: { code?: string; message?: string } | null) => !!e && /PGRST202|PGRST205|42P01|42883|could not find|does not exist/i.test(`${e.code ?? ""} ${e.message ?? ""}`);

/**
 * Send a card. Answers the new message's id, and asText when cards are not
 * switched on yet and it went as a plain message. A refusal by the chat
 * rules, or anything else that stops it, is thrown with words fit to show.
 */
export async function sendCard(dest: Dest, target: string, card: ShareCard): Promise<{ id: string | null; asText: boolean }> {
  const tidy = tidyCard(card);
  if (!tidy) throw new Error("That card is too long to send.");
  const { data, error } = await supabaseBrowser().rpc("share_card_send", { dest, target, card: tidy });
  if (!error) {
    const row = (data as { made_id: string | null; refused: string | null }[] | null)?.[0];
    if (row?.refused) throw new Error(row.refused);
    return { id: row?.made_id ?? null, asText: false };
  }
  if (!missing(error)) throw new Error(/not signed in|jwt|not authenticated/i.test(error.message) ? "Log in to send cards." : error.message || "That did not send. Try again.");
  const body = cardText(tidy);
  if (dest === "chat") return { id: (await chat.send(target, body))?.[0]?.id ?? null, asText: true };
  if (dest === "group") return { id: (await groups.send(target, body))?.[0]?.id ?? null, asText: true };
  return { id: (await forum.post(target, body))?.[0]?.id ?? null, asText: true };
}

/** Messages that may carry a card: a card's message always starts with its short text, so others need no look-up. */
export function mayCarryCard(rows: { id: string; body: string | null }[]): string[] {
  return rows.filter((r) => r.body?.startsWith("Match · ") || r.body?.startsWith("From my Log · ")).map((r) => r.id);
}

/**
 * The cards on a page of messages, by message id: chat and group messages,
 * or lodge posts. Empty when cards are not switched on yet, or on any error
 * (the messages then show their short text).
 */
export async function cardsFor(where: "messages" | "lodge", ids: string[]): Promise<Record<string, ShareCard>> {
  if (!ids.length) return {};
  const col = where === "lodge" ? "forum_message_id" : "message_id";
  const { data, error } = await supabaseBrowser().from("share_cards").select(`${col}, card`).in(col, ids.slice(0, 300));
  if (error || !data) return {};
  const out: Record<string, ShareCard> = {};
  for (const row of data as Record<string, unknown>[]) {
    const id = row[col];
    const card = row.card as ShareCard | null;
    if (typeof id === "string" && card && (card.kind === "match" || card.kind === "log")) out[id] = card;
  }
  return out;
}

/** Where the chat page opens on a destination. */
export function destHref(dest: Dest, target: string): string {
  const key = dest === "chat" ? "with" : dest === "group" ? "group" : "lodge";
  return `/chat?${key}=${encodeURIComponent(target)}`;
}
