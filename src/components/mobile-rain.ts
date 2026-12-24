import { createContext, useSyncExternalStore } from "react";

export const RainOnContext = createContext(false);

// A phone-only preference shared by the calculator and its same-origin pages.
// Keep the style and tuning intact, including when switching to desktop.
const KEY = "cyphers.mobile-rain.v1";
const EVENT = "cyphers:mobile-rain";
const QUERY = "(width < 911px)"; // tokens.css --breakpoint-desk
type Choice = "on" | "off" | null;
let memory: Choice = null;

function read(): Choice {
  if (!window.matchMedia(QUERY).matches) return null;
  try {
    const value = localStorage.getItem(KEY);
    return value === "on" || value === "off" ? value : null;
  } catch {
    return memory;
  }
}

function subscribe(refresh: () => void) {
  const media = window.matchMedia(QUERY);
  const storage = (e: StorageEvent) => {
    if (e.key === KEY || e.key === null) refresh();
  };
  media.addEventListener("change", refresh);
  window.addEventListener(EVENT, refresh);
  window.addEventListener("storage", storage);
  return () => {
    media.removeEventListener("change", refresh);
    window.removeEventListener(EVENT, refresh);
    window.removeEventListener("storage", storage);
  };
}

export function setMobileRain(choice: Choice) {
  if (!window.matchMedia(QUERY).matches) return;
  memory = choice;
  try {
    if (choice) localStorage.setItem(KEY, choice);
    else localStorage.removeItem(KEY);
  } catch {
    // Blocked storage still permits a change on this page.
  }
  window.dispatchEvent(new Event(EVENT));
}

export function useMobileRain() {
  return useSyncExternalStore(subscribe, read, () => null);
}
