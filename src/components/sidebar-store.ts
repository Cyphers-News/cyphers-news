import { useSyncExternalStore } from "react";

/**
 * Whether the Spine is out over the calculator's page (nav/Spine.tsx,
 * variant drawer). It pops out from the left and the page
 * moves aside for it (html.sidebarOut sets the page's left inset, in
 * globals.css for the site and platform.css for the calculator; on a phone
 * the inset is nought and the list lies over the page). It stays out,
 * across the pages picked from it and across page loads, until its close
 * button or the arrow is pressed or Escape is hit. The state is kept in
 * localStorage so the calculator's full page loads, and a return visit, find
 * it as it was left: the root layout marks <html> from it before the first
 * paint. Read through useSyncExternalStore so the server render and the
 * first client render agree (closed), after which the stored state applies.
 */
const EVENT = "cyphers:sidebar";
const KEY = "cyphers:sidebar";

function stored(): boolean {
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

let open = typeof window !== "undefined" && stored();

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}

export function setSidebar(next: boolean) {
  if (open === next) return;
  open = next;
  document.documentElement.classList.toggle("sidebarOut", next);
  try {
    if (next) window.localStorage.setItem(KEY, "1");
    else window.localStorage.removeItem(KEY);
  } catch {
    // private mode or storage full: the state still holds for this page
  }
  window.dispatchEvent(new Event(EVENT));
}

export function toggleSidebar() {
  setSidebar(!open);
}

export function useSidebar(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => open,
    () => false,
  );
}
