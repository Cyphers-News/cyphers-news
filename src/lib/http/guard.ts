import type { NextRequest } from "next/server";

/**
 * Cross-site request forgery checks for routes that change something.
 *
 * Browsers send an Origin header on every cross-site POST, and on same-site
 * fetch and form posts too, so a request whose Origin is another site was
 * started by another site's page and is refused. The site is the address
 * the request was sent to (its Host, as Next's own Server Actions check
 * it, so 127.0.0.1 and a LAN address work in development too) or the
 * configured site URL.
 *
 * Origin "null" is what a form post sends from a page whose referrer policy
 * is no-referrer, and from sandboxed frames and some redirects: it names no
 * site, so Sec-Fetch-Site has to vouch that the request is same-origin.
 * With no Origin at all, Sec-Fetch-Site (sent by current browsers) must not
 * say cross-site; a request with neither header did not come from a browser
 * page, so it is not a forgery (it has to carry the member's cookies itself).
 */
export function fromThisSite(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  const fetchSite = req.headers.get("sec-fetch-site");
  if (origin === "null") return fetchSite === "same-origin";
  if (origin) {
    if (origin === req.nextUrl.origin) return true;
    let host: string;
    try {
      host = new URL(origin).host;
    } catch {
      return false;
    }
    const sentTo = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim() || req.headers.get("host");
    if (sentTo && host === sentTo) return true;
    const site = process.env.NEXT_PUBLIC_SITE_URL;
    if (!site) return false;
    try {
      return origin === new URL(site).origin;
    } catch {
      return false;
    }
  }
  return fetchSite === null || fetchSite === "same-origin" || fetchSite === "none";
}

/** A JSON body can only come cross-site after a CORS preflight, which this site never answers. */
export function sentAsJson(req: NextRequest): boolean {
  return (req.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json");
}

/** Both checks, for JSON routes. */
export function trustedJsonPost(req: NextRequest): boolean {
  return fromThisSite(req) && sentAsJson(req);
}
