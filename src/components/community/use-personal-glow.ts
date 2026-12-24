"use client";

import { useEffect } from "react";
import { useSession } from "../session-store";
import { kept } from "../dates/kept-store";
import { dex } from "../dex/dex-store";
import { savedPhrases } from "./saved-store";

const links = { saved: "/saved", calendar: "/calendar", dex: "/almanac" };
type Shortcut = keyof typeof links;

// Only timestamps are kept here. The account lists provide both local edits
// and changes arriving from a different tab, including calculator panels.
export function usePersonalGlow(path: string) {
  const { userId } = useSession();
  useEffect(() => {
    if (!userId || window.self !== window.top) return;
    const prefix = "cyphers.seen." + userId + ".";
    const root = document.documentElement;
    const paint = (name: Shortcut, stamp: number) => {
      try {
        const key = prefix + name;
        const active = path === links[name] || (name === "dex" && path === "/diary");
        const last = localStorage.getItem(key);
        if (last === null || active) localStorage.setItem(key, String(Math.max(Number(last) || 0, stamp)));
        root.toggleAttribute("data-new-" + name, !active && last !== null && stamp > Number(last));
      } catch { /* Indicators are optional when storage is disabled. */ }
    };
    const saved = () => paint("saved", Date.parse(savedPhrases.all()[0]?.added ?? "") || 0);
    const dates = () => {
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const iso = new Date(+today - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
      paint("calendar", kept.all().reduce((max, d) => Math.max(max, Date.parse(d.updated) || 0, d.iso === iso ? +today : 0), 0));
    };
    const numbers = () => {
      let entered = 0;
      try { entered = Number(localStorage.getItem(prefix + "entered")) || 0; } catch { return; }
      paint("dex", dex.all().reduce((max, d) => Math.max(max, Date.parse(d.updated || d.added) || 0), entered));
    };
    const record = () => {
      try { localStorage.setItem(prefix + "entered", String(Date.now())); } catch { return; }
      numbers();
    };
    const changed = (e: StorageEvent) => {
      if (!e.key?.startsWith(prefix)) return;
      saved(); dates(); numbers();
    };
    const off = [savedPhrases.subscribe(saved), kept.subscribe(dates), dex.subscribe(numbers)];
    saved(); dates(); numbers();
    window.addEventListener("cyphers:dex-entered", record);
    window.addEventListener("storage", changed);
    document.addEventListener("visibilitychange", dates);
    const midnight = setInterval(dates, 60_000);
    return () => {
      off.forEach(stop => stop());
      clearInterval(midnight);
      window.removeEventListener("cyphers:dex-entered", record);
      window.removeEventListener("storage", changed);
      document.removeEventListener("visibilitychange", dates);
      for (const name of Object.keys(links)) root.removeAttribute("data-new-" + name);
    };
  }, [path, userId]);
}
