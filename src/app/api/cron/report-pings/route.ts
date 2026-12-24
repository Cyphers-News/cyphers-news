import { NextResponse, type NextRequest } from "next/server";
import { supabaseService } from "@/lib/supabase/service";
import { clientKey, withinLimit } from "@/lib/http/rate-limit";
import { discordWebhook, pingMessage, postToDiscord, siteOrigin, type PingRow } from "@/lib/moderation/report-ping";

/**
 * Sends new reports to the admin's Discord (20261217170000_report_pings.sql).
 *
 * The database pings this address (pg_net) whenever a report comes in or
 * a picture is held for review. The ping carries nothing and needs no
 * secret: this route reads the waiting lines itself with the service key,
 * claims them, and posts one short message of fixed words to the webhook
 * set on the host as DISCORD_REPORTS_WEBHOOK. Anyone calling it can at
 * most make a waiting message go out a moment early; nothing they send is
 * used. If Discord does not take the message, the lines are handed back
 * and go with the next ping. The Admin page stays the full list.
 */
export async function POST(req: NextRequest) {
  if (!withinLimit(`report-pings:${clientKey(req)}`, 60, 60_000)) {
    return NextResponse.json({ error: "Slow down." }, { status: 429, headers: { "retry-after": "60" } });
  }
  const hook = discordWebhook(process.env.DISCORD_REPORTS_WEBHOOK);
  // not set up yet: leave the lines waiting, so they go once it is
  if (!hook) return NextResponse.json({ sent: 0 }, { headers: { "cache-control": "no-store" } });
  const service = supabaseService();
  if (!service) return NextResponse.json({ error: "The service key is not set." }, { status: 503 });

  const claimed = await service.rpc("report_pings_claim");
  if (claimed.error) {
    console.error("report-pings claim:", claimed.error.message);
    return NextResponse.json({ error: "The waiting reports could not be read." }, { status: 502 });
  }
  const rows = (claimed.data ?? []) as PingRow[];
  if (!rows.length) return NextResponse.json({ sent: 0 }, { headers: { "cache-control": "no-store" } });

  const ok = await postToDiscord(hook, pingMessage(rows, siteOrigin(process.env.NEXT_PUBLIC_SITE_URL)));
  if (!ok) {
    const back = await service.rpc("report_pings_unclaim", { ids: rows.map((r) => r.id) });
    if (back.error) console.error("report-pings unclaim:", back.error.message);
    return NextResponse.json({ error: "Discord did not take the message." }, { status: 502 });
  }
  console.info("report-pings", JSON.stringify({ sent: rows.length }));
  return NextResponse.json({ sent: rows.length }, { headers: { "cache-control": "no-store" } });
}
