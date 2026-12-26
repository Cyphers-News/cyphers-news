"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { CalcPanelHost } from "@/lib/calculator";
import { CalcAccount, useCalcAuth, useCalcMember } from "./CalcAccount";
import { useSession } from "./session-store";
import { badges } from "./community/badges-store";
import { toggleSidebar, useSidebar } from "./sidebar-store";
import { TopBar } from "./TopBar";

declare global {
  interface Window {
    /** The calculator's own (public/calc/platform.js): phrases into the box and the table, as a hand-off does. */
    cyphersTakePhrases?: (phrases: string[]) => void;
    /** The calculator's own (public/calc/calc.js): a phrase out of its table, and what puts it back. */
    historyTakeOut?: (phrase: string) => (() => void) | null;
    /** The calculator's own (public/auth/history-sync.js): what was changed in its table goes to the account at once. */
    histSyncLeave?: () => void;
    /** And this makes sure of it, and looks what the account has. */
    histSyncFlush?: () => Promise<unknown>;
  }
}

/** A page of the site dropped down over the calculator; `n` tells one opening of it from the next. */
type Shown = { href: string; label: string; n: number };
/** The longest a page that was put away is kept for what it still has to save. */
const SAVING_MS = 10_000;

/** How long the pointer rests on the top edge before the bar comes down, so one passing on its way to the calculator's row does not pull it over the row. */
const REST_MS = 160;
/** How long the bar stays once the pointer has left it, so a short slip off its edge does not put it away. */
const LINGER_MS = 380;
/** On arrival the bar is down; this long with nothing touching it and it goes up, to wait for the pointer like any other time. */
const ARRIVAL_MS = 3_000;
/** After a pick shuts a list from under the pointer, this long for the pointer to come back up to the bar (see `picked`). */
const PICK_WAIT_MS = 10_000;
/**
 * The calculator's own things just under the bar: its row of tabs (and the
 * menus they drop), the corner icons, their menus, and the Spine's arrow
 * with the Spine it pops out. The bar pushes them down, so while the pointer
 * is on one of them, or a corner menu is open, the bar stays down: going up
 * would pull them out from under the pointer. A press on one of them does
 * not put the bar away either.
 */
const UNDER_BAR = "#calcOptionsPanel, .cornerPanel, #focusOptionsPanel, .focusOptionsBtn, .histSelectModeBtn, .focusModeBtn, .shareResultBtn, #spineArrow, #the-spine";
const UNDER_BAR_IN_USE = `${UNDER_BAR.split(", ").map((s) => `${s}:hover`).join(", ")}, .cornerPanelOpen`;

/**
 * The site's top bar on the calculator's page. The calculator keeps its own
 * row of tabs; the site's bar, with the packs and their pages, the bubble
 * and the bell, the rain and the account, waits above the top edge and
 * comes down when the pointer rests on that edge, pushing the calculator
 * down by its height as the Spine pushes it aside (platform.css), so the
 * calculator's row stays in sight under it. It goes back up once the pointer
 * has left it, unless one of its panels is open, a field in it is in use (a
 * slider, the colour picker's dialog) or the pointer is on the calculator's
 * row or corner icons just under it (UNDER_BAR). On a touch screen, which
 * has no hover, a small tab on the top edge brings it down and puts it away;
 * from the keyboard that tab is the first stop on the page. Escape, or a
 * press on the calculator below its row, puts it away.
 *
 * When the page opens the bar is already down, so a visitor sees it. It stays
 * until nothing has touched it (pointer over it, a tap or the keyboard in it)
 * for three seconds, then goes up; from then on it comes down only as above.
 *
 * A pick from a list in the bar (a starterpack from the ▾ list) shuts the
 * list, which takes it from under the pointer: the pointer has not left, the
 * list has. So the bar then waits ten seconds (PICK_WAIT_MS), for the pointer to
 * come back up to the new pack's pages; back on the bar, the usual rules hold.
 *
 * The page runs one sign-in, the calculator's: the bar's counts and account
 * come from the calculator (platform.js), not from the site's own session.
 * Until that sign-in says a member is here, the bar keeps the logo,
 * the rain and Log in, with a line asking the visitor to log in where the
 * realms and the icons would be.
 *
 * For a member, a page picked from a realm in the bar (News, Legion, Feed
 * and the rest) drops
 * down over the calculator in a panel under the bar, instead of leaving it:
 * pressing the same page again puts it away, back to the calculator as it
 * was; pressing another page shows that one instead. The page is the site's
 * own, in a frame (so the calculator's styles and the site's never meet),
 * drawn without its own bar (html.inPanel, globals.css). A phrase it sends to
 * the calculator goes straight into the box and the table underneath, and
 * the panel goes away. While a page is down the bar stays down.
 */
