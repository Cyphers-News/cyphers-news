/**
 * Discord pings for new reports (migration 20261217170000_report_pings.sql).
 *
 * Every new report, every picture the upload check holds for review and
 * every member's video that waits to be let up puts one line in
 * public.report_pings and pings /api/cron/report-pings, which posts a short
 * message to the admin's private Discord channel through a webhook link the
 * site's owner sets on the host (DISCORD_REPORTS_WEBHOOK, never in the
 * repository).
 *
 * The message is built only from the fixed words below: no picture, no
 * names, no emails and nothing a member wrote ever goes to Discord. A
 * reported picture is looked at on the Admin page, never copied out (a
 * report that a picture involves a minor must not spread it further).
 *
 * No imports, so the security tests can load it directly.
 */

export type PingRow = { id: number; kind: string; reason: string };

/** What was reported, as the trigger names it. */
const KIND: Record<string, string> = {
  "picture:avatar": "a profile picture",
  "picture:banner": "a header picture",
  "picture:post": "a post photo",
  "held:avatar": "a profile picture",
  "held:banner": "a header picture",
  "held:post": "a post photo",
  // 20261223210000_social_round.sql: a member's video on Sync, until an admin lets it up
  "held:clip": "a video",
  story: "a story",
  "content:post": "an update",
  "content:note": "a note",
  "content:phrase": "a phrase",
  "content:profile": "a profile",
  // 20261223120000_movie_store.sql writes these three with a dash
  "content:movie-tape": "a film on the Movies shelves",
  "content:movie-segment": "a film segment",
  "content:movie-comment": "a film comment",
  "content:comment": "a comment on Sync",
  "content:story-comment": "a comment on a story",
  project: "a Discover project",
  chat: "a chat message",
  forum: "a lodge post",
};

/** Why, with the same words as the report menus (picture-report.ts, content-report.ts, social/api.ts). */
const REASON: Record<string, string> = {
  minor: "Involves a minor",
  sexual: "Nudity or sexual",
  graphic: "Graphic or violent",
  hateful: "Hateful",
  harassment: "Harassment or bullying",
  impersonation: "Pretending to be someone",
  spam: "Spam or scam",
  scam: "A scam or harmful link",
  misinformation: "Presented as fact but false or harmful",
  "not-theirs": "Credited to the wrong person",
  broken: "The link is broken",
  other: "Something else",
};

const SHOWN = 12;

/** The Discord message for a batch of new reports: fixed words only, the most urgent first. */
export function pingMessage(rows: PingRow[], origin: string): string {
  const groups = new Map<string, { kind: string; reason: string; n: number }>();
  for (const r of rows) {
    const key = `${r.kind}|${r.reason}`;
    const g = groups.get(key);
    if (g) g.n++;
    else groups.set(key, { kind: r.kind, reason: r.reason, n: 1 });
  }
  const rank = (g: { kind: string; reason: string }) => (g.reason === "minor" ? 0 : g.kind.startsWith("held:") ? 2 : 1);
  const sorted = [...groups.values()].sort((a, b) => rank(a) - rank(b) || b.n - a.n);

  const lines = sorted.slice(0, SHOWN).map((g) => {
    const what = KIND[g.kind] ?? "something";
    const times = g.n > 1 ? ` ×${g.n}` : "";
    if (g.kind.startsWith("held:")) return `🕓 **Waiting for your OK** · ${what}${times}`;
    const icon = g.reason === "minor" ? "🚨" : "🚩";
    return `${icon} **${REASON[g.reason] ?? REASON.other}** · ${what}${times}`;
  });
  const rest = sorted.slice(SHOWN).reduce((n, g) => n + g.n, 0);
  if (rest) lines.push(`…and ${rest} more`);

  const head = rows.length === 1 ? "New on Cyphers:" : `${rows.length} new on Cyphers:`;
  return [head, ...lines, `Open Admin: ${origin}/moderation`].join("\n");
}

const HOSTS = new Set(["discord.com", "discordapp.com", "canary.discord.com", "ptb.discord.com"]);

/** The webhook link when it is a real Discord webhook address, else null (so a wrong setting can't send anywhere else). */
export function discordWebhook(raw: string | undefined | null): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:" || !HOSTS.has(u.hostname) || u.port || u.username || u.password) return null;
    if (!/^\/api(\/v\d+)?\/webhooks\/\d{5,30}\/[\w-]{20,200}\/?$/.test(u.pathname)) return null;
    u.search = "";
    u.hash = "";
    return u.toString();
  } catch {
    return null;
  }
}

/** The site's own address for the Admin link: NEXT_PUBLIC_SITE_URL when it is a plain https address, else this computer's. */
export function siteOrigin(raw: string | undefined | null): string {
  try {
    const u = new URL(raw ?? "");
    if (u.protocol === "https:" && !u.username && !u.password) return u.origin;
  } catch {
    /* fall through */
  }
  return "http://localhost:3000";
}

/** Posts one message to the webhook. True when Discord took it. Never logs the link. */
export async function postToDiscord(hook: string, content: string, fetcher: typeof fetch = fetch): Promise<boolean> {
  try {
    const res = await fetcher(hook, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ content, username: "Cyphers reports", allowed_mentions: { parse: [] } }),
      redirect: "error",
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) console.error("report-pings: Discord answered", res.status);
    return res.ok;
  } catch (e) {
    console.error("report-pings: Discord could not be reached:", (e as Error)?.name ?? "error");
    return false;
  }
}
