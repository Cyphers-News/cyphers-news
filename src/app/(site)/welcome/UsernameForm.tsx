"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { normalizeUsername, usernameShapeProblem } from "@/lib/username";
import { UsernameField, type UsernameStatus } from "@/components/UsernameField";
import { alertClass, primaryBtn } from "@/components/form-styles";

export function UsernameForm({ userId, next }: { userId: string; next: string }) {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [status, setStatus] = useState<UsernameStatus>("idle");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onStatus = useCallback((s: UsernameStatus, p: string | null) => {
    setStatus(s);
    setProblem(p);
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const name = normalizeUsername(username);
    const shape = usernameShapeProblem(name) ?? (status === "problem" ? problem : null);
    if (shape) return setError(shape);

    setBusy(true);
    // Row Level Security limits this to the member's own row; the database
    // trigger re-checks the rules and uniqueness, so a race still ends cleanly.
    const { error } = await supabaseBrowser()
      .from("profiles")
      .update({ username: name })
      .eq("id", userId)
      .select("username")
      .single();
    if (error) {
      setError(error.message);
      setBusy(false);
      return;
    }
    router.push(next);
    router.refresh();
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-4" noValidate>
      <UsernameField value={username} onChange={setUsername} onStatus={onStatus} autoFocus />
      <button type="submit" disabled={busy || status === "checking" || !username} className={primaryBtn}>
        {busy ? "Saving…" : "Save and continue"}
      </button>
      {error && (
        <p role="alert" className={`${alertClass} m-0`}>
          {error}
        </p>
      )}
    </form>
  );
}
