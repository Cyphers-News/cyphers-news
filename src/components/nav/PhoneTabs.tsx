"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type CSSProperties } from "react";
import { ASK, FOOT, ME_PAGES, MY_PAGES, PACKS, PAGES, PHONE_TABS, doorOf, packOf, pageIsHere, phoneTabOf, type Page, type PhoneTab } from "@/lib/nav";
import { openCalcTool } from "@/lib/calculator";
import { useBadges } from "../community/badges-store";
import { setMode, useMode } from "../mode-store";
import { useSession } from "../session-store";
import { NavIcon } from "./NavIcon";
import styles from "./PhoneTabs.module.css";

/**
 * A phone's five tabs along the bottom of every site page, read from the
 * same list as the rail (lib/nav.ts): the calculator, the starterpack that
 * is on (named on its tab), the Log, Sync and Me. The pack's tab lifts a
 * sheet with the six packs, three over three, to turn another on, and the pages
 * of the one that is on; Me lifts Settings (first, and biggest), Ask, your
 * profile and saved reports, then what is in every pack: Saved (your phrases,
 * your numbers and the Index), the calendar, Chat with its notifications, and
 * About.
 * The tab of the page you are on is lit. Hidden from 768px up, where the
 * rail does this work.
 */
export function PhoneTabs() {
  const pathname = usePathname();
  const b = useBadges();
  const out = useSession().status === "out";
  // a sheet belongs to the page it was lifted on, so it is gone on the next page
  const [lifted, setLifted] = useState<{ id: PhoneTab["id"]; on: string } | null>(null);
  const sheet = lifted && lifted.on === pathname ? lifted.id : null;
  const setSheet = (next: PhoneTab["id"] | null) => setLifted(next ? { id: next, on: pathname } : null);
  const mode = useMode();
  const lit = phoneTabOf(pathname, mode);
  const cur = packOf(mode);

  // and on Escape
  useEffect(() => {
    if (!sheet) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setLifted(null);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [sheet]);

  const row = (p: Page, cls = "") => {
    const here = pageIsHere(p, pathname);
    const n = p === PAGES.messages ? b.chat : 0;
    const common = { className: `${styles.row} ${here ? styles.here : ""} ${cls}`, "aria-current": here ? ("page" as const) : undefined };
    const body = (
      <>
        <NavIcon name={p.icon} className={styles.rowIcon} />
        <span>{p.label}</span>
        {n > 0 && <span className={styles.count}>{n > 99 ? "99+" : n}</span>}
      </>
    );
    return p.calc ? (
      <a
        key={p.href}
        href={p.href}
        {...common}
        onClick={(e) => {
          // a tool of the calculator's own opens in place when the calculator is the page
          if (openCalcTool(p.href)) {
            e.preventDefault();
            setSheet(null);
          }
        }}
      >
        {body}
      </a>
    ) : (
      <Link key={p.href} href={doorOf(p, out) as "/"} {...common} onClick={() => setSheet(null)}>
        {body}
      </Link>
    );
  };

  const open = PHONE_TABS.find((t) => t.id === sheet);

  return (
    <>
      {open && (
        <>
          <div className={styles.scrim} aria-hidden="true" onClick={() => setSheet(null)} />
          <div role="dialog" aria-label={open.label} className={styles.sheet}>
            {open.id === "pack" && (
              <>
                <div role="radiogroup" aria-label="Starterpack" className={styles.switch}>
                  {PACKS.map((k) => (
                    <button
                      key={k.id}
                      type="button"
                      role="radio"
                      aria-checked={k.id === mode}
                      title={k.blurb}
                      onClick={() => setMode(k.id)}
                      style={{ "--light": k.light, "--dot": k.dot } as CSSProperties}
                      className={`${styles.switchBtn} ${k.id === mode ? styles.switchOn : ""}`}
                    >
                      <span className={styles.dot} aria-hidden="true" />
                      {k.label}
                    </button>
                  ))}
                </div>
                <section className={styles.section} style={{ "--light": cur.light, "--dot": cur.dot } as CSSProperties}>
                  <p className={styles.sectionTitle}>
                    <span className={styles.dot} aria-hidden="true" />
                    {cur.label}
                    <span className={styles.blurb}>{cur.blurb}</span>
                  </p>
                  {cur.pages.map((p) => row(p))}
                </section>
              </>
            )}
            {open.id === "me" && (
              <>
                <section className={styles.section}>
                  {row(FOOT.settings, styles.settings)}
                  {row(ASK)}
                </section>
                <section className={styles.section}>
                  <p className={styles.sectionTitle}>You</p>
                  {MY_PAGES.map((p) => row(p))}
                </section>
                <section className={styles.section}>
                  <p className={styles.sectionTitle}>In every pack</p>
                  {ME_PAGES.map((p) => row(p))}
                </section>
                <section className={styles.section}>{row(FOOT.about)}</section>
              </>
            )}
          </div>
        </>
      )}

      <nav aria-label="Sections" className={styles.tabs}>
        {PHONE_TABS.map((t) => {
          const on = lit === t.id;
          const cls = `${styles.tab} ${on ? styles.tabOn : ""} ${sheet === t.id ? styles.tabOpen : ""}`;
          // the calculator is a page of its own: a full load
          if (t.page?.calc)
            return (
              <a key={t.id} href={t.page.href} className={cls} aria-current={on ? "page" : undefined}>
                <NavIcon name={t.icon} size={20} />
                <span>{t.label}</span>
              </a>
            );
          if (t.page)
            return (
              <Link key={t.id} href={t.page.href as "/"} className={cls} aria-current={on ? "page" : undefined}>
                <NavIcon name={t.icon} size={20} />
                <span>{t.label}</span>
              </Link>
            );
          // Chat is in Me, so its unread messages show on Me
          const unread = t.id === "me" ? b.chat : 0;
          return (
            <button
              key={t.id}
              type="button"
              className={cls}
              style={t.id === "pack" ? ({ "--light": cur.light } as CSSProperties) : undefined}
              aria-current={on ? "page" : undefined}
              aria-expanded={sheet === t.id}
              aria-haspopup="dialog"
              aria-label={t.id === "pack" ? `Starterpack: ${cur.label}` : undefined}
              onClick={() => setSheet(sheet === t.id ? null : t.id)}
            >
              <span className={styles.iconWrap}>
                <NavIcon name={t.icon} size={20} />
                {unread > 0 && <span className={styles.badge} aria-label={`${unread} new`} />}
              </span>
              {/* the pack's tab is named for the pack that is on, held back until the bar knows which (globals.css) */}
              <span className={t.id === "pack" ? "modeSwap" : undefined}>{t.id === "pack" ? cur.label : t.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
