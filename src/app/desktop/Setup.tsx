"use client";
import { useState, useSyncExternalStore } from "react";
import s from "./desktop.module.css";

type InstallEvent = Event & { prompt(): Promise<{ outcome: "accepted" | "dismissed" }> };
declare global {
  interface Window { cyphersInstall?: InstallEvent; cyphersInstalled?: boolean }
}

const help = {
  Chrome: "Open the ⋮ menu, choose Cast, save and share, then Install page as app.",
  Edge: "Open the … menu, choose Apps, then install Cyphers as an app.",
  Safari: "On macOS Sonoma or later, open the calculator in Safari, then choose File → Add to Dock.",
};
type Browser = keyof typeof help;

function subscribe(update: () => void) {
  window.addEventListener("cyphers:install", update);
  return () => window.removeEventListener("cyphers:install", update);
}

function status() {
  if (matchMedia("(display-mode: standalone)").matches) return "app";
  if (window.cyphersInstalled) return "installed";
  return window.cyphersInstall ? "ready" : "manual";
}

function detect(): Browser {
  const ua = navigator.userAgent;
  return /Edg\//.test(ua) ? "Edge" : /Safari/.test(ua) && !/Chrome/.test(ua) ? "Safari" : "Chrome";
}

export function Setup() {
  const detected = useSyncExternalStore(subscribe, detect, (): Browser => "Chrome");
  const [chosen, setBrowser] = useState<Browser>();
  const browser = chosen ?? detected;
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const current = useSyncExternalStore(subscribe, status, () => "manual");
  const state = busy ? "busy" : current;
  async function install() {
    const event = window.cyphersInstall;
    if (!event) return;
    delete window.cyphersInstall;
    setBusy(true);
    try {
      const result = await event.prompt();
      setNote(result.outcome === "accepted" ? "Installation requested. Check your apps for Cyphers." : "You can install later from the browser menu.");
    } catch {
      setNote("Use the browser menu below to install.");
    } finally {
      setBusy(false);
      window.dispatchEvent(new Event("cyphers:install"));
    }
  }
  if (state === "app" || state === "installed") return <p role="status">Your browser reported that Cyphers was installed. Check your apps, or reload this page to check again.</p>;
  return (
    <>
      {(state === "ready" || state === "busy") && (
        <button className={s.install} disabled={state === "busy"} onClick={install}>
          {state === "busy" ? "Check your browser…" : "Install browser app ↓"}
        </button>
      )}
      {note && <p role="status">{note}</p>}
      <details open={state === "manual"}>
        <summary>How to install</summary>
        <div className={s.tabs}>
          {(Object.keys(help) as Browser[]).map((b) => (
            <button key={b} aria-pressed={browser === b} onClick={() => setBrowser(b)}>{b}</button>
          ))}
        </div>
        <p aria-live="polite">{help[browser]}</p>
      </details>
    </>
  );
}
