"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type CSSProperties, type MouseEvent, type PointerEvent } from "react";
import { ASK, EVERY, FOOT, HOME, PACKS, PAGES, doorOf, pageIsHere, underOf, type Page, type Pack } from "@/lib/nav";
import { openCalcTool } from "@/lib/calculator";
import { useBadges } from "../community/badges-store";
import { setMode, useMode } from "../mode-store";
import { useSession } from "../session-store";
import { setSidebar, toggleSidebar, useSidebar } from "../sidebar-store";
import { NavIcon } from "./NavIcon";
import { railIsDrawer, setPacksOpen, setRailClosed, setRailDrawer, toggleEvery, useEveryOpen, usePacksOpen, useRail } from "./rail-store";
import styles from "./Spine.module.css";

declare global {
  interface Window {
    /** For the calculator's own menu row, which is plain script: it opens and closes the list through this. */
    __cyphersSidebar?: { toggle: () => void; open: () => void; close: () => void };
  }
}

/**
 * The Spine: the site in one column, the assistant first, then the
 * calculator with your own pages after it, in line with it (your profile,
 * your saved reports), then the starterpacks as lit buttons, each in its
 * own light: the one that is on opens under its button, the others folded
 * below it (a press on one turns it on, as the mode word by the logo does;
 * a press on the open one folds it, html[data-packs]), then the pages in
 * every pack (the calendar among them), a group that opens and folds on its
 * own heading (notifications straight after Chat, in line with it). The glow of the page you are on
 * moves to a door the moment it is pressed, before the next page arrives. Settings is pinned at the foot, the brightest door there, with
 * About beside it, so it never scrolls away. One list for every menu
 * (lib/nav.ts). Which pack is open comes from html[data-mode], and whether
 * the group in every pack is folded from html[data-every], both marked
 * before the first paint, so a page arrives with the rail as it was left.
 *
 * On the site's pages (`rail`) it is a column down the left that the page
 * makes room for: whole from 1,180px, its icons below that (they open out
 * over the page while the pointer or the keyboard is on them), a drawer on
 * a phone. Its ‹ puts it away; the top bar's › brings it back
 * (rail-store.ts).
 *
 * Over the calculator (`drawer`) it is the pop-out list the calculator's
 * arrow has always opened: out of sight until pressed for, so the
 * calculator looks as it always has, and every link a full page load,
 * since nothing of the calculator may linger on the next page.
 */
