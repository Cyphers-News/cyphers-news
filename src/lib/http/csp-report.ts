/*
 * Reading Content-Security-Policy violation reports (app/api/csp-report):
 * the old report-uri shape ({"csp-report": {...}}) and the Reporting API's
 * ([{type, body: {...}}]). Keeps only the directive, the blocked origin and
 * the page's path, never a full address, which could carry a token.
 */

export type Violation = { directive: string; blocked: string; page: string };

function originOf(v: unknown): string {
  if (typeof v !== "string" || !v) return "";
  if (/^(inline|eval|self|data|blob|wasm-eval|trusted-types-sink)$/.test(v)) return v;
  try {
    return new URL(v).origin;
  } catch {
    return v.slice(0, 40);
  }
}

function pathOf(v: unknown): string {
  if (typeof v !== "string") return "";
  try {
    return new URL(v).pathname.slice(0, 120);
  } catch {
    return "";
  }
}

export function readCspReport(body: unknown): Violation[] {
  const out: Violation[] = [];
  const one = (r: Record<string, unknown>) =>
    out.push({
      directive: String(r["effective-directive"] ?? r["violated-directive"] ?? r.effectiveDirective ?? "").slice(0, 60),
      blocked: originOf(r["blocked-uri"] ?? r.blockedURL),
      page: pathOf(r["document-uri"] ?? r.documentURL),
    });
  if (Array.isArray(body)) {
    for (const item of body.slice(0, 20)) {
      const b = (item as { body?: unknown })?.body;
      if (b && typeof b === "object") one(b as Record<string, unknown>);
    }
  } else if (body && typeof body === "object" && "csp-report" in body) {
    const r = (body as { "csp-report"?: unknown })["csp-report"];
    if (r && typeof r === "object") one(r as Record<string, unknown>);
  }
  return out;
}
