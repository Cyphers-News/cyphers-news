"use client";

import Link from "next/link";
import { joinFrom, logInTo } from "@/components/nav/saved-tabs";
import { useSession } from "@/components/session-store";
import { PersonalNumbers } from "./PersonalNumbers";
import s from "./numbers.module.css";

/**
 * The Index's first line. A member sees the numbers they enter most in the
 * calculator; a visitor, that members can keep their own (one
 * quiet line). Both have the same room, held from the first paint, so nothing
 * under it moves once the page knows who is looking; until then a visitor's
 * line waits for the top bar to say Log in, as the title over it does
 * (nav/SavedPlace.tsx).
 */
export function IndexSlot() {
  const { status } = useSession();
  return (
    <div className={s.slot} data-who={status}>
      {status === "in" ? (
        <PersonalNumbers />
      ) : (
        <p className={s.join}>
          <span>Members keep their own numbers and phrases here.</span>
          <span className={s.ways}>
            <Link href={logInTo("index") as never}>Log in</Link>
            <Link href={joinFrom("index") as never}>Join free</Link>
          </span>
        </p>
      )}
    </div>
  );
}
