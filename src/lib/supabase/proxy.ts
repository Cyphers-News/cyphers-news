import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { cookieOptions, databaseReady, env } from "@/lib/env";

/**
 * Refreshes the Supabase session cookie on every request src/proxy.ts runs
 * on. When it writes new cookies, the library also hands over headers that
 * keep the response out of shared caches (Cache-Control: private, no-store);
 * they go on the response with the cookies, so a member's refreshed session
 * is never stored for someone else (PLAT-L1).
 */
export async function refreshSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  if (!databaseReady) return response; // no database, no session to refresh

  const supabase = createServerClient(env.supabaseUrl, env.supabaseKey, {
    cookieOptions,
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(toSet, headers) {
        for (const { name, value } of toSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
        for (const [key, value] of Object.entries(headers ?? {})) response.headers.set(key, value);
      },
    },
  });

  // getClaims validates the JWT locally and triggers a refresh when it is close to expiry.
  await supabase.auth.getClaims();
  return response;
}
