"use client";

import { usePersonalGlow } from "./community/use-personal-glow";
import { useFeedGlow } from "./community/use-feed-glow";
import { BOOKMARK_PATH } from "./bookmark-path";
import design from "./nav/member.module.css";
import { NavIcon } from "./nav/NavIcon";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { PACKS, PAGES, doorOf, packFor, packOf, pageIsHere, type Page } from "@/lib/nav";
import { openCalcTool } from "@/lib/calculator";
import { RainOnContext, setMobileRain } from "./mobile-rain";
import { useCalcRain } from "./calc-rain";
import { cycleMode, modeNow, setMode, useMode, usePacksInCycle } from "./mode-store";
import { useSession } from "./session-store";
import { RainTune } from "./RainControls";
import { rainNow, useSiteRain } from "./rain-control";
import { useBadges } from "./community/badges-store";
import { BELL_RINGS } from "@/lib/social/earned";
import { AdminBubble } from "./AdminBubble";
import { toggleRail, useRail } from "./nav/rail-store";

type Panel = "rain" | "mode";
const PANEL_W: Record<Panel, number> = { rain: 330, mode: 280 };

/**
 * The bar along the top of every page but the calculator. At its left the ›
 * that brings the Spine (the rail down the left, nav/Spine.tsx) back once it
 * has been put away (on a phone it pulls the rail out as a drawer), and the
 * logo when the rail is not showing its own; then the mode word, which goes
 * round the six starterpacks when pressed (◆ Decoder, Mystic, CCRU,
 * Encoder, Researcher, Legion), with all six behind its small arrow: the rail opens the pack
 * that is on, and the pack's own pages sit in the middle of the bar (not on
 * a phone, where the rail's drawer has them). At the right the dock, the same in every pack:
 * the Log, a bookmark, Sync,
 * the Chat bubble (unread messages on it), the Calendar (the member's year,
 * key days and notes), then the Notifications bell (everything else
 * that is new); the rain, which goes
 * round when pressed with its sliders behind the small arrow, and Log in or
 * the member, whose name opens the profile. The bookmark is the one door to
 * everything a member keeps, and to the Index (the word Dex
 * stood here before): it opens Saved, whose six tabs are the phrases, the
 * number book and the Index, and it is lit on all of them, a number's own
 * page included. Someone who is not signed in has nothing saved, and it takes
 * them to the Index, which is open to all (lib/nav.ts, `guest`). Phones have it
 * too, between the Log and Sync as on a computer
 * (it fits from 360 px with every count and the Admin bubble in the bar), and
 * keep these beside Chat, Notifications and the rain switch even when the
 * calculator’s pack links scroll; only the Calendar goes with those. A page the pack that is on does not carry
 * turns on the pack that does, so the rail always shows where you are.
 *
 * On the calculator's page (`calc`) the same bar drops down from the top
 * edge and pushes the calculator down (CalcTopBar.tsx); it has no arrow
 * there, since the Spine's arrow stays on the page beside the calculator's
 * corner icons (SpineArrow), the pack's own pages sit in the middle of its row,
 * every link is a full page load, since nothing of the calculator may linger
 * on the next page, and the rain switch goes round the calculator's own
 * rain. There a visitor who is not signed in (`guest`) gets the
 * logo, the rain and Log in, with a line asking them to log in in place of
 * the packs and the dock. For a member there, `onPage` takes a page's link
 * instead (CalcTopBar drops the page down over the calculator), and `here`
 * is the page it shows, lit as the page you are on.
 */
