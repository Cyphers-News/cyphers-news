"use client";

import Link from "next/link";
import { useSession } from "@/components/session-store";
import { useListSync, type ListSync } from "@/lib/account-lists/sync";

/**
 * One line saying where a list is kept: in this browser for a visitor (with
 * a way to log in and keep it), and for a member what the account sync says.
 */
export function ListSyncNote({ sync, thing, className = "" }: { sync: ListSync; thing: string; className?: string }) {
  const { status } = useSession();
  const state = useListSync(sync);
  if (status === "loading") return null;
  if (status !== "in") {
    return (
      <span className={className}>
        Kept in this browser only. <Link href="/login">Log in</Link> to save {thing} to your account.
      </span>
    );
  }
  if (!state.message) return null;
  return (
    <span className={className} role={state.status === "error" ? "alert" : undefined}>
      {state.message}
    </span>
  );
}
