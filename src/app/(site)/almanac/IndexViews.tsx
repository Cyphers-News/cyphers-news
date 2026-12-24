"use client";

import dynamic from "next/dynamic";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { MemberHead } from "@/components/nav/MemberHead";
import { DexSwitch } from "@/components/dex/DexSwitch";

/** The Ciphers view's code comes down only when it is first shown. */
const Ciphers = dynamic(() => import("./Ciphers").then((m) => m.Ciphers), {
  loading: () => <p className="m-0 text-small text-ink-3">Loading the cyphers…</p>,
});

type View = "numbers" | "cyphers";

/** The view the address asks for (?view=cyphers); "numbers" on the server, so the page stays built ahead of time. */
const noSubscription = () => () => {};
const askedView = (): View => (new URLSearchParams(window.location.search).get("view") === "cyphers" ? "cyphers" : "numbers");
const builtView = (): View => "numbers";

/**
 * The Index's title with a Numbers | Cyphers switch beside it. Numbers is the Index as
 * it was (the page's own sections, passed in and only hidden, so what is
 * open there stays open); Ciphers is every cypher with its write-up. The
 * address keeps the choice (?view=cyphers), so a link or a reload lands on
 * it; it is read once the page is up, not on the server, so the page stays
 * built ahead of time. A press wins over the address from then on.
 */
export function IndexViews({ children }: { children: ReactNode }) {
  const asked = useSyncExternalStore(noSubscription, askedView, builtView);
  const [picked, setPicked] = useState<View | null>(null);
  const view = picked ?? asked;
  const pick = (v: View) => {
    setPicked(v);
    const u = new URL(window.location.href);
    if (v === "cyphers") u.searchParams.set("view", "cyphers");
    else u.searchParams.delete("view");
    window.history.replaceState(null, "", u);
  };

  return (
    <>
      <MemberHead page="dex">
        <DexSwitch view={view} pick={pick} />
      </MemberHead>
      {view === "cyphers" && (
        <p className="m-0 text-tiny text-ink-3">
          With thanks to{" "}
          <a href="https://gematriaresearch.blogspot.com/" target="_blank" rel="noopener noreferrer" className="text-ink-2 underline">
            Gematria Research ↗
          </a>
        </p>
      )}
      <div hidden={view !== "numbers"}>
        <div className="flex flex-col gap-5">{children}</div>
      </div>
      {view === "cyphers" && <Ciphers />}
    </>
  );
}
