"use client";

import { useEffect, useId, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { USERNAME_MAX, normalizeUsername, usernameShapeProblem } from "@/lib/username";
import { fieldLabel, hintClass, inputClass, labelClass } from "@/components/form-styles";

export type UsernameStatus = "idle" | "checking" | "ok" | "problem";

type Props = {
  value: string;
  onChange: (value: string) => void;
  /** Reports whether the current value may be submitted. */
  onStatus: (status: UsernameStatus, problem: string | null) => void;
  autoFocus?: boolean;
};

/** The database's answer for one normalized name: null means free. */
type Verdict = { name: string; reason: string | null; unchecked?: boolean };

/**
 * Username input with live availability. Shape rules run locally; reserved
 * and taken names are answered by the database (public.username_check, which
 * is callable before sign-in and returns only a message, never an id).
 */
export function UsernameField({ value, onChange, onStatus, autoFocus }: Props) {
  const id = useId();
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const latest = useRef(onStatus);
  useEffect(() => {
    latest.current = onStatus;
  }, [onStatus]);

  // Everything except the network answer is derived from the value itself.
  const name = normalizeUsername(value);
  const shape = name ? usernameShapeProblem(name) : null;
  let status: UsernameStatus;
  let problem: string | null = null;
  if (!name) status = "idle";
  else if (shape) [status, problem] = ["problem", shape];
  else if (verdict?.name === name) [status, problem] = [verdict.reason ? "problem" : "ok", verdict.reason];
  else status = "checking";

  useEffect(() => {
    latest.current(status, problem);
  }, [status, problem]);

  useEffect(() => {
    if (status !== "checking") return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const { data, error } = await supabaseBrowser().rpc("username_check", { p_name: name });
      if (cancelled) return;
      // A failed check is not a verdict: let the submit try, the database decides anyway.
      setVerdict({ name, reason: error ? null : ((data as string | null) ?? null), unchecked: Boolean(error) });
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [status, name]);

  return (
    <label htmlFor={id} className={labelClass}>
      <span className={fieldLabel}>Username</span>
      <input
        id={id}
        type="text"
        autoComplete="username"
        autoCapitalize="off"
        spellCheck={false}
        required
        maxLength={USERNAME_MAX}
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={status === "problem"}
        aria-describedby={`${id}-hint`}
        className={inputClass}
      />
      <span id={`${id}-hint`} className={`${hintClass} min-h-[1.4em]`} aria-live="polite">
        {status === "problem" && <span className="text-danger-text">{problem}</span>}
        {status === "checking" && <span>Checking…</span>}
        {status === "ok" && (verdict?.unchecked ? <span>This name could not be checked yet.</span> : <span className="text-ok-text">Available.</span>)}
        {status === "idle" && <span>2 to 32 characters: letters, numbers, spaces, dots, dashes, underscores.</span>}
      </span>
    </label>
  );
}