export function TopBar({
  account,
  calc = false,
  guest = false,
  onPage,
  here,
}: {
  account: ReactNode;
  calc?: boolean;
  guest?: boolean;
  onPage?: (href: string, label: string) => void;
  here?: string | null;
}) {
  const pathname = usePathname();
  // the page lit in the row: the one dropped down over the calculator (its address can carry a tab), else the page you are on
  const lit = (here ?? pathname).split(/[?#]/)[0];
  useFeedGlow(lit);
  usePersonalGlow(lit);
  const out = useSession().status === "out";
  // a tool of the calculator's own (the Master Decoder) opens in place over it; any other page drops down over it
  const pick = (p: Page) => {
    // the lit one is pressed to put it away, so it goes by the address it was opened with (a tab, or a phrase to review)
    if (!p.calc) return onPage ? () => onPage(here && pageIsHere(p, lit) ? here : p.href, p.label) : undefined;
    return () => {
      if (calc && onPage) {
        onPage("/", "Calculator");
        if (p.href === "/") return;
      }
      if (!openCalcTool(p.href)) window.location.assign(p.href);
    };
  };
  const b = useBadges();
  const siteRain = useSiteRain();
  const calcRain = useCalcRain();
  const r = calc ? calcRain : siteRain;
  const rail = useRail();
  const mode = useMode();
  const cur = packOf(mode);
  const inCycle = usePacksInCycle();

  const [panel, setPanel] = useState<Panel | null>(null);
  const [at, setAt] = useState(0);
  const bar = useRef<HTMLElement>(null);
  const strip = useRef<HTMLElement>(null);
  // on a phone the calculator's row runs past the edge; while it does, the edge fades so the cut word reads as "more this way"
  const [more, setMore] = useState(false);
  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const check = () => setMore(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
    check();
    el.addEventListener("scroll", check, { passive: true });
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", check);
      ro.disconnect();
    };
  }, [guest]);

  // arriving on a page outside the pack that is on turns on the first pack that carries it; only on
  // arrival, so a pack pressed here stays, whichever page it was pressed on (read from the store, not
  // the hook: on a full load the hook is still on the server's Decoder when this first runs)
  useEffect(() => {
    const want = packFor(pathname, modeNow());
    if (want !== modeNow()) setMode(want);
  }, [pathname]);

  // the mode word is held back (globals.css) until the pack drawn here is the one the page arrived marked with
  useEffect(() => {
    const marked = document.documentElement.getAttribute("data-mode");
    if (!marked || marked === mode) document.documentElement.setAttribute("data-nav", "1");
  }, [mode]);

  // a panel closes on Escape, or on a press anywhere but a panel or the thing that opens it
  useEffect(() => {
    if (!panel) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPanel(null);
    };
    const onPress = (e: PointerEvent) => {
      if (!(e.target as Element | null)?.closest("[data-panel]")) setPanel(null);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPress);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPress);
    };
  }, [panel]);

  // a panel opens under its word, pulled left as far as it needs to stay on the page
  const toggle = (p: Panel, el: HTMLElement) => {
    const box = el.getBoundingClientRect();
    const h = bar.current?.getBoundingClientRect();
    if (h) setAt(Math.max(0, Math.min(box.left - h.left, h.width - PANEL_W[p] - 8)));
    setPanel((cur) => (cur === p ? null : p));
  };

  const item = (state: "on" | "here" | "off") =>
    `inline-flex shrink-0 items-center h-12 px-[0.45em] max-[399px]:px-[0.3em] desk:px-3 text-tiny max-[399px]:text-micro desk:text-small whitespace-nowrap bg-transparent border-0 cursor-pointer transition-colors ${
      state === "on" ? "text-primary" : state === "here" ? "text-ink-1" : "text-ink-2 hover:text-ink-1"
    }`;

  // the dock: the same in every pack, so drawn apart, in a pill that stays put
  const alerts = b.requests + b.phrase + b.forum + b.social;
  const dockItem = (on: boolean, tight = false) =>
    `relative inline-flex shrink-0 items-center gap-1.5 h-7 ${tight ? "px-[6px]" : "px-2.5 max-[767px]:px-[6px]"} rounded-full text-tiny max-[399px]:text-micro desk:text-small whitespace-nowrap no-underline transition-colors ${
      on ? "bg-lime-soft text-primary" : "text-ink-2 hover:text-ink-1 hover:bg-raised"
    }`;
  const dockWord = (p: Page) => {
    const on = pageIsHere(p, lit);
    return (
      <NavLink key={p.href} fullLoad={calc} onPick={pick(p)} href={doorOf(p, out)} aria-current={on ? "page" : undefined} className={dockItem(on)}>
        {p.href === PAGES.legion.href && <NavIcon name={p.icon} size={15} className="max-[1280px]:hidden" />}
        {p.label}
      </NavLink>
    );
  };
  const dockIcon = (p: Page, n: number, glyph: ReactNode, tight = false) => {
    const on = pageIsHere(p, lit);
    const name = n ? `${p.label}: ${n} new` : p.label;
    return (
      <NavLink key={p.href} fullLoad={calc} onPick={pick(p)} href={doorOf(p, out)} aria-current={on ? "page" : undefined} aria-label={name} title={name} className={dockItem(on, tight) + (n > 0 ? " unreadShortcut" : "")}>
        <Badged n={n}>{glyph}</Badged>
      </NavLink>
    );
  };
  // the dock, left to right: Log, the saved bookmark, Sync | the bubble, the calendar, the bell.
  // Settings is in the menu behind the arrow by the member's picture (AccountMenu), not here.
  const chatAndCalendar = (tight = false) => [dockIcon(PAGES.messages, b.chat, <BubbleIcon />, tight), dockIcon(PAGES.calendar, 0, <CalendarIcon />, tight)];
  const bell = (tight = false) => dockIcon(PAGES.notifications, alerts, <BellIcon />, tight);

  // Saved, with its six tabs: the Log's own bookmark, in white ink like the other icons (not an emoji)
  const saved = dockIcon(PAGES.saved, 0, <BookmarkIcon />, true);
  const words = [dockWord(PAGES.legion), saved, dockWord(PAGES.sync)];
  const dockLine = <span aria-hidden="true" className="w-px h-4 mx-1 bg-line" />;
  const dockClass = design.dock + " inline-flex shrink-0 items-center gap-0.5 h-9 px-1 rounded-full border border-line bg-raised/40";

  const raining = r.style !== "off";
  const rainSwitch = (
    <button type="button" role="switch" aria-label="Rain" aria-checked={raining}
      title={raining ? "Turn rain off" : "Turn rain on"}
      onClick={() => setMobileRain(raining ? "off" : "on")}
      className={`${design.rainSwitch} relative inline-flex shrink-0 items-center justify-center h-7 px-[6px] rounded-full cursor-pointer`}>
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
        <path d="M6 14a5 5 0 0 1 .2-10A6 6 0 0 1 17 7a3.6 3.6 0 1 1 1 7" />
        {raining ? <path d="m9 13-2 5m6-3-2 6m6-8-2 5" /> : <path d="M3 3l18 18" />}
      </svg>
    </button>
  );

  // Keep these shortcuts outside the calculator’s horizontal scroller.
  const mobileDock = (
    <span role="group" aria-label="Log, Saved, Sync, Chat, Notifications and Rain"
      className={`${dockClass} ${design.mobileDock} desk:hidden`}>
      {words}
      {dockIcon(PAGES.messages, b.chat, <BubbleIcon />, true)}
      {bell(true)}
      {rainSwitch}
    </span>
  );

  // the rain switch: its word goes round the styles, the small arrow tunes it (guests have it too)
  const rain = (
    <span className="flex shrink-0 items-center desk:pl-3">
      {guest && <span className="desk:hidden inline-flex">{rainSwitch}</span>}
      <button
        type="button"
        onClick={r.cycle}
        title={`Code rain: ${rainNow(r)}. Press again for the next: ${r.styles.map((s) => s.label).join(", ")}`}
        className={`${item("off")} pr-[0.2em] desk:pr-[0.3em] max-desk:hidden`}
      >
        {rainNow(r)}
      </button>
      <button
        data-panel="rain"
        type="button"
        onClick={(e) => toggle("rain", e.currentTarget)}
        aria-expanded={panel === "rain"}
        aria-label="Tune the rain: colour, density and speed"
        title="Tune the rain"
        className={`${item(panel === "rain" ? "on" : "off")} pl-[0.2em] desk:pl-[0.3em] text-micro`}
      >
        {calc && !guest && <span className="desk:hidden mr-1">Tune rain</span>}
        <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <path d="m4 6 4 4 4-4"/>
        </svg>
      </button>
    </span>
  );

  // the mode word beside the logo: it goes round the six packs when pressed, the small arrow lists them
  const modeWord = (
    <span className="modeSwap flex items-center min-w-11" style={{ "--light": cur.light } as CSSProperties}>
      <button
        type="button"
        onClick={cycleMode}
        title={`${cur.blurb}. Press for the next starterpack: ${PACKS.filter((k) => inCycle.includes(k.id))
          .map((k) => k.label)
          .join(", ")}`}
        style={{ color: "var(--light)" }}
        className={`${item("off").replace("shrink-0", "min-w-0")} pr-[0.2em] desk:pr-[0.3em] font-semibold`}
      >
        <span aria-hidden="true" className="shrink-0 text-[60%] mr-[0.45em] opacity-80">
          ◆
        </span>
        <span className="truncate">{cur.label}</span>
      </button>
      <button
        data-panel="mode"
        type="button"
        onClick={(e) => toggle("mode", e.currentTarget)}
        aria-expanded={panel === "mode"}
        aria-label="Pick a starterpack"
        title="Pick a starterpack"
        className={`${item(panel === "mode" ? "on" : "off")} pl-[0.2em] desk:pl-[0.3em] text-micro`}
      >
        ▾
      </button>
    </span>
  );

  const panelStyle = (p: Panel) => ({ "--at": `${at}px`, "--w": `${PANEL_W[p]}px` }) as CSSProperties;
  const panelClass = "absolute top-12 left-0 right-0 desk:left-(--at) desk:right-auto desk:w-(--w) max-h-[calc(100dvh-3rem)] overflow-y-auto border border-line bg-menu-2 glass shadow-float desk:rounded-b-tile";

  return (
    <header ref={bar} data-calc={calc} className={`${design.topBar} relative z-20 h-12 shrink-0 flex items-center bg-nav glass border-b border-line-lime`}>
      {/* the arrow at the far left brings the rail back (a drawer on a phone); over the calculator the Spine's arrow sits on the page instead (SpineArrow) */}
      {!calc && (
        <button
          type="button"
          onClick={toggleRail}
          aria-expanded={!rail.closed}
          aria-controls="the-spine"
          aria-label="Menu"
          title="Menu"
          className={`${item(rail.drawer ? "on" : "off")} pl-2 pr-1 desk:pl-3 desk:pr-1 text-[150%] leading-none whenRailAway`}
        >
          <span aria-hidden="true" className={`inline-block transition-transform ${rail.drawer ? "rotate-180" : ""}`}>
            ›
          </span>
        </button>
      )}

      <NavLink fullLoad onPick={calc && onPage ? () => onPage("/", "Calculator") : undefined} href="/" aria-label="Cyphers: the calculator" className={`inline-flex shrink-0 items-center h-12 pr-1 desk:pr-2 ${calc ? "pl-3 desk:pl-4" : "pl-1 whenRailNarrow"}`}>
        <Image src="/cyphers-logo.png" alt="Cyphers" width={236} height={112} priority className="block h-7 desk:h-8 w-auto" />
      </NavLink>

      {guest ? (
        // not signed in: a line asking the visitor to log in, where the members' buttons would be, and the rain
        <>
          <p className="flex-1 min-w-0 m-0 px-2 desk:px-4 text-tiny desk:text-small text-ink-2 truncate">
            <span className="max-desk:hidden">Log in for the starterpacks, the Log, Sync, your saved phrases and numbers, chat and your alerts. </span>
            <span className="desk:hidden">Log in for the rest of Cyphers. </span>
            <a href="/signup" className="text-primary no-underline hover:underline">
              Join free
            </a>
          </p>
          {rain}
        </>
      ) : calc ? (
        <>
          <span className="contents max-[540px]:hidden">{modeWord}</span>
          <nav ref={strip} aria-label="Main" className={`flex-1 min-w-0 flex items-center overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${more ? "[mask-image:linear-gradient(to_right,#000_calc(100%-2.5rem),transparent)]" : ""}`}>
            <span className="shrink-0 min-[540px]:hidden">{modeWord}</span>
            <span className="modeSwap flex items-center mx-auto">
              {cur.pages.map((p) => {
                const on = pageIsHere(p, lit);
                return (
                  <NavLink key={p.href} fullLoad onPick={pick(p)} href={p.href} aria-current={on ? "page" : undefined} className={item(on ? "here" : "off")}>
                    {p.label}
                  </NavLink>
                );
              })}
            </span>

            {/* the Calendar stays with the scrolling tools on phones */}
            <span role="group" aria-label="In every pack" className={`${dockClass} ml-2 desk:ml-4`}>
              <span className="desk:hidden inline-flex">{dockIcon(PAGES.calendar, 0, <CalendarIcon />, true)}</span>
              <span className="max-desk:hidden inline-flex items-center gap-0.5">
                {words}
                {dockLine}
                {chatAndCalendar()}
                {bell()}
              </span>
            </span>

            {rain}
            {/* admins only: the gold Admin bubble, just after the rain */}
            <AdminBubble calc />
          </nav>

          {mobileDock}
        </>
      ) : (
        <>
          <span className="contents max-[540px]:hidden">{modeWord}</span>
          {/* the pack's own pages, in the middle, on every page (they had gone when the Spine came in); a phone has them in the Spine's drawer */}
          <nav ref={strip} aria-label="This pack's pages" className={`flex-1 min-w-0 flex items-center overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden max-[767px]:invisible ${more ? "[mask-image:linear-gradient(to_right,#000_calc(100%-2.5rem),transparent)]" : ""}`}>
            <span className="modeSwap flex items-center mx-auto">
              {cur.pages.map((p) => {
                const on = pageIsHere(p, lit);
                return (
                  <NavLink key={p.href} fullLoad={!!p.calc} href={p.href} aria-current={on ? "page" : undefined} className={item(on ? "here" : "off")}>
                    {p.label}
                  </NavLink>
                );
              })}
            </span>
            {/* a tablet has room for the Calendar as well */}
            <span role="group" aria-label="In every pack" className="hidden min-[768px]:max-desk:inline-flex items-center">
              {dockIcon(PAGES.calendar, 0, <CalendarIcon />, true)}
            </span>
          </nav>
          {mobileDock}
          <span role="group" aria-label="In every pack" className={`${dockClass} mx-1 desk:mx-2 max-desk:hidden`}>
            {words}
            {dockLine}
            {chatAndCalendar()}
            {bell()}
          </span>
          {rain}
          {/* admins only: the gold Admin bubble, just after the rain */}
          <AdminBubble />
        </>
      )}

      {/* the account, pinned at the right end so Log in is always in view */}
      <div className="shrink-0 flex items-center"><RainOnContext.Provider value={raining}>{account}</RainOnContext.Provider></div>

      {panel === "mode" && (
        <div data-panel="mode" style={panelStyle("mode")} className={`${panelClass} p-2`} role="menu" aria-label="Starterpacks">
          {PACKS.map((k) => (
            <button
              key={k.id}
              type="button"
              role="menuitemradio"
              aria-checked={k.id === mode}
              onClick={() => {
                setMode(k.id);
                setPanel(null);
              }}
              style={{ "--light": k.light, "--dot": k.dot } as CSSProperties}
              className={`w-full flex flex-col items-start gap-0.5 rounded-tile px-3 py-2 text-left bg-transparent border-0 cursor-pointer hover:bg-raised transition-colors ${k.id === mode ? "text-(--light)" : "text-ink-2"}`}
            >
              <span className="flex items-center gap-2 text-small font-semibold">
                <span aria-hidden="true" className={`w-[7px] h-[7px] rounded-full bg-(--dot) ${k.id === mode ? "shadow-[0_0_8px_var(--dot)]" : "opacity-50"}`} />
                {k.label}
              </span>
              <span className="pl-[15px] text-tiny text-ink-3">{k.blurb}</span>
            </button>
          ))}
        </div>
      )}

      {panel === "rain" && (
        <div data-panel="rain" style={panelStyle("rain")} className={`${panelClass} p-3`}>
          <RainTune control={r} />
        </div>
      )}
    </header>
  );
}

