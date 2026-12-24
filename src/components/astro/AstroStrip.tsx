"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";

/**
 * The astrology views, each its own card: a glyph and a colour of its own and
 * a line saying what it is, so they read as different places rather than one
 * row of tabs. The year ahead is the Calendar now, a page of its own (its
 * icon is in the top bar, left of Chat).
 */
const VIEWS = [
  { href: "/astrology", label: "Chart", line: "Your birth chart", glyph: "☉", tint: "#a2ff57" },
  { href: "/transits", label: "Transits", line: "Today’s sky + you", glyph: "↻", tint: "#3ae1da" },
  { href: "/compatibility", label: "Compatibility", line: "You + someone", glyph: "♡", tint: "#ff8fc8" },
  { href: "/reports", label: "Reports", line: "Your saved readings", glyph: "✦", tint: "#9cc8ff" },
] as const;

/** The chart's addresses: tropical and sidereal are one view now, with a switch. */
const CHART = ["/astrology", "/tropical-chart", "/sidereal-chart"];

/** The report pages count as Reports, so the strip lights it on any of them. */
const REPORTS = ["/reports"];

/** The one line of small print on every astrology view. */
export const PRIVACY = "🔒 Your birth details are private.";

/**
 * The header of every astrology view: the back arrow and the views as cards
 * (sliding sideways on a phone), the privacy line under them; then, where a
 * page gives one, its title with its controls on the same line.
 */
export function AstroStrip({ kicker, title, children }: { kicker?: string; title?: string; children?: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const on = (href: string) => (href === "/reports" ? REPORTS.includes(path) : href === "/astrology" ? CHART.includes(path) : path === href);
  const back = () => {
    if (window.history.length > 1) router.back();
    else router.push("/legacy" as never);
  };
  return (
    <header className="flex flex-col gap-2 pb-3 border-b border-[rgba(255,255,255,0.07)]">
      <div className="flex items-center gap-2 min-w-0">
        <button type="button" onClick={back} aria-label="Back" title="Back" className="grid place-items-center shrink-0 w-8 h-8 rounded-full border border-line-ctrl bg-transparent text-ink-2 hover:text-ink-1 hover:border-line-lime cursor-pointer">
          ‹
        </button>
        <nav aria-label="Astrology" className="flex-1 min-w-0 overflow-x-auto [scrollbar-width:none] -my-1 py-1">
          <ul className="m-0 p-0 list-none flex gap-2 desk:grid desk:grid-cols-4">
            {VIEWS.map((v) => {
              const here = on(v.href);
              return (
                <li key={v.href} className="flex-none desk:min-w-0">
                  <Link
                    href={v.href as never}
                    aria-current={here ? "page" : undefined}
                    className={`group no-underline flex items-center gap-2.5 h-full rounded-[16px] border px-2.5 py-1.5 desk:px-3 desk:py-2.5 transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-[2px] ${here ? "" : "border-[rgba(255,255,255,0.08)] bg-[rgba(5,8,7,0.55)] hover:border-[rgba(255,255,255,0.2)]"}`}
                    style={here ? { borderColor: v.tint, background: `radial-gradient(120% 140% at 0% 0%, ${v.tint}2e, transparent 65%), rgba(5,8,7,0.7)`, boxShadow: `0 0 24px -8px ${v.tint}, inset 0 0 0 1px ${v.tint}33` } : undefined}
                  >
                    <span
                      aria-hidden="true"
                      className="grid place-items-center shrink-0 w-7 h-7 desk:w-9 desk:h-9 rounded-full text-[15px] desk:text-[19px] leading-none border"
                      style={{ color: v.tint, borderColor: `${v.tint}${here ? "aa" : "44"}`, background: `${v.tint}${here ? "22" : "0d"}`, textShadow: here ? `0 0 12px ${v.tint}` : undefined }}
                    >
                      {v.glyph}
                    </span>
                    <span className="min-w-0 flex flex-col">
                      <span className={`whitespace-nowrap text-tiny desk:text-small font-semibold leading-tight ${here ? "" : "text-ink-2 group-hover:text-ink-1"}`} style={here ? { color: v.tint } : undefined}>
                        {v.label}
                      </span>
                      <span className="hidden desk:block truncate text-micro text-ink-4 leading-tight mt-0.5">{v.line}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
      <p className="m-0 text-micro text-ink-4 desk:text-right">{PRIVACY}</p>
      {title && (
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            {kicker && (
              <p className="m-0 mb-1 text-micro uppercase tracking-[0.18em] text-ink-4">
                <span aria-hidden="true" className="text-primary">
                  ◆{" "}
                </span>
                {kicker}
              </p>
            )}
            <h1 className="display m-0 text-[clamp(1.9rem,3.4vw,2.6rem)] leading-none tracking-[0.02em] [text-wrap:balance]">{title}</h1>
          </div>
          {children}
        </div>
      )}
    </header>
  );
}
