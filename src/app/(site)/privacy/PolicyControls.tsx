"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { miniBtn } from "@/components/form-styles";

/**
 * Back from the policy: to the page you came from on this
 * site, or to Settings › Privacy when the policy was opened on its own or
 * from another site.
 */
export function BackButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      className={miniBtn}
      onClick={() => {
        const external = document.referrer !== "" && !document.referrer.startsWith(window.location.origin);
        if (window.history.length > 1 && !external) router.back();
        else router.push("/settings#privacy");
      }}
    >
      <span aria-hidden="true">←</span> Back
    </button>
  );
}

/** Opens every topic of the policy at once, or folds them all again. */
export function OpenAll() {
  const [allOpen, setAllOpen] = useState(false);

  useEffect(() => {
    const topics = () => [...document.querySelectorAll<HTMLDetailsElement>("details[data-policy]")];
    const sync = () => setAllOpen(topics().every((d) => d.open));
    const list = topics();
    list.forEach((d) => d.addEventListener("toggle", sync));
    return () => list.forEach((d) => d.removeEventListener("toggle", sync));
  }, []);

  return (
    <button
      type="button"
      className={miniBtn}
      aria-pressed={allOpen}
      onClick={() => {
        const open = !allOpen;
        document.querySelectorAll<HTMLDetailsElement>("details[data-policy]").forEach((d) => (d.open = open));
        setAllOpen(open);
      }}
    >
      {allOpen ? "Fold them all ▴" : "Open them all ▾"}
    </button>
  );
}
