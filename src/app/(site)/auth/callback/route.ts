import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { loadProfile } from "@/lib/profile";
import { safeNext } from "@/lib/next-path";
import { siteOrigin } from "@/lib/site";
import { fromThisSite } from "@/lib/http/guard";
import { EMAIL_LINK_COOKIE, EMAIL_LINK_PARAM, emailLinkIsFromHere, isEmailLinkType } from "@/lib/auth/email-link";

/**
 * Where every auth link lands: OAuth, email confirmation, magic links and
 * password resets. Turns the code into a session cookie, then sends the
 * member on, via the username step if they have not chosen one yet.
 *
 * A ?code (OAuth, and email links in the PKCE flow) only works in the
 * browser that started it, so it is redeemed at once. A ?token_hash works
 * in any browser, so a link made for someone else's account could sign a
 * visitor in to it unseen (login CSRF). It is redeemed at once only in the
 * browser that asked for the email (lib/auth/email-link.ts); anywhere else
 * /auth/confirm asks first and posts it back here. That also keeps email
 * scanners that open links from using up the one-time token.
 */
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const origin = siteOrigin(url.origin);
  const dest = safeNext(url.searchParams.get("next"));
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");

  const fromHere = emailLinkIsFromHere(request.cookies.get(EMAIL_LINK_COOKIE)?.value, url.searchParams.get(EMAIL_LINK_PARAM));
  if (!code && tokenHash && isEmailLinkType(type) && !fromHere) {
    const ask = new URLSearchParams({ token_hash: tokenHash, type, next: dest });
    return NextResponse.redirect(`${origin}/auth/confirm?${ask}`, 303);
  }

  const supabase = await supabaseServer();
  let failure: string | null = null;

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    failure = error?.message ?? null;
  } else if (tokenHash && isEmailLinkType(type)) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    failure = error?.message ?? null;
  } else {
    failure = url.searchParams.get("error_description") ?? url.searchParams.get("error") ?? "No code returned";
  }

  if (failure) {
    // A confirmation link opened in a different browser from the sign-up: the
    // address is confirmed, but the code can only be redeemed where it started.
    if (code && /code verifier|flow state|pkce/i.test(failure)) {
      return NextResponse.redirect(`${origin}/login?notice=confirmed&next=${encodeURIComponent(dest)}`);
    }
    return failed(origin, failure);
  }
  return onward(supabase, origin, dest);
}

/** The "Continue" button on /auth/confirm: a same-site form post with the link's token. */
export async function POST(request: NextRequest) {
  const origin = siteOrigin(new URL(request.url).origin);
  if (!fromThisSite(request)) return NextResponse.redirect(`${origin}/auth/error?reason=failed`, 303);
  const form = await request.formData().catch(() => null);
  const tokenHash = form?.get("token_hash");
  const type = form?.get("type");
  const next = form?.get("next");
  const dest = safeNext(typeof next === "string" ? next : null);
  if (typeof tokenHash !== "string" || !tokenHash || typeof type !== "string" || !isEmailLinkType(type)) {
    return NextResponse.redirect(`${origin}/auth/error?reason=expired`, 303);
  }

  const supabase = await supabaseServer();
  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
  if (error) return failed(origin, error.message);
  return onward(supabase, origin, dest);
}

/** The page names one of a few known causes; the provider's own words stay in the server log. */
function failed(origin: string, failure: string): NextResponse {
  console.error("auth callback failed:", failure);
  const reason = /expired|invalid|already been used|not found/i.test(failure) ? "expired" : /denied|cancel/i.test(failure) ? "denied" : "failed";
  return NextResponse.redirect(`${origin}/auth/error?reason=${reason}`, 303);
}

/** Signed in: on to where the link was going, via the username step if there is no username yet. */
async function onward(supabase: Awaited<ReturnType<typeof supabaseServer>>, origin: string, dest: string): Promise<NextResponse> {
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  const profile = user ? await loadProfile(supabase, user.id) : null;
  const res =
    user && !profile?.username
      ? NextResponse.redirect(`${origin}/welcome?next=${encodeURIComponent(dest)}`, 303)
      : NextResponse.redirect(`${origin}${dest}`, 303);
  res.cookies.set(EMAIL_LINK_COOKIE, "", { path: "/auth", maxAge: 0 });
  return res;
}
