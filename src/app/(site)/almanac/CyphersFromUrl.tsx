"use client";

import dynamic from "next/dynamic";
import { savedTabOf } from "@/components/nav/saved-tabs";
import { useOwnParams } from "@/components/own-params";

/** The write-ups' code comes down only when they are first shown. */
const Ciphers = dynamic(() => import("./Ciphers").then((m) => m.Ciphers), {
  loading: () => <p className="m-0 text-small text-ink-3">Loading the cyphers…</p>,
});

/** The thanks that stand over the write-ups. */
const thanks = (
  <p className="m-0 text-tiny text-ink-3">
    With thanks to{" "}
    <a href="https://gematriaresearch.blogspot.com/" target="_blank" rel="noopener noreferrer" className="inline-block py-3 -my-3 text-ink-2 underline">
      Gematria Research ↗
    </a>
  </p>
);

/**
 * The Index's second tab, Cyphers: every cypher with its
 * write-up, while the address asks for it (?view=cyphers). The Index's own
 * sections stay on the page meanwhile, only hidden (WhileOnIndex), so what is
 * open in them stays open.
 */
export function CyphersFromUrl() {
  if (savedTabOf("/almanac", useOwnParams().get("view")) !== "cyphers") return null;
  return (
    <>
      {thanks}
      <Ciphers />
    </>
  );
}
