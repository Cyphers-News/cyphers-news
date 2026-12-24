"use client";

import { useEffect, useState } from "react";
import { useSession } from "@/components/session-store";
import { supabaseBrowser } from "@/lib/supabase/client";

/**
 * Whether the signed-in member is an admin, and how much is waiting for one,
 * for the browser side: the gold Admin bubble in the top bar (AdminBubble)
 * and the Moderation row in the account menu (AccountMenu). Each is asked of
 * the database once per member per tab (is_admin(), admin_stats()).
 *
 * This only decides what shows. /moderation and every admin_* function check
 * again on the server (admin_require()), so hiding a button is not the
 * control. Nothing here ever reads an email.
 */

const adminAsks = new Map<string, Promise<boolean>>();

export function askAdmin(userId: string): Promise<boolean> {
  let ask = adminAsks.get(userId);
  if (!ask) {
    ask = Promise.resolve(supabaseBrowser().rpc("is_admin"))
      .then(({ data }: { data: unknown }) => data === true)
      .catch(() => false);
    adminAsks.set(userId, ask);
  }
  return ask;
}

/** True once the database has said the signed-in member is an admin; false before that, for a visitor and for everyone else. */
export function useIsAdmin(): boolean {
  const s = useSession();
  const [answer, setAnswer] = useState<{ user: string; admin: boolean } | null>(null);
  useEffect(() => {
    if (s.status !== "in" || !s.userId) return;
    const user = s.userId;
    let live = true;
    void askAdmin(user).then((admin) => live && setAnswer({ user, admin }));
    return () => {
      live = false;
    };
  }, [s.status, s.userId]);
  return s.status === "in" && answer !== null && answer.user === s.userId && answer.admin;
}

/** What waits for an admin: phrases put forward for the phrase database, and open member reports. */
export type AdminWaiting = { phrases: number; reports: number };

const waitingAsks = new Map<string, Promise<AdminWaiting | null>>();

function askWaiting(userId: string): Promise<AdminWaiting | null> {
  let ask = waitingAsks.get(userId);
  if (!ask) {
    ask = Promise.resolve(supabaseBrowser().rpc("admin_stats"))
      .then(({ data, error }: { data: unknown; error: unknown }) => {
        const row = !error && Array.isArray(data) ? (data[0] as { phrase_queue_pending?: number; reports_open?: number } | undefined) : undefined;
        return row ? { phrases: Number(row.phrase_queue_pending ?? 0), reports: Number(row.reports_open ?? 0) } : null;
      })
      .catch(() => null);
    waitingAsks.set(userId, ask);
  }
  return ask;
}

/** The waiting counts, asked only once `admin` is true. */
export function useAdminWaiting(admin: boolean): AdminWaiting | null {
  const s = useSession();
  const [answer, setAnswer] = useState<{ user: string; waiting: AdminWaiting | null } | null>(null);
  useEffect(() => {
    if (!admin || !s.userId) return;
    const user = s.userId;
    let live = true;
    void askWaiting(user).then((waiting) => live && setAnswer({ user, waiting }));
    return () => {
      live = false;
    };
  }, [admin, s.userId]);
  return admin && answer && answer.user === s.userId ? answer.waiting : null;
}
