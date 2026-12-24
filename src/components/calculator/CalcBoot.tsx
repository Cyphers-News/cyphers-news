"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClientOptions } from "@supabase/supabase-js";
import { useEffect } from "react";
import { cookieOptions, databaseReady, env } from "@/lib/env";

/* what the calculator's auth.js passes: its fetch wrapper and its session settings */
type ClientOptions = Pick<SupabaseClientOptions<"public">, "global" | "auth">;
type ClientFactory = (url: string, key: string, options?: ClientOptions) => ReturnType<typeof createBrowserClient>;

declare global {
  interface Window {
    /** Read by the calculator's auth.js: a Supabase client whose session is the site's (cookies), not its own. */
    __cyphersCreateClient?: ClientFactory;
    /** Read by public/auth/supabase-config.js: the database's address and public key, when they are set. */
    __cyphersSupabase?: { url: string; key: string };
    /** Set once the calculator's scripts have been added to this document. */
    __cyphersCalcBooted?: boolean;
  }
}

/**
 * The calculator's scripts, in the order its index.html loads them. Its
 * bundled Supabase library is left out: auth.js takes the client from the
 * factory below instead. platform-hold.js and platform.js are the platform's
 * two additions, first and last, and export-motion.js (Print Card GIF and
 * Video) a third; the three inline scripts of the original page live in
 * platform.js.
 */
const SCRIPTS = [
  "/lib/jquery.min.js",
  "/calc/platform-hold.js",
  "/calc/gematria.js",
  "/calc/calc.js",
  "/calc/init-variables.js",
  "/calc/ciphers.js",
  "/calc/breakdown.js",
  "/calc/highlighter.js",
  "/calc/export.js",
  "/calc/export-csv.js",
  "/calc/export-motion.js",
  "/calc/num-prop.js",
  "/calc/edit-ciphers.js",
  "/calc/date-calc.js",
  "/calc/astrology.js",
  "/calc/flat-earth.js",
  "/calc/master-decoder.js",
  "/calc/profile-tab.js",
  "/calc/profile-chart.js",
  "/calc/social-reply.js",
  "/calc/friends-tab.js",
  "/calc/forum-tab.js",
  "/calc/tour.js",
  "/calc/database.js",
  "/calc/quick-guide.js",
  "/calc/localstorage.js",
  "/calc/encoding.js",
  "/calc/encoding-ciphers.js",
  "/calc/coderain.js",
  "/calc/reset-defaults.js",
  "/auth/supabase-config.js",
  "/auth/auth.js",
  "/auth/auth-ui.js",
  "/auth/username-gate.js",
  "/auth/history-sync.js",
  "/auth/workspace-sync.js",
  "/auth/profile-features.js",
  "/auth/friends.js",
  "/auth/chat.js",
  "/auth/forum.js",
  "/auth/master-decoder-data.js",
  "/auth/tour-sync.js",
  "/auth/admin.js",
  "/calc/platform.js",
];

/**
 * Starts the calculator. It is a classic page: plain scripts with globals,
 * run once per document. They are appended with async off, so they download
 * together and run in order, the way the original's deferred scripts did.
 * Before they run, the page hands auth.js a way to make a Supabase client
 * that shares the site's login.
 */
export function CalcBoot({ preview = false }: { preview?: boolean } = {}) {
  useEffect(() => {
    const root = document.getElementById("calcRoot");
    if (!root || root.dataset.booted) return; // the same markup, already started (a repeated effect in development)
    if (window.__cyphersCalcBooted) {
      // fresh markup in a document that already ran the scripts: only a client-side
      // navigation back to / does this, and the calculator needs a fresh document
      window.location.reload();
      return;
    }
    root.dataset.booted = "1";
    window.__cyphersCalcBooted = true;
    if (databaseReady) window.__cyphersSupabase = { url: env.supabaseUrl, key: env.supabaseKey };
    window.__cyphersCreateClient = (url, key, options) => createBrowserClient(url, key, { ...options, cookieOptions, isSingleton: false });
    const scripts = preview
      ? [...SCRIPTS.slice(0, SCRIPTS.indexOf("/auth/supabase-config.js")).filter(src => !["/calc/tour.js", "/calc/quick-guide.js", "/calc/reset-defaults.js"].includes(src)), "/calc/desktop-preview.js"]
      : SCRIPTS;
    for (const src of scripts) {
      const s = document.createElement("script");
      s.src = src;
      s.async = false;
      document.body.appendChild(s);
    }
  }, [preview]);
  return null;
}
