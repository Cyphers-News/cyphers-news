"use client";

import Link from "next/link";
import { RainOnContext, setMobileRain } from "./mobile-rain";
import { useContext, useEffect, useState, type MouseEvent, type ReactNode } from "react";

// each row lights the brand's lime as the pointer reaches it, as the arrow and the reaction pills do
const row =
  "w-full flex items-center gap-2.5 rounded-tile px-3 py-2 text-left text-small text-ink-2! no-underline bg-transparent border-0 cursor-pointer transition-[background-color,color,box-shadow] hover:bg-[rgba(162,255,87,0.12)] hover:text-[#a2ff57]! hover:shadow-[inset_0_0_0_1px_rgba(162,255,87,0.45)] focus-visible:bg-[rgba(162,255,87,0.12)] focus-visible:text-[#a2ff57]!";

/**
 * The member's picture in the top bar and the menu behind the small arrow
 * beside it: Settings, Privacy (Settings opened at its Privacy section,
 * added 16 Dec), then Log out. On the site's pages Log out posts to
 * /auth/signout; on the calculator's page it is the calculator's own sign-out
 * (`onSignOut`), and Settings opens over the calculator when `onSettings` is
 * given (with the section to open, for Privacy), as the bar's other pages do. `children` is the picture and name,
 * a link to the profile.
 */
export function AccountMenu({
  children,
  onSignOut,
  onSettings,
  fullLoad = false,
}: {
  children: ReactNode;
  onSignOut?: (e: MouseEvent) => void;
  onSettings?: (section?: string) => void;
  fullLoad?: boolean;
}) {
  const raining = useContext(RainOnContext);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onPress = (e: PointerEvent) => {
      if (!(e.target as Element | null)?.closest("[data-account]")) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPress);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPress);
    };
  }, [open]);

  const toSettings = (section?: string) => (e: MouseEvent) => {
    setOpen(false);
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (onSettings) {
      e.preventDefault();
      onSettings(section);
    } else if (section && window.location.pathname === "/settings") {
      // already in Settings: switch its section in place (its own way, so the page does not jump; see SettingsView)
      e.preventDefault();
      window.history.replaceState(window.history.state, "", `/settings#${section}`);
      window.dispatchEvent(new Event("cyphers:settings-section"));
    }
  };
  const settingsLink = { href: "/settings", role: "menuitem", onClick: toSettings(), className: row };
  // typed routes know /settings, not its #sections
  const privacyLink = { href: "/settings#privacy" as "/settings", role: "menuitem", onClick: toSettings("privacy"), className: row };

  return (
    <div data-account className="relative flex items-center">
      {children}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Your account: Settings, Privacy, Log out"
        title="Settings, Privacy, Log out"
        className={`group inline-flex items-center justify-center h-12 min-w-11 pl-1 pr-2.5 text-tiny bg-transparent border-0 cursor-pointer transition-colors ${open ? "text-primary" : "text-ink-2 hover:text-[#a2ff57] focus-visible:text-[#a2ff57]"}`}
      >
        {/* a whole 44px target, with a soft round chip so it reads as a button, not a stray glyph; it lights the brand's lime on hover, as the reaction pills do */}
        <span
          aria-hidden="true"
          className={`inline-flex items-center justify-center w-7 h-7 rounded-full transition-[transform,background-color,box-shadow] ${open ? "rotate-180 bg-raised" : "group-hover:bg-[rgba(162,255,87,0.14)] group-hover:shadow-[inset_0_0_0_1px_rgba(162,255,87,0.55),0_0_14px_-4px_rgba(162,255,87,0.65)] group-focus-visible:bg-[rgba(162,255,87,0.14)]"}`}
        >
          ▾
        </span>
      </button>
      {open && (
        <div data-panel="account" role="menu" aria-label="Your account" className="absolute top-12 right-0 z-50 w-[190px] p-2 border border-line bg-page-base shadow-float rounded-b-tile">
          {fullLoad ? (
            <a {...settingsLink}>
              <GearIcon />
              Settings
            </a>
          ) : (
            <Link {...settingsLink}>
              <GearIcon />
              Settings
            </Link>
          )}
          <button
            type="button"
            role="menuitemcheckbox"
            aria-label="Rain"
            aria-checked={raining}
            onClick={() => setMobileRain(raining ? "off" : "on")}
            className={`${row} desk:hidden min-h-12`}
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="M5 4v6m0 4v3m7-15v3m0 4v12m7-16v8m0 4v2" />
            </svg>
            Rain
            <span aria-hidden="true" className={`ml-auto flex items-center gap-2 text-tiny ${raining ? "text-primary" : "text-ink-2"}`}>
              {raining ? "On" : "Off"}
              <span className={`inline-flex w-10 h-6 p-1 rounded-full motion-safe:transition-colors ${raining ? "bg-primary" : "bg-white/20"}`}>
                <span className={`size-4 rounded-full motion-safe:transition-transform ${raining ? "translate-x-4 bg-black" : "bg-white"}`} />
              </span>
            </span>
          </button>
          {fullLoad ? (
            <a {...privacyLink}>
              <LockIcon />
              Privacy
            </a>
          ) : (
            <Link {...privacyLink}>
              <LockIcon />
              Privacy
            </Link>
          )}
          {/* no Admin row here: admins have the gold Admin bubble in the top bar (AdminBubble.tsx) */}
          <div aria-hidden="true" className="my-1 h-px bg-line" />
          {onSignOut ? (
            <button
              type="button"
              role="menuitem"
              onClick={(e) => {
                setOpen(false);
                onSignOut(e);
              }}
              className={row}
            >
              <ExitIcon />
              Log out
            </button>
          ) : (
            <form action="/auth/signout" method="post" className="contents">
              <button type="submit" role="menuitem" className={row}>
                <ExitIcon />
                Log out
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="block shrink-0">
      <path d="M12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6z" />
      <path d="M12 5.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13z" />
      <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="block shrink-0">
      <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
      <path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3" />
    </svg>
  );
}

function ExitIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="block shrink-0">
      <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" />
      <path d="M10 16l-4-4 4-4M6 12h10" />
    </svg>
  );
}
