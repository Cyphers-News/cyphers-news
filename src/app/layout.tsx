import {PersonalBackground} from "@/components/PersonalMedia";
import "./personal.css";
import type { Metadata } from "next";
import { CURSOR_CSS, CURSOR_MARK } from "@/lib/cursor";
import { PACK_IDS, RENAMED_PACKS } from "@/lib/nav";

export const metadata: Metadata = {
  manifest: "/manifest.json",
  title: { default: "Cyphers", template: "%s · Cyphers" },
  description: "Decode your reality. Discover hidden synchronicities and encode your own.",
  icons: { icon: "/icon.png", apple: "/apple-touch-icon.png" },
};

/* Marked on <html> before the first paint, so each page is drawn in place:
   the rail down the left of the site's pages put away (data-rail="closed":
   see components/nav/rail-store.ts), and the calculator's pop-out list left
   out (html.sidebarOut: see sidebar-store.ts), which the calculator's page
   makes room for. The starterpack that is on (html[data-mode]: see
   mode-store.ts) is marked the same way, so the Spine opens that pack from
   the first paint and the mode word waits until it knows which to show,
   and so is the Spine's group of pages in every pack, folded
   (data-every="closed": see rail-store.ts).
   A page open in the panel over the calculator
   (CalcTopBar.tsx) is marked html.inPanel instead (globals.css drops its own
   chrome), and a link in it to the calculator opens in the whole window, not
   in the panel. */
const PANEL_MARK =
  "try{if(window.self!==window.top){document.documentElement.classList.add('inPanel');" +
  "document.addEventListener('click',function(e){var a=e.target&&e.target.closest?e.target.closest('a[href]'):null;" +
  "if(a&&a.origin===location.origin&&a.pathname==='/')a.target='_top'},true)}}catch(e){}";
const SIDEBAR_MARK =
  CURSOR_MARK +
  PANEL_MARK +
  "try{if(window.self===window.top){var h=document.documentElement;" +
  "if(localStorage.getItem('cyphers:sidebar')==='1')h.classList.add('sidebarOut');" +
  "if(localStorage.getItem('cyphers:rail')==='closed')h.setAttribute('data-rail','closed');" +
  "if(localStorage.getItem('cyphers:every')==='closed')h.setAttribute('data-every','closed');" +
  "if(localStorage.getItem('cyphers:packs')==='closed')h.setAttribute('data-packs','closed');" +
  "if(/\"style\":\"space\"/.test(localStorage.getItem('cyphers.rain.v1')||''))h.setAttribute('data-rain','space');" +
  `var m=localStorage.getItem('cyphers:mode');${Object.entries(RENAMED_PACKS)
    .map(([from, to]) => `if(m==='${from}')m='${to}';`)
    .join("")}if(${PACK_IDS.map((m) => `m==='${m}'`).join("||")})h.setAttribute('data-mode',m)}}catch(e){}`;

/**
 * Bare on purpose: the calculator at / is the original page, with its own
 * stylesheets, fonts and rain, and nothing here may get in its way. Every
 * other page is drawn inside the site layout, which brings the chrome.
 * suppressHydrationWarning: the script above may have marked <html> already.
 */
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SIDEBAR_MARK }} />
        {/* the bigger pointer, when chosen in Settings (lib/cursor.ts): nothing applies without html[data-cursor] */}
        <style dangerouslySetInnerHTML={{ __html: CURSOR_CSS }} />
      </head>
      <body><PersonalBackground>{children}</PersonalBackground></body>
    </html>
  );
}
