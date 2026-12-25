/** What the calculator's page offers a page open in the panel over it (CalcTopBar.tsx). */
export type CalcPanelHost = {
  draft?: () => string;
  take: (phrases: string[]) => void;
  /** Takes a phrase out of the calculator's own table, and gives back what puts it where it was. */
  forget?: (phrase: string) => (() => void) | null;
  close: () => void;
};

declare global {
  interface Window {
    __cyphersPanel?: CalcPanelHost;
    /** A page in that panel (MemberRuntime.tsx): whether it still has something to save. Asked with true as it is put away, so that nothing waits any longer. */
    cyphersUnsaved?: (leaving?: boolean) => boolean;
    /** The calculator's own tools (Date Calc, Edit ciphers, the Master Decoder), set by its platform.js: true when one was opened. */
    cyphersOpenTool?: (tool: string) => boolean;
  }
}

/**
 * A tool of the calculator's own, whose address is /?open=<tool> (the
 * Master Decoder): opened in place when the calculator is the page you are
 * on, so the press needs no reload. False when it could not be, and the
 * address is then followed as a full page load.
 */
export function openCalcTool(href: string): boolean {
  if (typeof window === "undefined" || window.location.pathname !== "/") return false;
  const tool = new URL(href, window.location.origin).searchParams.get("open");
  return !!tool && typeof window.cyphersOpenTool === "function" && window.cyphersOpenTool(tool) === true;
}

/**
 * The calculator underneath, when this page is open in the panel that drops
 * down over it from the site's bar (CalcTopBar.tsx); null on a page of its
 * own. A page framed by another site cannot be read, so that is null too.
 */
export function calcUnderneath(): CalcPanelHost | null {
  try {
    if (!window.top || window.top === window) return null;
    return window.top.__cyphersPanel ?? null;
  } catch {
    return null;
  }
}

/** A full load of the calculator's page: in the whole window when this page is open in the panel over it. */
export function goToCalculator(url = "/") {
  let w: Window = window;
  try {
    if (calcUnderneath() && window.top) w = window.top;
  } catch {
    // not ours to move: this frame alone
  }
  // the calculator is a page of its own: a full load
  w.location.assign(url);
}

/**
 * The calculator at / is the original page, with its own scripts, so it is
 * reached by a full page load rather than a client-side navigation. A phrase
 * handed over goes in the address; the calculator puts it in the box and the
 * table as it starts. From the panel over the calculator the phrase goes
 * straight into the calculator underneath and the panel goes away.
 */
export function openInCalculator(phrase?: string) {
  const p = phrase?.trim();
  const host = calcUnderneath();
  if (host) return host.take(p ? [p] : []);
  goToCalculator(p ? `/?phrase=${encodeURIComponent(p)}` : "/");
}

/** Where several phrases wait for the calculator (public/calc/platform.js reads and clears it). */
const HANDOFF = "cyphers.calc.handoff";

/**
 * Several phrases at once (the Index's picks): each goes into the table in
 * turn, the last stays in the box. They travel in this tab's sessionStorage,
 * not the address: the calculator takes only one phrase from an address, so
 * a link from anywhere else cannot fill a member's history (which syncs).
 */
export function openManyInCalculator(phrases: string[]) {
  const ps = [...new Set(phrases.map((p) => p.trim()).filter(Boolean))].slice(0, 50);
  const host = calcUnderneath();
  if (host) return host.take(ps);
  if (ps.length <= 1) return openInCalculator(ps[0]);
  try {
    sessionStorage.setItem(HANDOFF, JSON.stringify({ at: Date.now(), phrases: ps }));
  } catch {
    return openInCalculator(ps[0]);
  }
  // a full load on purpose: the calculator is the original page with its own scripts (see above)
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign("/?handoff=1");
}
