"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { noteSignInIntent } from "@/lib/local-owner";
import { emailLinkReturn } from "@/lib/auth/email-link";
import { env } from "@/lib/env";
import { safeNext } from "@/lib/next-path";
import { PASSWORD_MIN, normalizeUsername, passwordProblem, usernameShapeProblem } from "@/lib/username";
import { Turnstile } from "@/components/Turnstile";
import { UsernameField, type UsernameStatus } from "@/components/UsernameField";
import { alertClass, discordBtn, fieldLabel, hintClass, infoClass, inputClass, labelClass, oauthBtn, primaryBtn } from "@/components/form-styles";
import { GateOr } from "@/components/auth/Gate";
import g from "@/components/auth/gate.module.css";
import { DiscordMark } from "@/components/DiscordMark";

type Provider = "google" | "discord";

export function SignUpForm() {
  return (
    <Suspense>
      <Form />
    </Suspense>
  );
}

function Form() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [username, setUsername] = useState("");
  const [usernameStatus, setUsernameStatus] = useState<UsernameStatus>("idle");
  const [usernameProblem, setUsernameProblem] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [captcha, setCaptcha] = useState("");
  const [busy, setBusy] = useState<"password" | Provider | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const onUsernameStatus = useCallback((status: UsernameStatus, problem: string | null) => {
    setUsernameStatus(status);
    setUsernameProblem(problem);
  }, []);

  async function signUpWithPassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const name = normalizeUsername(username);
    const shape = usernameShapeProblem(name) ?? (usernameStatus === "problem" ? usernameProblem : null);
    if (shape) return setError(shape);
    const weak = passwordProblem(password);
    if (weak) return setError(weak);

    setBusy("password");
    const supabase = supabaseBrowser();
    const origin = env.siteUrl || window.location.origin;
    noteSignInIntent();
    const back = emailLinkReturn(origin, next);
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        // The database reads this and refuses the sign-up if the name is not valid and free.
        data: { username: name },
        emailRedirectTo: back,
        captchaToken: captcha || undefined,
      },
    });
    if (error) {
      setError(friendly(error.message));
      setBusy(null);
      return;
    }
    if (data.session) {
      // Email confirmation is off for this project: the member is already signed in.
      router.push(`/welcome?next=${encodeURIComponent(next)}`);
      router.refresh();
      return;
    }
    // Confirmation on. Supabase answers the same way for a new address and an
    // address that already has an account, so this screen says nothing either way.
    setSentTo(email);
    setBusy(null);
  }

  async function signUpWith(provider: Provider) {
    setBusy(provider);
    setError(null);
    const supabase = supabaseBrowser();
    const origin = env.siteUrl || window.location.origin;
    noteSignInIntent();
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    if (error) {
      setError(friendly(error.message));
      setBusy(null);
    }
  }

  if (sentTo) {
    return (
      <div className={`${infoClass} flex flex-col gap-[0.6em]`}>
        <h2 className="font-semibold text-ink-1 m-0">Check your inbox</h2>
        <p className="m-0">
          A confirmation link is on its way to <span className="text-ink-1 font-semibold">{sentTo}</span>. Open it
          to finish creating your account, then come back here and log in.
        </p>
        <p className={`${hintClass} m-0`}>
          Nothing after a few minutes? Check spam, or try again with a different address. If that email already
          has an account, log in instead.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-[14px]">
      <div className={g.oauth}>
        <button
          type="button"
          onClick={() => signUpWith("discord")}
          disabled={busy !== null}
          aria-label="Continue with Discord"
          className={`${discordBtn} ${g.tile}`}
        >
          <DiscordMark /> Discord
        </button>
        <button
          type="button"
          onClick={() => signUpWith("google")}
          disabled={busy !== null}
          aria-label="Continue with Google"
          className={`${oauthBtn} ${g.tile}`}
        >
          Google
        </button>
      </div>

      <GateOr />

      <form onSubmit={signUpWithPassword} className="flex flex-col gap-[14px]" noValidate>
        <UsernameField value={username} onChange={setUsername} onStatus={onUsernameStatus} autoFocus />
        <label className={labelClass}>
          <span className={fieldLabel}>Email</span>
          <input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
          />
        </label>
        <label className={labelClass}>
          <span className={fieldLabel}>Password</span>
          <input
            type="password"
            autoComplete="new-password"
            required
            minLength={PASSWORD_MIN}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
          />
          <span className={hintClass}>
            At least {PASSWORD_MIN} characters, with an uppercase letter, a lowercase letter and a number.
          </span>
        </label>
        <Turnstile siteKey={env.turnstileSiteKey} onToken={setCaptcha} />
        <button
          type="submit"
          disabled={busy !== null || usernameStatus === "checking" || !email || !password}
          className={`${primaryBtn} ${g.submit}`}
        >
          {busy === "password" ? "Creating your account…" : "Create account"}
        </button>
      </form>

      {error && (
        <p role="alert" className={`${alertClass} m-0`}>
          {error}
        </p>
      )}
    </div>
  );
}

function friendly(message: string): string {
  const m = message.toLowerCase();
  if (m.startsWith("username:")) return message.slice("username:".length).trim();
  if (m.includes("already registered") || m.includes("already been registered")) {
    return "That email already has an account. Log in instead.";
  }
  if (m.includes("captcha")) return "The bot check did not pass. Reload and try again.";
  if (m.includes("weak") || m.includes("pwned") || m.includes("breach")) {
    return "That password has appeared in a data breach. Please choose a different one.";
  }
  if (m.includes("password")) return message;
  if (m.includes("invalid") && m.includes("email")) return "That email address does not look right.";
  if (m.includes("rate limit") || m.includes("too many")) return "Too many attempts. Wait a few minutes and try again.";
  return message;
}