export function CalcTopBar({ className }: { className: string }) {
  // down from the start: the arrival (see ARRIVAL_MS)
  const [open, setOpen] = useState(true);
  const [shown, setShown] = useState<Shown | null>(null);
  // pages put away that still have something to save (see `swap`)
  const [going, setGoing] = useState<Shown[]>([]);
  const front = useRef<Shown | null>(null);
  const openings = useRef(0);
  // a visitor who is not signed in gets the bar with a line asking them to log in in place of the members' buttons
  // (a member is known from the last visit until the sign-in settles: useCalcMember)
  const guest = !useCalcMember();
  const { userId } = useSession();
  useEffect(() => {
    if (!userId || guest) return;
    badges.start(userId);
    return () => badges.stop();
  }, [userId, guest]);
  // The shortcut waits for sign-in even when the bar remembers a previous visit.
  const canReview = useCalcAuth()?.signedIn === true;
  // a page dropped down keeps the bar down with it; signing out puts the page away
  const page = guest ? null : shown;
  const frames = guest ? [] : [...going, ...(shown ? [shown] : [])];
  const down = open || page !== null;
  const box = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const over = useRef(false);
  // still in the arrival's three seconds: leaving the bar then waits ARRIVAL_MS, not LINGER_MS
  const arriving = useRef(true);
  // a pick just shut a list from under the pointer: the next leave waits PICK_WAIT_MS
  const picked = useRef(false);

  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  const later = (ms: number, fn: () => void) => {
    cancel();
    timer.current = setTimeout(fn, ms);
  };
  // a panel open in the bar, a page dropped down, or a field in it in use, keeps it down
  const held = () => {
    const el = box.current;
    if (!el) return false;
    if (el.querySelector("div[data-panel], .calcPagePanel:not([hidden])")) return true;
    const a = document.activeElement;
    return a instanceof HTMLElement && el.contains(a) && (a.tagName === "INPUT" || a.matches(":focus-visible"));
  };

  // up it goes, unless the pointer is on it or something in it holds it (both say when they let go); the arrival is over either way.
  // While the pointer is on the calculator's row or corner icons under it, it looks again a moment later.
  const goUp = () => {
    arriving.current = false;
    picked.current = false;
    if (over.current || held()) return;
    if (document.querySelector(UNDER_BAR_IN_USE)) later(LINGER_MS, goUp);
    else setOpen(false);
  };
  const leave = () => later(picked.current ? PICK_WAIT_MS : arriving.current ? ARRIVAL_MS : LINGER_MS, goUp);

  /*
   * Another page in the panel, or none. A frame that is taken away takes its
   * requests with it, and a press made just before that was lost (a phrase
   * taken out was back at the next visit). So a page that still has something
   * to save stays, out of sight, until it has.
   */
  const swap = (next: Omit<Shown, "n"> | null) => {
    const old = front.current;
    const inside = old && box.current?.querySelector<HTMLIFrameElement>(`iframe[data-n="${old.n}"]`)?.contentWindow;
    front.current = next && { ...next, n: ++openings.current };
    setShown(front.current);
    const unsaved = (leaving?: boolean) => {
      try {
        return inside?.cyphersUnsaved?.(leaving) === true;
      } catch {
        return false; // a page of another site by now
      }
    };
    if (!old || !unsaved(true)) return;
    setGoing((g) => [...g, old]);
    const until = Date.now() + SAVING_MS;
    const look = setInterval(() => {
      if (unsaved() && Date.now() < until) return;
      clearInterval(look);
      setGoing((g) => g.filter((x) => x !== old));
    }, 200);
  };

  // Keep the calculator mounted. Only the panel route belongs in browser
  // history, never the phrase, workspace or any member data.
  const navigatePanel = (next: Omit<Shown, "n"> | null) => {
    if (next) {
      // a phrase entered a moment ago leaves for the account before a page that shows it asks for the list
      window.histSyncLeave?.();
      void window.histSyncFlush?.();
      window.history.pushState({ calcPanel: next.label }, "", next.href);
    } else if (window.history.state?.calcPanel) {
      window.history.pushState(null, "", "/");
    }
    swap(next);
  };

  // the same, for the effects below
  const swapNow = useEffectEvent(swap);
  const navigateNow = useEffectEvent(navigatePanel);

  useEffect(() => {
    const restorePanel = (event: PopStateEvent) => {
      const label = event.state?.calcPanel;
      const { pathname, search, hash } = window.location;
      if (typeof label === "string" && pathname !== "/" && !pathname.startsWith("//")) {
        setOpen(true);
        swapNow({ href: pathname + search + hash, label });
      } else {
        swapNow(null);
      }
    };
    window.addEventListener("popstate", restorePanel);
    return () => window.removeEventListener("popstate", restorePanel);
  }, []);

  // the same page again puts it away; another page takes its place
  const showPage = (href: string, label: string) => {
    cancel();
    setOpen(true);
    navigatePanel(href === "/" || page?.href === href ? null : { href, label });
  };
  const putAway = () => {
    cancel();
    arriving.current = false;
    picked.current = false;
    navigatePanel(null);
    setOpen(false);
  };
  useEffect(() => {
    const button = document.getElementById("logDraftBtn");
    if (!button || !canReview) return;
    button.hidden = false;
    const openDraft = () => {
      setOpen(true);
      // with the box open on a phone, where it folds (legion/SavedList.tsx)
      navigateNow({ href: "/saved?draft=calculator", label: "Review phrase" });
    };
    button.addEventListener("click", openDraft);
    return () => {
      button.hidden = true;
      button.removeEventListener("click", openDraft);
    };
  }, [canReview]);

  // these two as well
  const arrivalOver = useEffectEvent(goUp);
  const putAwayNow = useEffectEvent(putAway);

  useEffect(() => {
    // what a page in the panel can ask of the calculator underneath (src/lib/calculator.ts)
    const host: CalcPanelHost = {
      draft: () => document.querySelector<HTMLInputElement>("#phraseBox")?.value.trim() ?? "",
      take: (phrases) => {
        navigateNow(null);
        window.cyphersTakePhrases?.(phrases);
      },
      forget: (phrase) => window.historyTakeOut?.(phrase) ?? null,
      close: () => navigateNow(null),
    };
    window.__cyphersPanel = host;
    // the arrival: three seconds untouched and the bar goes up
    timer.current = setTimeout(() => arrivalOver(), ARRIVAL_MS);
    return () => {
      delete window.__cyphersPanel;
      cancel();
    };
  }, []);

  useEffect(() => {
    if (!down) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") putAwayNow();
    };
    const onPress = (e: PointerEvent) => {
      const at = e.target as Element;
      if (!box.current?.contains(at) && !at.closest?.(UNDER_BAR)) putAwayNow();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPress);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPress);
    };
  }, [down]);

  return (
    <div
      id="siteTopBar"
      ref={box}
      data-open={down ? "" : undefined}
      data-page={page ? "" : undefined}
      className={`${className} calcTopBar`}
      onFocus={(e) => {
        if (e.target.matches(":focus-visible")) {
          cancel();
          setOpen(true);
        }
      }}
      onBlur={(e) => {
        if (!over.current && !box.current?.contains(e.relatedTarget as Node | null)) leave();
      }}
      onPointerDown={(e) => {
        // a press on an item in a list (a starterpack): picking it shuts the list from under the pointer
        if ((e.target as Element).closest?.('[data-panel] [role^="menuitem"]')) picked.current = true;
        // a tap on the bar during the arrival starts its three seconds again (a mouse on it holds it anyway)
        if (e.pointerType !== "mouse" && arriving.current) later(ARRIVAL_MS, goUp);
      }}
    >
      {/* the tab on the top edge: touch and keyboard */}
      <button type="button" className="calcTopBarTab" onClick={() => (down ? putAway() : setOpen(true))} aria-expanded={down} aria-controls="siteTopBarDrawer" aria-label={down ? "Put the site menu away" : "Bring the site menu down"}>
        <span aria-hidden="true">{down ? "▴" : "▾"}</span>
      </button>
      {/* the top edge: the pointer resting here brings the bar down */}
      <div
        className="calcTopBarEdge"
        aria-hidden="true"
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse") later(REST_MS, () => setOpen(true));
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse" && !down) cancel();
        }}
      />
      <div
        id="siteTopBarDrawer"
        className="calcTopBarDrawer"
        onPointerEnter={(e) => {
          if (e.pointerType !== "mouse") return;
          over.current = true;
          // back on the bar after a pick: from here the usual rules hold
          picked.current = false;
          // back on it before it is away (it stays in view while it slides up): it comes back down
          cancel();
          setOpen(true);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType !== "mouse") return;
          over.current = false;
          leave();
        }}
      >
        <TopBar calc guest={guest} account={<CalcAccount onPage={guest ? undefined : showPage} />} onPage={guest ? undefined : showPage} here={page?.href ?? null} />
      </div>
      {/* a page dropped down over the calculator: press its word in the bar again to put it away */}
      {frames.length > 0 && (
        <div className="calcPagePanel" role="region" aria-label={page ? `${page.label}, over the calculator` : undefined} hidden={!page}>
          {frames.map((f) => (
            <iframe key={f.n} data-n={f.n} src={f.href} title={f.label} className="calcPageFrame" hidden={f !== page} />
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * The arrow that pops the Spine (the site's menu) out over the calculator.
 * It sits on the page, first in the row of the calculator's top-left corner
 * icons and drawn like them (platform.css), so it is there whether the top
 * bar is up or down; it points back once the Spine is out.
 */
export function SpineArrow() {
  const out = useSidebar();
  return (
    <button
      type="button"
      id="spineArrow"
      className={out ? "spineArrowBtn spineArrowOut" : "spineArrowBtn"}
      onClick={toggleSidebar}
      aria-expanded={out}
      aria-controls="the-spine"
      aria-label="Menu"
      title="Menu"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <polyline points="9 5 16 12 9 19" />
      </svg>
    </button>
  );
}
