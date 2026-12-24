"use client";

import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { env, NO_DATABASE } from "@/lib/env";
import { Turnstile } from "@/components/Turnstile";
import { alertClass, fieldLabel, inputClass as input, labelClass, primaryBtn, successClass } from "@/components/form-styles";
import g from "@/components/auth/gate.module.css";
import { emailLinkReturn } from "@/lib/auth/email-link";

export function ForgotForm() {
  const [email, setEmail] = useState("");
  const [captcha, setCaptcha] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const origin = env.siteUrl || window.location.origin;
    const { error } = await supabaseBrowser().auth.resetPasswordForEmail(email.trim(), {
      redirectTo: emailLinkReturn(origin, "/reset-password"),
      captchaToken: captcha || undefined,
    });
    setBusy(false);
    if (error) return setError(friendly(error.message));
    // Supabase answers the same way whether or not the address has an account, and so does this.
    setSentTo(email.trim());
  }

  if (sentTo) {
    return (
      <p role="status" className={`${successClass} m-0`}>
        If an account uses {sentTo}, a reset link is on its way. Open it on this device, and check your spam folder if it
        doesn&apos;t arrive in a few minutes.
      </p>
    );
  }

  return (
    <form onSubmit={send} className="flex flex-col gap-[14px]">
      <label className={labelClass}>
        <span className={fieldLabel}>Email</span>
        <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={input} />
      </label>
      <Turnstile siteKey={env.turnstileSiteKey} onToken={setCaptcha} />
      <button type="submit" disabled={busy || !email} className={`${primaryBtn} ${g.submit}`}>
        {busy ? "Sending…" : "Send reset link"}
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
  if (message === NO_DATABASE) return message;
  const m = message.toLowerCase();
  if (m.includes("captcha")) return "The bot check did not pass. Reload and try again.";
  if (m.includes("rate limit") || m.includes("too many") || m.includes("security purposes")) {
    return "Too many reset emails. Wait a few minutes and try again.";
  }
  if (m.includes("invalid") && m.includes("email")) return "That email address does not look right.";
  return "The reset email could not be sent. Try again in a moment.";
}
