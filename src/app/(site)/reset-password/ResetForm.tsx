"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { PASSWORD_MIN, passwordProblem } from "@/lib/username";
import { alertClass, fieldLabel, hintClass, inputClass as input, labelClass, primaryBtn, secondaryBtn, successClass } from "@/components/form-styles";
import g from "@/components/auth/gate.module.css";

type Stage = "checking" | "ask" | "ready" | "invalid" | "done";
type Session = { access_token: string; refresh_token: string };

/**
 * Sets the new password for the member the reset link signed in. Links sent
 * from this site arrive already signed in, through /auth/callback. Links sent
 * by the calculator's older pages land on /reset-password.html, which
 * redirects here, and carry the session in the address. A ?code works only
 * in the browser that asked for it, and the client redeems it on its own. A
 * #access_token works in any browser, so a link made with somebody else's
 * would sign the visitor in to their account unseen (login CSRF): nothing
 * happens with one until the visitor says so, as on /auth/confirm.
 */
export function ResetForm() {
  const [stage, setStage] = useState<Stage>("checking");
  const [carried, setCarried] = useState<Session | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      const supabase = supabaseBrowser();
      const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      const failed = hash.get("error") || hash.get("error_code") || new URLSearchParams(window.location.search).get("error");
      const access = hash.get("access_token");
      const refresh = hash.get("refresh_token");
      if (access || failed) window.history.replaceState(null, "", window.location.pathname);
      // the token says whose it is, but anyone can write one that says anything: the page names nobody until it has taken
      if (access && refresh) {
        setCarried({ access_token: access, refresh_token: refresh });
        return setStage("ask");
      }
      const { data } = await supabase.auth.getUser();
      if (!live) return;
      // development runs this twice, and the second time the address is clean already: a question that is up stays up
      if (failed || !data.user) return setStage((s) => (s === "ask" ? s : "invalid"));
      setEmail(data.user.email ?? null);
      setStage((s) => (s === "ask" ? s : "ready"));
    })();
    return () => {
      live = false;
    };
  }, []);

  /** The visitor asked for this email: sign this browser in. A link whose session will not take is invalid, whoever is signed in already. */
  async function goOn() {
    if (!carried || busy) return;
    setBusy(true);
    // it throws, instead of answering, at a token that is not one at all
    const taken = await supabaseBrowser().auth.setSession(carried).catch(() => null);
    setBusy(false);
    setCarried(null);
    if (!taken || taken.error || !taken.data.user) return setStage("invalid");
    setEmail(taken.data.user.email ?? null);
    setStage("ready");
  }

  async function notMe() {
    await supabaseBrowser().auth.signOut();
    window.location.assign("/forgot-password");
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const weak = passwordProblem(password);
    if (weak) return setError(weak);
    if (confirm !== password) return setError("The two passwords don't match.");
    setBusy(true);
    const { error } = await supabaseBrowser().auth.updateUser({ password });
    setBusy(false);
    if (error) return setError(friendly(error.message));
    setStage("done");
  }

  if (stage === "checking") return <p className={`${hintClass} m-0`}>Checking your reset link…</p>;

  if (stage === "ask") {
    return (
      <div className="flex flex-col gap-[14px]">
        <p className={g.lede}>This link signs this browser in so you can choose a new password.</p>
        <p className="m-0 text-small text-ink-3">
          Only continue if you asked Cyphers for this email just now. If someone sent you this link, close this page: it would sign you in to their
          account, not yours.
        </p>
        <button type="button" onClick={() => void goOn()} disabled={busy} className={`${primaryBtn} ${g.submit}`}>
          {busy ? "One moment…" : "Continue"}
        </button>
        <Link href="/" className={`${secondaryBtn} ${g.submit} no-underline text-center`}>
          Cancel
        </Link>
      </div>
    );
  }

  if (stage === "invalid") {
    return (
      <div className="flex flex-col gap-[14px]">
        <p role="alert" className={`${alertClass} m-0`}>
          This reset link is invalid, has expired or was already used. Ask for a new one.
        </p>
        <Link href="/forgot-password" className={`${primaryBtn} ${g.submit} text-center no-underline text-on-primary! hover:text-on-primary!`}>
          Send a new link
        </Link>
      </div>
    );
  }

  if (stage === "done") {
    return (
      <div className="flex flex-col gap-[14px]">
        <p role="status" className={`${successClass} m-0`}>
          Your password is changed, and you&apos;re logged in.
        </p>
        <Link href="/" className={`${primaryBtn} ${g.submit} text-center no-underline text-on-primary! hover:text-on-primary!`}>
          Go to the calculator
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-[14px]">
      {email && (
        <p className="text-small text-ink-3 m-0">
          For {email}.{" "}
          {/* a reset link made for someone else's account signs you in to theirs: say whose, and offer a way out */}
          <button type="button" onClick={() => void notMe()} className="bg-transparent border-0 p-0 text-small text-ink-2 underline cursor-pointer">
            Not you? Log out
          </button>
        </p>
      )}
      <label className={labelClass}>
        <span className={fieldLabel}>New password</span>
        <input type="password" autoComplete="new-password" required minLength={PASSWORD_MIN} value={password} onChange={(e) => setPassword(e.target.value)} className={input} />
      </label>
      <label className={labelClass}>
        <span className={fieldLabel}>Type it again</span>
        <input type="password" autoComplete="new-password" required minLength={PASSWORD_MIN} value={confirm} onChange={(e) => setConfirm(e.target.value)} className={input} />
      </label>
      <p className={`${hintClass} m-0`}>At least {PASSWORD_MIN} characters, with an uppercase letter, a lowercase letter and a number.</p>
      <button type="submit" disabled={busy || !password || !confirm} className={`${primaryBtn} ${g.submit}`}>
        {busy ? "Saving…" : "Save new password"}
      </button>
      {error && (
        <p role="alert" className={`${alertClass} m-0`}>
          {error}
        </p>
      )}
    </form>
  );
}

function friendly(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("different from the old")) return "Choose a password you haven't used here before.";
  if (m.includes("weak") || m.includes("pwned") || m.includes("breach")) {
    return "That password has appeared in a data breach. Please choose a different one.";
  }
  if (m.includes("session") || m.includes("jwt") || m.includes("expired")) {
    return "Your reset link has expired. Ask for a new one from the forgot password page.";
  }
  if (m.includes("password")) return message;
  return "The new password could not be saved. Try again in a moment.";
}
