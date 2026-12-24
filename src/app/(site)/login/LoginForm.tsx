"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { noteSignInIntent } from "@/lib/local-owner";
import { env } from "@/lib/env";
import { Turnstile } from "@/components/Turnstile";
import { safeNext } from "@/lib/next-path";
import { alertClass, discordBtn, fieldLabel, inputClass as input, labelClass, oauthBtn, primaryBtn } from "@/components/form-styles";
import { GateOr } from "@/components/auth/Gate";
import g from "@/components/auth/gate.module.css";
import { DiscordMark } from "@/components/DiscordMark";

type Provider = "google" | "discord";

export function LoginForm() {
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
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [captcha, setCaptcha] = useState("");
  const [busy, setBusy] = useState<"password" | Provider | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function signInWithPassword(e: React.FormEvent) {
    e.preventDefault();
    setBusy("password");
    setError(null);
    const supabase = supabaseBrowser();
    noteSignInIntent();
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
      options: captcha ? { captchaToken: captcha } : undefined,
    });
    if (error) {
      setError(friendly(error.message));
      setBusy(null);
      return;
    }
    router.push(`/welcome?next=${encodeURIComponent(next)}`);
    router.refresh();
  }

  async function signInWith(provider: Provider) {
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

  return (
    <div className="flex flex-col gap-[14px]">
      <div className={g.oauth}>
        <button
          type="button"
          onClick={() => signInWith("discord")}
          disabled={busy !== null}
          aria-label="Continue with Discord"
          className={`${discordBtn} ${g.tile}`}
        >
          <DiscordMark /> Discord
        </button>
        <button
          type="button"
          onClick={() => signInWith("google")}
          disabled={busy !== null}
          aria-label="Continue with Google"
          className={`${oauthBtn} ${g.tile}`}
        >
          Google
        </button>
      </div>

      <GateOr />

      <form onSubmit={signInWithPassword} className="flex flex-col gap-[14px]">
        <label className={labelClass}>
          <span className={fieldLabel}>Email</span>
          <input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={input}
          />
        </label>
        <label className={labelClass}>
          <span className={fieldLabel}>Password</span>
          <input
            type="password"
            autoComplete="current-password"
            required
            minLength={10}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={input}
          />
        </label>
        <Turnstile siteKey={env.turnstileSiteKey} onToken={setCaptcha} />
        <button type="submit" disabled={busy !== null} className={`${primaryBtn} ${g.submit}`}>
          {busy === "password" ? "Logging in…" : "Log in"}
        </button>
        <Link className={g.quiet} href="/forgot-password">
          Forgot your password?
        </Link>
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
  if (m.includes("invalid login credentials")) return "That email and password don't match.";
  if (m.includes("captcha")) return "The bot check did not pass. Reload and try again.";
  if (m.includes("email not confirmed")) return "Confirm your email first, then log in.";
  return message;
}
