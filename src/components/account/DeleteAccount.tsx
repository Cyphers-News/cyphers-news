"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Confirm } from "@/components/community/ui";
import { inputClass, miniBtn } from "@/components/form-styles";
import { emailLinkReturn } from "@/lib/auth/email-link";
import { goToCalculator } from "@/lib/calculator";
import { profile as api } from "@/lib/community/api";
import { wipeDeviceCopies } from "@/lib/device-wipe";
import { supabaseBrowser } from "@/lib/supabase/client";
import styles from "./settings.module.css";

/**
 * How long after a sign-in the delete button stays unlocked. The database
 * keeps the same rule, so it holds whatever page or script asks
 * (delete_own_account, supabase/migrations/20261217060000).
 */
const FRESH_MS = 10 * 60 * 1000;

/** Where an emailed sign-in link brings the member back to: this panel, unlocked. */
const BACK_HERE = "/settings?delete=1#delete-account";

type Me = { email: string | null; hasPassword: boolean; signedInAt: number | null };

/** The member's email, whether they have a password, and when this browser last signed in (the newest sign-in in the session's token, never a refresh). */
async function readMe(): Promise<Me | null> {
  const sb = supabaseBrowser();
  const [{ data: u }, { data: c }] = await Promise.all([sb.auth.getUser(), sb.auth.getClaims()]);
  if (!u.user) return null;
  const amr = (c?.claims.amr ?? []) as unknown[];
  const times = amr
    .map((a) => (a && typeof a === "object" ? (a as { method?: unknown; timestamp?: unknown }) : null))
    .filter((a): a is { method?: unknown; timestamp: number } => !!a && a.method !== "token_refresh" && typeof a.timestamp === "number")
    .map((a) => a.timestamp * 1000);
  return {
    email: u.user.email ?? null,
    hasPassword: (u.user.identities ?? []).some((i: { provider: string }) => i.provider === "email"),
    signedInAt: times.length ? Math.max(...times) : null,
  };
}

/** "c•••@gmail.com": enough to know which inbox, not enough for someone reading over a shoulder. */
function masked(email: string): string {
  const [name, host] = email.split("@");
  return host ? `${name.slice(0, 1)}•••@${host}` : "your email";
}

/** What deleting the account removes, shown before anything else. */
const GOES = ["Your profile and picture", "Friends", "Messages", "Lodge posts", "Saved history", "Published phrases", "Segments and comments in Movies", "The copies kept in this browser"];

/**
 * Deleting the account, in Settings > Delete account (in red), as three
 * steps so no single press on the way in can do it: (1) what goes, with a
 * pointer to the download, and Continue; (2) a check that it is really
 * you, by your password or a sign-in link sent to your email, since typing
 * a word stops nobody at a device left signed in; (3) for ten minutes after
 * that check, Delete my account, then a "last chance" press. Keep my
 * account goes back to the start at any step. The emailed link comes back
 * with ?delete=1, straight to the step after the first.
 */
