"use client";
import { StoryRing } from "./social/StoryRing";

import { useEffect, useState, useSyncExternalStore } from "react";
import { AccountMenu } from "./AccountMenu";
import { Avatar } from "./ui";

/** The member as the calculator knows them, handed over by public/calc/platform.js once its sign-in has settled. */
type CalcAuth = { signedIn: boolean; name: string; avatar: string | null };

type CalcAuthWindow = Window & {
  __cyphersCalcAuth?: CalcAuth;
  authNavSignOut?: (e: Event) => void;
};

const EVENT = "cyphers:calc-auth";
const calc = () => window as CalcAuthWindow;

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}

const slot = "inline-flex items-center gap-2 h-12 px-3 text-tiny desk:text-small whitespace-nowrap";

/** The calculator's sign-in: undefined until it has settled. */
export function useCalcAuth() {
  return useSyncExternalStore(subscribe, () => calc().__cyphersCalcAuth, () => undefined);
}

/** Kept on this browser while a member is signed in to the calculator, so the next load can draw the member's bar at once. */
const MEMBER_HINT = "cyphers:calc-member";
/** How long a sign-out has to last before the bar believes it: a token refresh can report no member for a moment. */
const SIGN_OUT_MS = 1500;

const rememberedMember = () => {
  try {
    return window.localStorage.getItem(MEMBER_HINT) === "1";
  } catch {
    return false;
  }
};
const noChange = () => () => {};

/**
 * Whether the bar on the calculator's page is drawn for a member. The
 * calculator's sign-in takes a trip to the server to settle; until it has,
 * a member who was signed in here last time gets the member's bar (packs,
 * dock, counts) rather than the visitor's line, which would make the packs
 * vanish on every load. A sign-out counts only once it has lasted
 * SIGN_OUT_MS, so a moment with no member (a token being refreshed) does not
 * take the packs away either. Only what the bar shows rides on this: every
 * page checks the member itself.
 */
export function useCalcMember(): boolean {
  const auth = useCalcAuth();
  const remembered = useSyncExternalStore(noChange, rememberedMember, () => false);
  // the sign-in said "no member" and still says so SIGN_OUT_MS later
  const [goneFor, setGoneFor] = useState<CalcAuth | null>(null);

  useEffect(() => {
    if (!auth) return;
    if (auth.signedIn) {
      try {
        window.localStorage.setItem(MEMBER_HINT, "1");
      } catch {
        // private mode: the next load waits for the sign-in instead
      }
      return;
    }
    const t = setTimeout(() => {
      if (calc().__cyphersCalcAuth?.signedIn) return;
      try {
        window.localStorage.removeItem(MEMBER_HINT);
      } catch {
        // nothing kept, nothing to clear
      }
      setGoneFor(auth);
    }, SIGN_OUT_MS);
    return () => clearTimeout(t);
  }, [auth]);

  if (!auth) return remembered;
  if (auth.signedIn) return true;
  return goneFor !== auth && remembered;
}

/**
 * The right end of the top bar on the calculator's page: Log in, or the
 * member's avatar and name, which open the profile, with Settings and Log
 * out behind the small arrow beside them (AccountMenu); Settings opens over
 * the calculator through `onPage`, as the bar's other pages do. (Presets,
 * saved CSVs and saved phrases are the calculator row's Options tab.) Drawn
 * from the calculator's sign-in, so it always agrees with the calculator
 * underneath; every other link is a full page load.
 */
export function CalcAccount({ onPage }: { onPage?: (href: string, label: string) => void } = {}) {
  const auth = useCalcAuth();
  const member = useCalcMember();

  // until the calculator's sign-in has settled (or while a sign-out may only be a refresh): the space it will take
  if (!auth || (!auth.signedIn && member)) return <span className="inline-block w-12 h-12" aria-hidden="true" />;

  if (!auth.signedIn) {
    return (
      <a href="/login" className={`${slot} text-ink-2 hover:text-ink-1`}>
        Log in
      </a>
    );
  }

  return (
    <AccountMenu fullLoad onSignOut={(e) => calc().authNavSignOut?.(e.nativeEvent)} onSettings={onPage ? (section) => onPage(section ? `/settings#${section}` : "/settings", "Settings") : undefined}>
      <a href="/profile" title="Your profile" className={`${slot} pr-1 text-ink-1 hover:text-primary max-w-[14em]`}>
        <StoryRing><Avatar src={auth.avatar} name={auth.name} size={22} /></StoryRing>
        <span className="hidden desk:inline truncate font-semibold">{auth.name}</span>
      </a>
    </AccountMenu>
  );
}
