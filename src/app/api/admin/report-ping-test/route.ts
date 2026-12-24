import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { trustedJsonPost } from "@/lib/http/guard";
import { withinLimit } from "@/lib/http/rate-limit";
import { discordWebhook, postToDiscord, siteOrigin } from "@/lib/moderation/report-ping";

/**
 * Admins only: send one test message to the report pings' Discord channel,
 * so the webhook can be checked without a real report. Sends fixed words;
 * reads nothing from the request but who is asking.
 */
export async function POST(req: NextRequest) {
  if (!trustedJsonPost(req)) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const supabase = await supabaseServer();
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims.sub;
  if (!uid) return NextResponse.json({ error: "Log in first." }, { status: 401 });
  const { data: admin } = await supabase.rpc("is_admin");
  if (admin !== true) return NextResponse.json({ error: "Admins only." }, { status: 403 });
  if (!withinLimit(`report-ping-test:${uid}`, 5, 600_000)) return NextResponse.json({ error: "That's a few tests already. Try again in a few minutes." }, { status: 429 });

  const hook = discordWebhook(process.env.DISCORD_REPORTS_WEBHOOK);
  if (!hook) {
    return NextResponse.json(
      { error: "No Discord link is set yet. Add DISCORD_REPORTS_WEBHOOK on Vercel (a Discord webhook link), then redeploy." },
      { status: 409 },
    );
  }
  const ok = await postToDiscord(hook, `✅ Test ping from the Cyphers Admin page. New reports will show up here.\nOpen Admin: ${siteOrigin(process.env.NEXT_PUBLIC_SITE_URL)}/moderation`);
  if (!ok) return NextResponse.json({ error: "Discord did not take the message. Check the webhook link is current." }, { status: 502 });
  return NextResponse.json({ sent: true });
}
