import { useSyncExternalStore } from "react";
import type { Session as AuthSession } from "@supabase/supabase-js";
import { supabaseBrowser } from "@/lib/supabase/client";

/**
 * Who is signed in, for client components. The server decides what a page
 * may show; this only lets the browser side start the things a member has
 * (history sync, presence, badges) and stop them on sign-out.
 */
export type Session = { status: "loading" | "out" | "in"; userId: string | null };

const SERVER: Session = { status: "loading", userId: null };
let current: Session = SERVER;
let started = false;
const listeners = new Set<() => void>();

function set(next: Session) {
  if (next.status === current.status && next.userId === current.userId) return;
  current = next;
  listeners.forEach((l) => l());
}

function start() {
  if (started) return;
  started = true;
  const sb = supabaseBrowser();
  sb.auth.getSession().then(({ data }: { data: { session: AuthSession | null } }) => set(data.session ? { status: "in", userId: data.session.user.id } : { status: "out", userId: null }));
  sb.auth.onAuthStateChange((_event: string, session: AuthSession | null) => set(session ? { status: "in", userId: session.user.id } : { status: "out", userId: null }));
}

export function useSession(): Session {
  return useSyncExternalStore(
    (l) => {
      start();
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => SERVER,
  );
}
