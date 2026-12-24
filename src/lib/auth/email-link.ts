/*
 * Email links that sign a browser in (confirmation, reset, magic link) and
 * carry a token_hash work in any browser. So a link made for someone
 * else's account, sent to you, could sign you in to their account without
 * a click of yours (login CSRF). The browser that asks for an
 * email gets this short-lived cookie; /auth/callback signs a link in at
 * once only where it is set, and anywhere else asks first (/auth/confirm).
 *
 * The cookie holds a random code that is also put in the link's return
 * address (?ask=), and the two must match (pre-launch review, 16 Dec): a
 * bare "an email was asked for here" flag would let any token_hash link,
 * someone else's included, sign this browser in for a day after the member
 * opened their own email on another device.
 */

export const EMAIL_LINK_COOKIE = "cy_email_link";

/** Kinds of email link Supabase sends with a token_hash. */
export const EMAIL_LINK_TYPES = ["signup", "invite", "magiclink", "recovery", "email_change", "email"] as const;
export type EmailLinkType = (typeof EMAIL_LINK_TYPES)[number];

export function isEmailLinkType(t: string | null | undefined): t is EmailLinkType {
  return !!t && (EMAIL_LINK_TYPES as readonly string[]).includes(t);
}

/** The query parameter on /auth/callback that carries the browser's code. */
export const EMAIL_LINK_PARAM = "ask";

const CODE = /^[0-9a-f]{32}$/;

/**
 * In the browser, just before asking Supabase to send an email link: keeps
 * a fresh random code in the cookie and answers the /auth/callback address
 * for the email's link to return to, with that code and `next` in it.
 */
export function emailLinkReturn(origin: string, next: string): string {
  const back = new URLSearchParams({ next });
  try {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    const code = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${EMAIL_LINK_COOKIE}=${code}; Max-Age=86400; Path=/auth; SameSite=Lax${secure}`;
    back.set(EMAIL_LINK_PARAM, code);
  } catch {
    // no cookie: the link still works, with one extra click
  }
  return `${origin}/auth/callback?${back}`;
}

/** On the server: the link came back to the browser that asked for it. */
export function emailLinkIsFromHere(cookie: string | undefined, asked: string | null): boolean {
  return !!cookie && !!asked && CODE.test(cookie) && cookie === asked;
}
