"use client";

import { useState } from "react";
import { miniBtn } from "@/components/form-styles";
import { ShareCardView } from "@/components/share/ShareCardView";
import { ShareSheet } from "@/components/share/ShareSheet";
import type { LogCard, MatchCard, ShareCard } from "@/lib/share/cards";

/* sample share cards for review: nothing here reaches the database unless Send is pressed in the sheet */
const MATCH: MatchCard = { kind: "match", cipher: "Ordinal", mode: "reduced", value: 74, phrases: ["gematria", "cross"] };
const FORGED: MatchCard = { kind: "match", cipher: "Ordinal", mode: "reduced", value: 33, phrases: ["gematria", "cross"] };
const OWN: MatchCard = { kind: "match", cipher: "My Own Cipher", mode: "full", value: 111, phrases: ["one phrase", "another phrase"] };
const LOG: LogCard = { kind: "log", entry: "clock", what: "11:11", n: 1111, at: "2026-12-16T23:11", where: "kitchen", note: "Right as the kettle clicked off." };
const DREAM: LogCard = { kind: "log", entry: "dream", what: "A staircase of mirrors going down into the sea", at: "2026-12-15" };

export function ShareSample() {
  const [open, setOpen] = useState<ShareCard | null>(null);
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start gap-4">
        <ShareCardView card={MATCH} />
        <ShareCardView card={FORGED} />
        <ShareCardView card={OWN} />
      </div>
      <div className="flex flex-wrap items-start gap-4">
        <ShareCardView card={LOG} />
        <ShareCardView card={DREAM} />
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={miniBtn} onClick={() => setOpen(MATCH)}>
          Open the send sheet: match
        </button>
        <button type="button" className={miniBtn} onClick={() => setOpen(LOG)}>
          Open the send sheet: Log entry
        </button>
      </div>
      {open && <ShareSheet card={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
