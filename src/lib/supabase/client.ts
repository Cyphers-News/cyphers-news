"use client";

import { createBrowserClient } from "@supabase/ssr";
import { AuthError, type SignInWithOAuthCredentials } from "@supabase/supabase-js";
import { cookieOptions, databaseFetch, databaseReady, env, NO_DATABASE } from "@/lib/env";

let client: ReturnType<typeof createBrowserClient> | undefined;

/** A change to the saved history that goes out as the page is left is finished by the browser. It takes 64 KB of that at a time. */
const send: typeof fetch = (url, init) =>
  databaseFetch(url, init && init.method !== "GET" && String(url).includes("/rest/v1/history_entries") && String(init.body ?? "").length < 16_000 ? { ...init, keepalive: true } : init);

/** Browser-side Supabase client. One instance per tab. */
export function supabaseBrowser() {
  if (!client) {
    client = createBrowserClient(env.supabaseUrl, env.supabaseKey, { cookieOptions, global: { fetch: send } });
    // the Discord and Google buttons leave the page for the database's address, so they are stopped before that
    if (!databaseReady) client.auth.signInWithOAuth = async ({ provider }: SignInWithOAuthCredentials) => ({ data: { provider, url: null }, error: new AuthError(NO_DATABASE) });
  }
  return client;
}
