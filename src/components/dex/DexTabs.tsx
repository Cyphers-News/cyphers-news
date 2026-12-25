"use client";

import { useEffect } from "react";
import { LogView } from "@/components/log/LogView";
import { useLog } from "@/components/log/log-store";
import { Skeleton } from "@/components/community/ui";
import { useOwnParams } from "@/components/own-params";
import { useSession } from "@/components/session-store";
import { DexBackup } from "./DexBackup";
import { DexCount, DexView } from "./DexView";
import { useDex } from "./dex-store";
import { SectionHead } from "./SectionHead";
import d from "./dex.module.css";

/** From so many sightings on, the box to catch your first number is a long way down. */
const FAR_FROM = 8;

/**
 * "My numbers", a tab of Saved (nav/saved-tabs.ts; it was the Dex's own
 * page): the box to log a number that found you, the sightings so far, the
 * numbers you have caught, and a copy of it all to keep. For members: anyone
 * else is told so by the page (app/(site)/diary/page.tsx) and gets none of it.
 */
export function DexTabs() {
  const { status } = useSession();
  const params = useOwnParams();
  const tab = params.get("tab");
  const number = params.get("number") ?? "";
  const here = status === "in";

  // The Log and the caught numbers draw after mounting (they read this
  // browser's store), so the section moves once they land: scroll again then.
  useEffect(() => {
    if (tab !== "numbers" || !here) return;
    const go = () => document.getElementById("caught")?.scrollIntoView({ block: "start" });
    const timers = [0, 350, 900].map((ms) => window.setTimeout(go, ms));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [tab, here]);

  if (status === "loading") return <Skeleton rows={4} />;
  if (!here) return null;
  return (
    <div className={d.book}>
      <FirstLine />
      {/* a number handed over in the address (?number=144) waits in the box; the next one starts it afresh */}
      <LogView key={number} bare initialNumber={number} />

      <section id="caught" aria-labelledby="caught-title" className="flex flex-col gap-4 scroll-mt-24">
        <SectionHead id="caught-title" title="Caught numbers" caption={<DexCount />} />
        <DexView />
      </section>

      <DexBackup />
    </div>
  );
}

/**
 * Whose numbers these are (the Index, two tabs on, is everyone's), and the way
 * straight to the caught ones: they are what the tab counts, and they stand
 * under the box and the sightings, out of sight on every screen.
 */
function FirstLine() {
  const caught = useDex().length;
  const sightings = useLog().length;
  return (
    <p className={d.first}>
      <span>Your number book. Only you see it.</span>
      {(caught > 0 || sightings >= FAR_FROM) && (
        <a href="#caught" className={d.far}>
          Caught numbers
          {caught > 0 && <b>{caught.toLocaleString("en-GB")}</b>}
          <span aria-hidden="true">↓</span>
        </a>
      )}
    </p>
  );
}
