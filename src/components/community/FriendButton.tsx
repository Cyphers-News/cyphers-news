"use client";

import Link from "next/link";
import { useState } from "react";
import { friends } from "@/lib/community/api";
import type { FriendState } from "@/lib/community/types";
import { miniBtn } from "@/components/form-styles";
import { badges } from "./badges-store";
import { Confirm } from "./ui";

/**
 * The right action for where two members stand: add, cancel a request you
 * sent, answer one you got, or part ways. Plus Message when you are friends.
 */
export function FriendButton({ id, state, onChange, withMessage = true }: { id: string; state: FriendState; onChange: (next: FriendState) => void; withMessage?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const act = async (fn: () => Promise<unknown>, next: FriendState) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      onChange(next);
      badges.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (state === "self")
    return (
      <Link href="/profile" className={`${miniBtn} no-underline`}>
        Your profile
      </Link>
    );

  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {state === "friends" && (
        <>
          {withMessage && (
            <Link href={{ pathname: "/chat", query: { with: id } }} className={`${miniBtn} no-underline`}>
              Message
            </Link>
          )}
          <Confirm label="Friends ✓" confirm="Remove friend?" danger onConfirm={() => act(() => friends.remove(id), "none")} />
        </>
      )}
      {state === "sent" && (
        <button type="button" disabled={busy} onClick={() => act(() => friends.cancel(id), "none")} className={miniBtn}>
          Requested · cancel
        </button>
      )}
      {state === "received" && (
        <>
          <button type="button" disabled={busy} onClick={() => act(() => friends.respond(id, true), "friends")} className={`${miniBtn} bg-btn-active text-ink-1`}>
            Accept
          </button>
          <button type="button" disabled={busy} onClick={() => act(() => friends.respond(id, false), "none")} className={miniBtn}>
            Decline
          </button>
        </>
      )}
      {state === "blocked" && <span className="text-tiny text-ink-4">Blocked</span>}
      {(state === "none" || !["friends", "sent", "received", "blocked"].includes(state)) && (
        <button type="button" disabled={busy} onClick={() => act(() => friends.request(id), "sent")} className={miniBtn}>
          Add friend
        </button>
      )}
      {error && <span className="text-tiny text-danger-text">{error}</span>}
    </span>
  );
}
