import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { cookieOptions, databaseFetch, env } from "@/lib/env";

/**
 * Server-side Supabase client for Server Components, Server Actions and
 * Route Handlers. Reads the session from cookies; writes refreshed tokens
 * back when the context allows it (Server Components cannot, proxy.ts does).
 */
export async function supabaseServer() {
  const cookieStore = await cookies();
  // createServerClient subscribes to auth changes at once, and that reads the
  // clock (Date.now() in auth-js __loadSession). With cacheComponents, cookies
  // alone do not make a render request-time, so Next logged "encountered the
  // unstable value Date.now() while prerendering" on ~20 routes. A session is
  // per request anyway: say so before the client is made.
  await connection();
  return createServerClient(env.supabaseUrl, env.supabaseKey, {
    cookieOptions,
    global: { fetch: databaseFetch },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(toSet) {
        try {
          for (const { name, value, options } of toSet) cookieStore.set(name, value, options);
        } catch {
          // Called from a Server Component: proxy.ts refreshes the session instead.
        }
      },
    },
  });
}
