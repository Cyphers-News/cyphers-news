import { NextResponse, type NextRequest } from "next/server";
import { clientKey, withinLimit } from "@/lib/http/rate-limit";
import { readCspReport } from "@/lib/http/csp-report";

/**
 * Where browsers send Content-Security-Policy violation reports,
 * so what the policy stops can be seen in the host's logs. Accepts
 * the old report-uri shape (application/csp-report) and the Reporting API's
 * (application/reports+json).
 *
 * Logs only the directive, the blocked origin and the page's path: never a
 * full address, which could carry a token. Small bodies only, 20 reports a
 * minute per address; always answers 204.
 */
const MAX_BYTES = 16 * 1024;

export async function POST(req: NextRequest) {
  const quiet = new NextResponse(null, { status: 204 });
  if (Number(req.headers.get("content-length") ?? "0") > MAX_BYTES) return quiet;
  if (!withinLimit(`csp:${clientKey(req)}`, 20, 60_000)) return quiet;
  const text = await req.text().catch(() => "");
  if (!text || text.length > MAX_BYTES) return quiet;
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    return quiet;
  }
  for (const v of readCspReport(parsed)) console.warn("csp violation", JSON.stringify(v));
  return quiet;
}