export function DeleteAccount() {
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [now, setNow] = useState(() => Date.now());
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState<"check" | "link" | "delete" | null>(null);
  const [note, setNote] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  // past the first step: pressed Continue, or back from the emailed link (nothing is drawn from this before the member has loaded)
  const [started, setStarted] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("delete") === "1");

  const refresh = useCallback(() => {
    readMe().then(
      (m) => {
        setMe(m);
        setNow(Date.now());
      },
      () => setMe(null),
    );
  }, []);

  useEffect(() => {
    refresh();
    const { data } = supabaseBrowser().auth.onAuthStateChange((event: string) => {
      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED" || event === "USER_UPDATED") refresh();
    });
    // the minutes left go down, and the button locks again when they run out
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => {
      data.subscription.unsubscribe();
      clearInterval(t);
    };
  }, [refresh]);

  if (me === undefined) return <p className="m-0 text-small text-ink-3">Loading…</p>;
  if (me === null) return <p className="m-0 text-small text-ink-3">Log in to delete your account.</p>;

  const left = me.signedInAt ? me.signedInAt + FRESH_MS - now : 0;
  const unlocked = left > 0;

  async function check(e: FormEvent) {
    e.preventDefault();
    if (!me?.email || !pw) return;
    setBusy("check");
    setNote(null);
    const { error } = await supabaseBrowser().auth.signInWithPassword({ email: me.email, password: pw });
    setPw("");
    setBusy(null);
    if (error) setNote({ tone: "bad", text: /invalid/i.test(error.message) ? "That password is not right." : error.message });
    else refresh();
  }

  async function emailLink() {
    if (!me?.email) return;
    setBusy("link");
    setNote(null);
    const { error } = await supabaseBrowser().auth.signInWithOtp({
      email: me.email,
      options: { shouldCreateUser: false, emailRedirectTo: emailLinkReturn(window.location.origin, BACK_HERE) },
    });
    setBusy(null);
    setNote(
      error
        ? { tone: "bad", text: error.message }
        : { tone: "good", text: `Sent to ${masked(me.email)}. Open the link in this browser and you'll come straight back here with the last step open.` },
    );
  }

  async function remove() {
    setBusy("delete");
    setNote(null);
    try {
      await api.deleteAccount();
      wipeDeviceCopies();
      await supabaseBrowser().auth.signOut();
      goToCalculator("/");
    } catch (e) {
      // the database's own check said no (the sign-in is too old): back to the check
      setNote({ tone: "bad", text: (e as Error).message });
      setBusy(null);
      refresh();
    }
  }

  const step = !started ? 1 : unlocked ? 3 : 2;
  const minutes = Math.max(1, Math.ceil(left / 60_000));
  const keep = () => {
    setStarted(false);
    setNote(null);
    setPw("");
  };

  return (
    <div className="flex flex-col gap-4">
      <ol className={styles.steps} aria-label="Deleting your account">
        {["What goes", "Check it's you", "Delete"].map((label, i) => (
          <li key={label} className={styles.step} data-state={i + 1 === step ? "now" : i + 1 < step ? "done" : "next"} aria-current={i + 1 === step ? "step" : undefined}>
            <span className={styles.stepNo}>{i + 1 < step ? "✓" : i + 1}</span>
            {label}
          </li>
        ))}
      </ol>

      {step === 1 && (
        <>
          <p className={styles.blockText}>Removes all of this. It can&apos;t be undone.</p>
          <ul className={styles.chips}>
            {GOES.map((g) => (
              <li key={g}>{g}</li>
            ))}
          </ul>
          <p className={styles.blockText}>Films you added to Movies stay on the shelves, and phrases that were added to the calculator’s phrase list stay in it, with no name on them.</p>
          <p className={styles.blockText}>
            Want a copy first? Download your history in <a href="#data">Your data</a>.
          </p>
          <div className={styles.actions}>
            <button type="button" onClick={() => setStarted(true)} className={styles.next}>
              Continue
            </button>
          </div>
        </>
      )}

      {step === 2 && (
        <>
          <p className={styles.blockText}>
            So nobody at a device you left signed in can delete it. The last step then stays open for 10 minutes.
          </p>
          {me.hasPassword && me.email && (
            <form onSubmit={check} className="flex flex-wrap items-center gap-2">
              <input
                type="password"
                autoComplete="current-password"
                value={pw}
                onChange={(e) => setPw(e.target.value)}
                placeholder="Your password"
                aria-label="Your password"
                className={`${inputClass} max-w-[16em]`}
              />
              <button type="submit" disabled={!pw || busy !== null} className={styles.next}>
                {busy === "check" ? "Checking…" : "Check"}
              </button>
            </form>
          )}
          {me.email ? (
            <div className="flex flex-wrap items-center gap-2">
              {me.hasPassword && <span className="text-tiny text-ink-4">or</span>}
              <button type="button" onClick={emailLink} disabled={busy !== null} className={miniBtn}>
                {busy === "link" ? "Sending…" : "Email me a sign-in link"}
              </button>
            </div>
          ) : (
            <p className={styles.blockText}>Log out and back in, then come back here: the last step opens for 10 minutes after a fresh log-in.</p>
          )}
          <div className={styles.actions}>
            <button type="button" onClick={keep} className={styles.quiet}>
              Keep my account
            </button>
          </div>
        </>
      )}

      {step === 3 && (
        <div className={`${styles.block} ${styles.final}`}>
          <p className="m-0 text-small text-primary">
            ✓ Checked: it&apos;s you. This step stays open for {minutes} more minute{minutes > 1 ? "s" : ""}.
          </p>
          <p className={styles.blockText}>Last step. It can&apos;t be undone; the button asks once more.</p>
          <div className={styles.actions}>
            <Confirm label="Delete my account" confirm="Really delete? Last chance" danger className={`${miniBtn} text-danger-text`} onConfirm={remove} />
            <button type="button" onClick={keep} className={styles.quiet} disabled={busy === "delete"}>
              Keep my account
            </button>
            {busy === "delete" && <span className="text-tiny text-ink-3">Deleting…</span>}
          </div>
        </div>
      )}

      {note && <p className={`m-0 text-tiny ${note.tone === "bad" ? "text-danger-text" : "text-ink-2"}`}>{note.text}</p>}
    </div>
  );
}
