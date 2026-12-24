"use client";

import { createBrowserClient } from "@supabase/ssr";
import { AuthError, type SignInWithOAuthCredentials } from "@supabase/supabase-js";
import { cookieOptions, databaseFetch, databaseReady, env, NO_DATABASE } from "@/lib/env";

let client: ReturnType<typeof createBrowserClient> | undefined;

/** Browser-side Supabase client. One instance per tab. */
export function supabaseBrowser() {
  if (!client) {
    client = createBrowserClient(env.supabaseUrl, env.supabaseKey, { cookieOptions, global: { fetch: databaseFetch } });
    // the Discord and Google buttons leave the page for the database's address, so they are stopped before that
    if (!databaseReady) client.auth.signInWithOAuth = async ({ provider }: SignInWithOAuthCredentials) => ({ data: { provider, url: null }, error: new AuthError(NO_DATABASE) });
  }
  return client;
}
