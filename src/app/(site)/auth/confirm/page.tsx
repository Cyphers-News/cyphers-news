import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Gate } from "@/components/auth/Gate";
import { primaryBtn, secondaryBtn } from "@/components/form-styles";
import { safeNext } from "@/lib/next-path";
import { isEmailLinkType, type EmailLinkType } from "@/lib/auth/email-link";
import g from "@/components/auth/gate.module.css";

// The address carries a one-time token: never send it on to another site. "same-origin", not
// "no-referrer": a form post from a no-referrer page goes out with Origin "null".
export const metadata: Metadata = { title: "Finish signing in", robots: { index: false, follow: false }, referrer: "same-origin" };

/**
 * An email link opened in a browser that did not ask for it (another
 * device, or a link someone else made). Nothing happens until the visitor
 * presses Continue, which posts the token to /auth/callback.
 */
export default function ConfirmPage({ searchParams }: PageProps<"/auth/confirm">) {
  return (
    <Gate title="Finish signing in">
      <Suspense>
        <Body searchParams={searchParams} />
      </Suspense>
    </Gate>
  );
}

const WHAT: Record<EmailLinkType, string> = {
  signup: "This link confirms an email address and signs this browser in to its account.",
  invite: "This link accepts an invitation and signs this browser in to the new account.",
  magiclink: "This link signs this browser in to the account it was sent to.",
  email: "This link signs this browser in to the account it was sent to.",
  recovery: "This link signs this browser in so you can choose a new password.",
  email_change: "This link confirms a new email address for an account and signs this browser in to it.",
};

function one(v: string | string[] | undefined): string | null {
  return (Array.isArray(v) ? v[0] : v) ?? null;
}

async function Body({ searchParams }: { searchParams: PageProps<"/auth/confirm">["searchParams"] }) {
  const sp = await searchParams;
  const tokenHash = one(sp.token_hash);
  const type = one(sp.type);
  const next = safeNext(one(sp.next));
  if (!tokenHash || !isEmailLinkType(type)) {
    return (
      <>
        <p className={g.lede}>That link is incomplete. Ask for a new one.</p>
        <Link href="/login" className={`${secondaryBtn} ${g.submit} no-underline`}>
          Log in
        </Link>
      </>
    );
  }
  return (
    <form method="post" action="/auth/callback" className="flex flex-col gap-[14px]">
      <p className={g.lede}>{WHAT[type]}</p>
      <p className="m-0 text-small text-ink-3">
        Only continue if you asked Cyphers for this email just now. If someone sent you this link, close this page: it would sign you in to their
        account, not yours.
      </p>
      <input type="hidden" name="token_hash" value={tokenHash} />
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="next" value={next} />
      <button type="submit" className={`${primaryBtn} ${g.submit}`}>
        Continue
      </button>
      <Link href="/" className={`${secondaryBtn} ${g.submit} no-underline text-center`}>
        Cancel
      </Link>
    </form>
  );
}
