/*
 * A setting that was filled in. One that is missing, or still says YOUR-
 * as in .env.example, counts as not set.
 */
const filled = (value: string | undefined) => (value && !value.includes("YOUR-") ? value.trim() : "");

const url = filled(process.env.NEXT_PUBLIC_SUPABASE_URL);
const key = filled(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);

/** False in a copy of the site without a database. Everything that belongs to an account is then off. */
export const databaseReady = Boolean(url && key);

export const NO_DATABASE = "This copy of the site has no database yet, so this is switched off. See .env.example.";

/*
 * What the Supabase clients use to reach the database. Without one, every
 * request is answered here, at once, with a plain refusal: nothing leaves the
 * computer. (.invalid is an ending that no real address can have.)
 */
export const databaseFetch: typeof fetch = databaseReady
  ? (input, init) => fetch(input, init)
  : async () => Response.json({ code: "not_set_up", message: NO_DATABASE }, { status: 501 });

export const env = {
  supabaseUrl: databaseReady ? url : "https://not-set-up.invalid",
  supabaseKey: databaseReady ? key : "not-set-up",
  turnstileSiteKey: filled(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY),
  siteUrl: filled(process.env.NEXT_PUBLIC_SITE_URL),
};

/**
 * Options for every Supabase client's session cookies (the site's, the
 * server's, the proxy's and the calculator's), on top of the library's
 * own (path /, SameSite=Lax, 400 days). Secure in production, so the
 * browser never sends the session over plain http, even on a first visit
 * before the redirect to https (PLAT-I1). Left off in development, where
 * the site runs on http://localhost. The name is the library's default,
 * so every client still shares one login.
 */
export const cookieOptions = { secure: process.env.NODE_ENV === "production" };
