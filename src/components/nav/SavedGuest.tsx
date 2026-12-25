"use client";

import Link from "next/link";
import { useSession } from "@/components/session-store";
import { primaryBtn, secondaryBtn } from "@/components/form-styles";
import { joinFrom, logInTo, type SavedTabId } from "./saved-tabs";
import { SavedEmpty } from "./SavedEmpty";

/**
 * A member's own page of Saved, for someone who is not signed in: what it is,
 * in one line, and the two ways in, each of which comes back to this very tab.
 * My numbers draws it from the server's answer (`member`), so a visitor has it
 * with the page; from then on the browser's own session says, so logging out
 * in another tab leaves this here and not an empty page, and logging in takes
 * it away. On Saved itself only that logging out leads here (the server sends
 * a visitor to the log-in page), so there Log in is the bright button.
 */
export function SavedGuest({ tab, member }: { tab: SavedTabId; member: boolean }) {
  const { status } = useSession();
  if (status === "in" || (status === "loading" && member)) return null;
  const numbers = tab === "numbers";
  const bright = `${primaryBtn} text-on-primary! hover:text-on-primary!`;
  const join = (
    <Link href={joinFrom(tab) as never} className={numbers ? bright : secondaryBtn}>
      Join free
    </Link>
  );
  const logIn = (
    <Link href={logInTo(tab) as never} className={numbers ? secondaryBtn : bright}>
      Log in
    </Link>
  );
  if (numbers)
    return (
      <SavedEmpty
        icon="dex"
        title="Keep your own numbers"
        action={
          <>
            {join}
            {logIn}
          </>
        }
      >
        Log every number that finds you, 2:22 on the clock or a bill that comes to 333, and write what it means to you. Only you see them.
      </SavedEmpty>
    );
  return (
    <SavedEmpty
      icon="bookmark"
      title="You are logged out"
      action={
        <>
          {logIn}
          {join}
        </>
      }
    >
      Log in to see your history, what you have published and your bookmarks.
    </SavedEmpty>
  );
}
