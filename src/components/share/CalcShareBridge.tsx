"use client";

import { useEffect, useState } from "react";
import type { NumberMode } from "@/lib/cyphers/engine";
import type { MatchCard } from "@/lib/share/cards";
import { ShareSheet } from "./ShareSheet";

declare global {
  interface Window {
    /** Set on the calculator's page: its share menu's Send to a Chat hands a match card here (public/calc/calc.js, platformSendToChat). True when the sheet opened. */
    cyphersSendCard?: (card: unknown) => boolean;
  }
}

const MODES: readonly NumberMode[] = ["off", "full", "reduced"];

/** What the calculator hands over, read as a match card, or null when it is not one. */
function readCalcCard(c: unknown): MatchCard | null {
  if (!c || typeof c !== "object") return null;
  const r = c as Record<string, unknown>;
  if (r.kind !== "match" || typeof r.cipher !== "string" || typeof r.value !== "number" || !Array.isArray(r.phrases)) return null;
  const phrases = r.phrases.filter((p): p is string => typeof p === "string");
  if (!phrases.length) return null;
  const mode = MODES.includes(r.mode as NumberMode) ? (r.mode as NumberMode) : "reduced";
  return { kind: "match", cipher: r.cipher, mode, value: r.value, phrases };
}

/**
 * The calculator's page: the send sheet for a match card from its share
 * menu, over everything on the calculator's page. The site's tokens and
 * base reach it through its id (tokens.css, calc-topbar.css), as they reach
 * the top bar there.
 */
export function CalcShareBridge({ className = "" }: { className?: string }) {
  const [card, setCard] = useState<MatchCard | null>(null);

  useEffect(() => {
    window.cyphersSendCard = (c: unknown) => {
      const m = readCalcCard(c);
      if (!m) return false;
      setCard(m);
      return true;
    };
    return () => {
      delete window.cyphersSendCard;
    };
  }, []);

  if (!card) return null;
  return (
    <div id="calcShareSheet" className={className} style={{ position: "fixed", inset: 0, zIndex: 100000 }}>
      <ShareSheet card={card} onClose={() => setCard(null)} />
    </div>
  );
}
