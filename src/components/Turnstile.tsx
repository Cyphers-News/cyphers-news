"use client";

import Script from "next/script";
import { useEffect, useId, useRef } from "react";

type TurnstileApi = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

/**
 * Cloudflare Turnstile widget. Calls onToken with a fresh token (or "" when it
 * expires). Renders nothing when no site key is configured.
 */
export function Turnstile({ siteKey, onToken }: { siteKey: string; onToken: (token: string) => void }) {
  const id = useId();
  const holder = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const latest = useRef(onToken);
  useEffect(() => {
    latest.current = onToken;
  }, [onToken]);

  useEffect(() => {
    if (!siteKey) return;
    let cancelled = false;
    const tryRender = () => {
      if (cancelled || widget.current || !holder.current || !window.turnstile) return false;
      widget.current = window.turnstile.render(holder.current, {
        sitekey: siteKey,
        theme: "dark",
        callback: (token: string) => latest.current(token),
        "expired-callback": () => latest.current(""),
        "error-callback": () => latest.current(""),
      });
      return true;
    };
    if (!tryRender()) {
      const timer = setInterval(() => tryRender() && clearInterval(timer), 200);
      return () => {
        cancelled = true;
        clearInterval(timer);
      };
    }
    return () => {
      cancelled = true;
      if (widget.current && window.turnstile) window.turnstile.remove(widget.current);
      widget.current = null;
    };
  }, [siteKey]);

  if (!siteKey) return null;
  return (
    <>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive" />
      <div ref={holder} id={id} className="min-h-[65px]" />
    </>
  );
}
