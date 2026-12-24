import { NextResponse, type NextRequest } from "next/server";
import { siteOrigin } from "@/lib/moderation/report-ping";
import { supabaseServer } from "@/lib/supabase/server";
import { trustedJsonPost } from "@/lib/http/guard";
import { verifiedEntries } from "@/lib/moderation/phrase-export";
import { APPROVED_SHOWN } from "@/app/(site)/moderation/limits";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PHRASE_DECISIONS = ["approved", "rejected", "pending"] as const;
type PhraseDecision = (typeof PHRASE_DECISIONS)[number];
const REPORT_STATUSES = ["reviewing", "actioned", "dismissed", "open"] as const;
type ReportStatus = (typeof REPORT_STATUSES)[number];

/**
 * An admin's decision on the Admin page (/moderation), for the phrase
 * database queue and member reports. JSON body, one of:
 *   { what: "phrase", id, decision: "approved" | "rejected" | "pending", text? }
 *   { what: "exported", ids: [...] }   marks up to APPROVED_SHOWN (100) approved phrases exported
 *   { what: "report", id, status: "reviewing" | "actioned" | "dismissed" | "open", note? }
 *
 * Every decision is the database's: admin_phrase_decide and
 * admin_report_status run as the admin, so admin_require() checks them and
 * admin_log() records them. This route only checks the request came from
 * this site as JSON and from an admin, and shapes the input. Nothing here
 * reads or returns an email.
 */
export async function POST(req: NextRequest) {
  if (!trustedJsonPost(req)) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const supabase = await supabaseServer();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims.sub) return NextResponse.json({ error: "Log in first." }, { status: 401 });
  const { data: admin } = await supabase.rpc("is_admin");
  if (admin !== true) return NextResponse.json({ error: "Admins only." }, { status: 403 });

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const what = body?.what;

  if (what === "phrase") {
    const id = typeof body?.id === "string" && UUID.test(body.id) ? body.id : null;
    const decision = PHRASE_DECISIONS.includes(body?.decision as PhraseDecision) ? (body?.decision as PhraseDecision) : null;
    const raw = typeof body?.text === "string" ? body.text.trim() : "";
    if (!id || !decision) return NextResponse.json({ error: "Bad request." }, { status: 400 });
    if (raw.length > 500) return NextResponse.json({ error: "The phrase can be 500 characters at most." }, { status: 400 });
    const { data, error } = await supabase.rpc("admin_phrase_decide", { target: id, decision, edited_text: raw || null });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ status: data });
  }

  if (what === "exported") {
    const ids = Array.isArray(body?.ids) ? body.ids.filter((x): x is string => typeof x === "string" && UUID.test(x)) : [];
    if (!ids.length || ids.length > APPROVED_SHOWN || ids.length !== (body?.ids as unknown[]).length)
      return NextResponse.json({ error: "Bad request." }, { status: 400 });
    const current = await supabase.rpc("admin_phrase_queue", { status_filter: "approved", sort: "recent", lim: APPROVED_SHOWN });
    if (current.error) return NextResponse.json({ error: "Could not load approvals. Nothing was cleared." }, { status: 503 });
    type Snapshot = { id: string; phrase: string; final_text: string | null };
    const wanted = new Set(ids);
    const rows = (current.data as Snapshot[])
      .filter((r) => wanted.has(r.id))
      .map(({ id, phrase, final_text }) => ({ id, phrase, final_text }));
    if (rows.length !== ids.length)
      return NextResponse.json({ error: "This batch changed. Check the refreshed list and try again." }, { status: 409 });
    let matches: Snapshot[];
    try {
      const live = await fetch(`${siteOrigin(process.env.NEXT_PUBLIC_SITE_URL)}/db.txt`, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12000) });
      if (!live.ok) throw Error();
      matches = verifiedEntries(rows, await live.text());
    } catch {
      return NextResponse.json({ error: "Could not verify the live database. Nothing was cleared." }, { status: 503 });
    }
    if (!matches.length) return NextResponse.json({ done: 0, ids: [] });
    const { error } = await supabase.rpc("admin_finish_export", { batch: matches });
    if (error) return NextResponse.json({ error: error.message }, { status: 409 });
    const { data: progress } = await supabase.rpc("admin_export_progress");
    return NextResponse.json({ done: matches.length, ids: matches.map((r) => r.id), remaining: progress?.remaining });
  }

  if (what === "report") {
    const id = typeof body?.id === "string" && UUID.test(body.id) ? body.id : null;
    const status = REPORT_STATUSES.includes(body?.status as ReportStatus) ? (body?.status as ReportStatus) : null;
    const note = typeof body?.note === "string" ? body.note.trim().slice(0, 500) : "";
    if (!id || !status) return NextResponse.json({ error: "Bad request." }, { status: 400 });
    const { data, error } = await supabase.rpc("admin_report_status", { report: id, new_status: status, note: note || null });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ status: data });
  }

  return NextResponse.json({ error: "Bad request." }, { status: 400 });
}