type NavLinkProps = { href: string; className?: string; title?: string; children: ReactNode; "aria-current"?: "page"; "aria-label"?: string };

/**
 * A page of the site: a client-side move, or on the calculator's page a full
 * load, unless `onPick` takes it (a member's press drops the page down over
 * the calculator). A press with a modifier key, or the middle button, still
 * opens the page itself, in a new tab if that is what it asks for.
 */
function NavLink({ fullLoad, onPick, ...props }: NavLinkProps & { fullLoad: boolean; onPick?: () => void }) {
  if (!fullLoad) return <Link {...props} />;
  if (!onPick) return <a {...props} />;
  return (
    <a
      {...props}
      onClick={(e) => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        onPick();
      }}
    />
  );
}

/** An icon in the dock with its count, lime, on its shoulder. */
function Badged({ n, children }: { n: number; children: ReactNode }) {
  return (
    <span className="relative inline-flex">
      {children}
      {n > 0 && (
        <span aria-hidden="true" className="shortcutCount absolute -top-[8px] -right-[10px] min-w-[16px] h-[16px] px-[4px] rounded-full bg-primary text-on-primary font-mono text-[10px] leading-[16px] text-center shadow-glow-button">
          {n > 99 ? "99+" : n}
        </span>
      )}
    </span>
  );
}

