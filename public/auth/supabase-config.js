// ===================== Supabase configuration =====================
//
// Two values from your Supabase dashboard:
//   Project Settings -> API -> Project URL, and the "anon / public" key.
//
// The anon key is DESIGNED to be public. It identifies the project and carries
// no privileges of its own; what a request may actually read or write is
// decided by the Row Level Security policies in supabase/migrations/. Never put
// the service_role key here, that one bypasses RLS entirely and must only ever
// live on a server.
//
// On the site the calculator's page hands over NEXT_PUBLIC_SUPABASE_URL and
// NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY from .env.local
// (src/components/calculator/CalcBoot.tsx), so there is nothing to fill in
// here. While they are placeholders, logging in is off and the calculator
// says so.

var SUPABASE_URL = (window.__cyphersSupabase && window.__cyphersSupabase.url) || "https://YOUR-PROJECT-REF.supabase.co"
var SUPABASE_ANON_KEY = (window.__cyphersSupabase && window.__cyphersSupabase.key) || "YOUR-PUBLISHABLE-KEY"

// Where Supabase should send users back to after Discord sign-in or after
// clicking a password-reset link. Derived from wherever the site is served, so
// it works on localhost and on cyphers.news without editing.
function authSiteUrl(path) {
	if (path && path.charAt(0) === "/") return window.location.origin + path // a page of the site
	var base = window.location.origin + window.location.pathname.replace(/\/[^\/]*$/, "/")
	return base + (path || "")
}

// true once real values have been filled in, used to show a clear message
// instead of failing with an opaque network error
function authIsConfigured() {
	return SUPABASE_URL.indexOf("YOUR-PROJECT-REF") === -1 &&
	       SUPABASE_ANON_KEY.indexOf("YOUR-PUBLISHABLE") === -1
}
