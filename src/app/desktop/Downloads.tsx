"use client";

import { useState, useSyncExternalStore } from "react";
import s from "./desktop.module.css";

const systems = {
  mac: { name: "Mac", format: "DMG", hardware: "macOS 12+ · Intel & Apple silicon", install: "Open the disk image and drag Cyphers Desktop into Applications." },
  windows: { name: "Windows", format: "EXE", hardware: "Windows 10 or 11 · x64", install: "Open the setup file and follow the installer. Launch Cyphers Desktop from Start." },
};
type System = keyof typeof systems;
const subscribe = () => () => {};
const detect = (): System => /Windows NT/.test(navigator.userAgent) ? "windows" : "mac";

export function Downloads({ links, preview }: { links: Record<System, string | null>; preview: boolean }) {
  const platform = useSyncExternalStore(subscribe, detect, (): System => "mac");
  const [choice, setChoice] = useState<System>();
  const selected = choice ?? platform;
  const { name, format, hardware, install } = systems[selected];
  const href = links[selected];
  return (
    <div className={s.downloads}>
      <div className={s.switcher} role="group" aria-label="Operating system">
        {(["mac", "windows"] as const).map(key => (
          <button key={key} aria-pressed={selected === key} onClick={() => setChoice(key)}>
            {systems[key].name}
          </button>
        ))}
      </div>
      <div aria-live="polite">
        {href ? <a className={s.download} href={href} download>
          Download for {name}
          <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/></svg>
        </a> : <p className={s.pending}>{name} downloads are in private testing.</p>}
        <div className={s.spec}>{hardware} · {format}</div>
        {href && preview && <div className={s.notice}>Local test build · {selected === "mac" ? "Not notarized" : "Unsigned"}</div>}
        {href && <details key={selected}>
          <summary>Install on {name}</summary>
          <p>{install} Sign in once in the app. Discord and Google open your browser and return you to Cyphers after approval.</p>
          <p>Browser-only history and settings stay in your browser.</p>
        </details>}
      </div>
    </div>
  );
}