/** Saved: the Log's bookmark (community/SavePhrase.tsx SaveIcon), drawn like the dock's other icons. */
function BookmarkIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true" className="block">
      <path d={BOOKMARK_PATH} />
    </svg>
  );
}

/** The Calendar: a page of a calendar, two rings at the top and a day marked. */
function CalendarIcon() {
  return (
    <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="block">
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.6" />
      <path d="M3.5 10h17M8.5 3v4M15.5 3v4" />
      <rect x="13.2" y="13.2" width="3.6" height="3.6" rx="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Chat: a speech bubble. */
function BubbleIcon() {
  return (
    <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="block">
      <path d="M21 11.5a8.4 8.4 0 0 1-12.3 7.4L3.5 20.5l1.6-4.7A8.4 8.4 0 1 1 21 11.5z" />
    </svg>
  );
}

/** Notifications: a bell. When the member earns Thanks (lib/social/earned.ts) it swings once and a soft gold ring goes out from it. */
function BellIcon() {
  const [rings, setRings] = useState(0);
  useEffect(() => {
    const ring = () => setRings((n) => n + 1);
    window.addEventListener(BELL_RINGS, ring);
    return () => window.removeEventListener(BELL_RINGS, ring);
  }, []);
  return (
    // drawn afresh each time, so that the next one rings as well
    <span key={rings} className={`relative inline-flex ${rings ? design.bellRings : ""}`}>
      <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="block">
        <path d="M6 8.5a6 6 0 0 1 12 0c0 6.5 2.6 8.5 2.6 8.5H3.4S6 15 6 8.5z" />
        <path d="M10.2 20.5a2 2 0 0 0 3.6 0" />
      </svg>
    </span>
  );
}
