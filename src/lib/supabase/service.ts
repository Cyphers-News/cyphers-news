import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { databaseReady, env } from "@/lib/env";

/**
 * The server's own Supabase client, with the secret service key, for the
 * few jobs members must not be able to do themselves: putting a held
 * picture in the private review bucket, and copying or deleting pictures
 * when an admin decides. Route handlers only; never import this from a
 * client component. The key is read from SUPABASE_SECRET_KEY (or the older
 * SUPABASE_SERVICE_ROLE_KEY), set by the site's owner on the host; it is
 * never in the repository.
 *
 * Null when no key is set: uploads are then refused, and the moderation
 * page says the key is missing.
 */
export function supabaseService(): SupabaseClient | null {
  if (typeof window !== "undefined") throw new Error("supabaseService is server-only");
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key || !databaseReady) return null;
  return createClient(env.supabaseUrl, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export const REVIEW_BUCKET = "picture-review";
export const PUBLIC_BUCKET = "avatars";