export function Spine({ variant, className = "" }: { variant: "rail" | "drawer"; className?: string }) {
  const pathname = usePathname();
  const b = useBadges();
  const rail = useRail();
  const drawerOut = useSidebar();
  const mode = useMode();
  const out = useSession().status === "out";
  const everyOpen = useEveryOpen();
  const packsOpen = usePacksOpen();
  // the door just pressed, lit at once while its page loads (until the address changes)
  const [picked, setPicked] = useState<{ href: string; from: string } | null>(null);
  const fullLoads = variant === "drawer";
  // the drawer left out comes back out on the next page load in place, not sliding in
  const [slides, setSlides] = useState(false);

  useEffect(() => {
    if (variant !== "drawer") return;
    window.__cyphersSidebar = { toggle: toggleSidebar, open: () => setSidebar(true), close: () => setSidebar(false) };
    const t = setTimeout(() => setSlides(true), 300);
    return () => {
      clearTimeout(t);
      delete window.__cyphersSidebar;
    };
  }, [variant]);

  // a phone's drawer goes back on the next page
  useEffect(() => {
    if (variant === "rail") setRailDrawer(false);
  }, [pathname, variant]);

  // Escape puts away whatever lies over the page: the calculator's drawer, a phone's drawer
  const over = variant === "drawer" ? drawerOut : rail.drawer;
  useEffect(() => {
    if (!over) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (variant === "drawer") setSidebar(false);
      else setRailDrawer(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [over, variant]);

  const fold = () => {
    if (variant === "drawer") setSidebar(false);
    else if (railIsDrawer()) setRailDrawer(false);
    else setRailClosed(true);
  };

  // unread messages ride on Chat; everything else new is on the top bar's bell
  const countOf = (p: Page) => (p === PAGES.messages ? b.chat : 0);

  // `cls`: a door's own look (Settings at the foot)
  const door = (p: Page, { cls = "" }: { cls?: string } = {}) => {
    const here = picked && picked.from === pathname ? picked.href === p.href : pageIsHere(p, pathname);
    const n = countOf(p);
    const name = n ? `${p.label}: ${n} new` : p.label;
    const body = (
      <>
        <NavIcon name={p.icon} size={18} className={styles.icon} />
        <span className={styles.lbl}>{p.label}</span>
        {n > 0 && (
          <span className={styles.count} aria-hidden="true">
            {n > 99 ? "99+" : n}
          </span>
        )}
      </>
    );
    const press = (e: MouseEvent) => {
      // a plain press only: a new tab or window leaves this page as it is
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      // a tool of the calculator's own, pressed over the calculator, opens there and the drawer goes in
      if (p.calc && openCalcTool(p.href)) {
        e.preventDefault();
        fold();
        return;
      }
      setPicked({ href: p.href, from: pathname });
    };
    const common = {
      onClick: press,
      className: `${styles.door} ${here ? styles.here : ""} ${cls}`,
      "aria-current": here ? ("page" as const) : undefined,
      title: name,
      "aria-label": n ? name : undefined,
    };
    // the calculator is a page of its own: a full load both ways, as is every link over it
    if (fullLoads || p.calc)
      return (
        <a key={p.href} href={doorOf(p, out)} {...common}>
          {body}
        </a>
      );
    return (
      <Link key={p.href} href={doorOf(p, out) as "/"} {...common}>
        {body}
      </Link>
    );
  };

  // a press on the pack that is on folds or opens it; on another, turns that one on, open
  const pressPack = (k: Pack) => {
    if (k.id === mode) setPacksOpen(!packsOpen);
    else {
      setMode(k.id);
      setPacksOpen(true);
    }
  };
  // the button's glow follows the pointer
  const glow = (e: PointerEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
  };

  const pack = (k: Pack) => (
    <div key={k.id} role="group" aria-label={k.label} data-pack={k.id} className={styles.pack} style={{ "--light": k.light, "--dot": k.dot } as CSSProperties}>
      <button
        type="button"
        onClick={() => pressPack(k)}
        onPointerMove={glow}
        aria-expanded={mode === k.id && packsOpen}
        title={mode === k.id ? `${k.blurb}. Press to ${packsOpen ? "fold it away" : "open it"}` : k.blurb}
        className={styles.packHead}
      >
        <span className={styles.dot} aria-hidden="true" />
        <span className={styles.lbl}>{k.label}</span>
        <span aria-hidden="true" className={`${styles.packChev} ${styles.lbl}`}>
          ▾
        </span>
      </button>
      <div className={styles.packPages}>{k.pages.map((p) => door(p))}</div>
    </div>
  );

  // a page and those listed straight after it, in line with it (your own pages after the calculator, notifications after Chat)
  const withUnder = (p: Page) => [door(p), ...underOf(p).map((q) => door(q))];
  const cls =
    variant === "drawer"
      ? `${styles.spine} ${styles.drawer} ${drawerOut ? styles.drawerOut : ""} ${slides ? "" : styles.still}`
      : `${styles.spine} ${styles.rail}`;

  return (
    <>
      {variant === "rail" && <div className={styles.scrim} aria-hidden="true" onClick={() => setRailDrawer(false)} />}
      <aside id="the-spine" aria-label="Site" className={`${cls} ${className}`} aria-hidden={variant === "drawer" ? !drawerOut : undefined}>
        <div className={styles.head}>
          {/* the calculator is a page of its own, so the logo is a plain link: a full load */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full load, on purpose */}
          <a href="/" aria-label="Cyphers: the calculator" className={`${styles.logoLink} ${styles.lbl}`}>
            <Image src="/cyphers-logo.png" alt="Cyphers" width={236} height={112} className={styles.logo} />
          </a>
          <button type="button" onClick={fold} aria-label="Put the menu away" title="Put the menu away" className={styles.fold}>
            ‹
          </button>
        </div>

        <nav aria-label="Every page" className={styles.list}>
          <div className={styles.ask}>{door(ASK)}</div>
          {withUnder(HOME)}
          {PACKS.map(pack)}
          <div role="group" aria-label="In every pack" className={`${styles.pack} ${styles.group} ${styles.every}`}>
            <button type="button" onClick={toggleEvery} onPointerMove={glow} aria-expanded={everyOpen} title={everyOpen ? "Fold away the pages in every pack" : "Open the pages in every pack"} className={styles.packHead}>
              <span className={styles.dot} aria-hidden="true" />
              <span className={styles.lbl}>In every pack</span>
              <span aria-hidden="true" className={`${styles.packChev} ${styles.lbl}`}>
                ▾
              </span>
            </button>
            <div className={styles.everyPages}>{EVERY.flatMap(withUnder)}</div>
          </div>
        </nav>

        {process.env.NEXT_PUBLIC_DESKTOP_LINK !== "0" && (
          <a href="/desktop" target="_blank" rel="noopener" className={styles.install} title="Install Cyphers on desktop" aria-label="Install Cyphers on desktop (opens a new tab)">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M8 4H3v13h18V4h-5M12 2v11m-4-4 4 4 4-4M12 17v4m-5 0h10"/>
            </svg>
            <span className={styles.lbl}>Install desktop app</span>
          </a>
        )}
        {/* Settings, pinned at the foot where it never scrolls away, and About beside it */}
        <div className={styles.foot}>
          {door(FOOT.settings, { cls: styles.settings })}
          {fullLoads ? (
            <a href={FOOT.about.href} className={`${styles.about} ${styles.lbl}`}>
              {FOOT.about.label}
            </a>
          ) : (
            <Link href={FOOT.about.href as "/"} className={`${styles.about} ${styles.lbl}`}>
              {FOOT.about.label}
            </Link>
          )}
        </div>
      </aside>
    </>
  );
}
