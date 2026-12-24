import type { NextConfig } from "next";

/**
 * The Content-Security-Policy (WEB-L3). It was sent as Report-Only until
 * 23 Dec 2026; the browser now refuses anything outside it. If something new
 * is refused (a script, a player, another site's API), its console says which
 * line, and so does the site's log (app/api/csp-report): add that one address
 * here. 'unsafe-inline' stays in script-src while the calculator's inline
 * onclick handlers and Next's inline bootstrap scripts are in use, so the
 * policy does not stop a script written into a page: escaping does. What it
 * adds is the list of places a page may load scripts from and send data to.
 * Pictures come from news feeds on any host, so img-src is any https address.
 * frame-ancestors says what X-Frame-Options below says: the calculator drops
 * the site's own pages down over itself in a frame (CalcTopBar.tsx), and no
 * other site may frame any page.
 */
const address = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
/** Empty while no database is set up (src/lib/env.ts): the policy then names no database at all. */
const supabase = /^https?:\/\//.test(address) && !address.includes("YOUR-") ? address.replace(/\/+$/, "") : "";
const dev = process.env.NODE_ENV !== "production";
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  // members' videos on Sync play straight from the storage, through a signed address
  `media-src 'self' blob: ${supabase}`,
  // the GIF search is asked by the visitor's own browser, and only once the site has a key for it (lib/community/klipy.ts)
  `connect-src 'self' ${supabase} ${supabase.replace(/^http/, "ws")} https://nominatim.openstreetmap.org https://maps.googleapis.com${process.env.NEXT_PUBLIC_KLIPY_KEY ? " https://api.klipy.com" : ""}${dev ? " ws:" : ""}`,
  // Turnstile, then the players a link on Sync can open, and nothing else. Such a player loads only once
  // somebody presses play, and its address is built from the ref in link_cards, never from a page's words.
  // youtube-nocookie (YouTube's privacy-enhanced embed) is also Livestream's player and the film trailers'.
  "frame-src 'self' https://challenges.cloudflare.com https://www.youtube-nocookie.com https://platform.twitter.com https://www.instagram.com",
  "frame-ancestors 'self'",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  // what is refused is reported to the site's own log (app/api/csp-report)
  "report-uri /api/csp-report",
  "report-to csp",
].join("; ");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // the phrase database is read from disk by Legion's database route, so it has to ship with that function
  outputFileTracingIncludes: {
    "/api/news/related": ["./src/content/almanac/entries/*.json"],
    "/api/legion/database": ["./public/db.txt"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Old addresses. The original calculator's pages were files ending .html; old emails, bookmarks
  // and search results still point at them, so each one lands on the page that does its job here. A #token in the address
  // survives a redirect (the reset page reads it), and the query string is carried over (?next= on
  // the log-in page). Temporary (307),
  // because browsers keep a permanent redirect even after it is taken out.
  async redirects() {
    return [
      { source: "/news", destination: "/decode", permanent: true },
      { source: "/index.html", destination: "/", permanent: false },
      { source: "/login.html", destination: "/login", permanent: false },
      { source: "/register.html", destination: "/signup", permanent: false },
      { source: "/profile.html", destination: "/profile", permanent: false },
      { source: "/privacy.html", destination: "/privacy", permanent: false },
      { source: "/forgot-password.html", destination: "/forgot-password", permanent: false },
      { source: "/reset-password.html", destination: "/reset-password", permanent: false },
      // the original's calc/ folder page only bounced to the home page
      { source: "/calc", destination: "/", permanent: false },
      { source: "/calc/index.html", destination: "/", permanent: false },
      { source: "/admin.html", destination: "/moderation", permanent: false },
      // the Admin page (the gold bubble in the top bar opens it) lives at /moderation
      { source: "/admin", destination: "/moderation", permanent: false },
      // the store was taken off the site (15 Dec 2026)
      { source: "/store", destination: "/", permanent: false },
      // Cryptography was renamed Cryptogram (15 Dec 2026)
      { source: "/cryptography", destination: "/cryptogram", permanent: false },
      // the Akashic Records are Legacy's main page, and every saved reading is Legacy › Reports (16 Dec 2026); ?tab= carries over
      { source: "/akashic-records", destination: "/legacy", permanent: false },
      { source: "/saved-reports", destination: "/legacy/reports", permanent: false },
      // the Legion page is the Log now, "Log your finds" (16 Dec 2026); the Social pack took the name Legion
      { source: "/legion", destination: "/log", permanent: false },
      // the old log-in page's reset mode is its own page now
      { source: "/login", has: [{ type: "query", key: "mode", value: "reset" }], destination: "/forgot-password", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
          { key: "Content-Security-Policy", value: csp },
          { key: "Reporting-Endpoints", value: 'csp="/api/csp-report"' },
          // HSTS stated here rather than left to the host (PLAT-I1): two years,
          // as Vercel sends by default. Add "; includeSubDomains; preload" once
          // every subdomain of the domain is served over https only.
          { key: "Strict-Transport-Security", value: "max-age=63072000" },
        ],
      },
      // the moving reactions: the same few pictures in every chat, so a browser keeps them for a month
      { source: "/reactions/(.*)", headers: [{ key: "Cache-Control", value: "public, max-age=2592000, stale-while-revalidate=31536000" }] },
    ];
  },
};

export default nextConfig;
