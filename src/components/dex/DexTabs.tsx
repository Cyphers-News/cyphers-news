"use client";

import { MemberHead } from "@/components/nav/MemberHead";
import design from "@/components/nav/member.module.css";
import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { DexSwitch } from "./DexSwitch";
import { primaryBtn, secondaryBtn } from "@/components/form-styles";
import { LogView } from "@/components/log/LogView";
import { DexBackup } from "./DexBackup";
import { DexCount, DexView } from "./DexView";
import { SectionHead } from "./SectionHead";

/** The sighting box's first field (LogView's Composer). */
const COMPOSER_FIELD = "log-what";

function focusComposer() {
  const field = document.getElementById(COMPOSER_FIELD);
  if (!field) return;
  field.scrollIntoView({ block: "center", behavior: "smooth" });
  (field as HTMLInputElement).focus({ preventScroll: true });
}

export function DexTabs() {
  const params = useSearchParams();
  const tab = params.get("tab");

  // The Log and the caught numbers draw after mounting (they read this
  // browser's store), so the section moves once they land: scroll again then.
  useEffect(() => {
    if (tab !== "numbers") return;
    const go = () => document.getElementById("caught")?.scrollIntoView({ block: "start" });
    const timers = [0, 350, 900].map((ms) => window.setTimeout(go, ms));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [tab]);

  return (
    <div className={design.workspace}>
      <MemberHead page="diary">
        <DexSwitch view="diary" />
      </MemberHead>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="display text-title mr-auto">Index</h2>
        <a href="#caught" className={secondaryBtn}>
          Caught numbers ↓
        </a>
        <button type="button" onClick={focusComposer} className={primaryBtn+" max-[570px]:hidden"}>
          ＋ Log a sighting
        </button>
      </div>
      <LogView bare initialNumber={params.get("number") ?? ""} />

      <section id="caught" aria-labelledby="caught-title" className="flex flex-col gap-4 scroll-mt-24 pt-2">
        <SectionHead id="caught-title" title="Caught numbers" caption={<DexCount />} />
        <DexView bare />
      </section>

      <DexBackup />
    </div>
  );
}
