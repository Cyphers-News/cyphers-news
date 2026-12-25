"use client";

import { useEffect, useMemo, useState } from "react";
import { DECK, SUIT_INFO, type Card } from "@/lib/tarot/deck";
import { inputClass, secondaryBtn } from "@/components/form-styles";
import { CardFace } from "./CardFace";
import { Holo, useDesk } from "./Holo";
import { makeCardPicture } from "./share-card";
import { DownloadPreview } from "@/components/export/DownloadPreview";
import { glowOf, tinted } from "./suits";
import { useLitInSight } from "./useLitInSight";
import s from "./holo.module.css";
import wall from "./wall.module.css";

const GROUPS: { key: string; title: string; cards: Card[] }[] = [
  { key: "major", title: "Major Arcana", cards: DECK.filter((d) => d.arcana === "major") },
  ...(["Wands", "Cups", "Swords", "Pentacles"] as const).map((suit) => ({ key: suit, title: suit, cards: DECK.filter((d) => d.suit === suit) })),
];

/**
 * The whole deck as pictures, by arcana and suit, to browse and read: tap a
 * card and it opens beside the grid (on a phone, in a sheet), with the arrows
 * stepping through the cards in view.
 */
export function DeckGallery() {
  const desk = useDesk();
  const [group, setGroup] = useState("all");
  const [query, setQuery] = useState("");
  const [pick, setPick] = useState<string | null>(null);
  const w = desk ? 116 : 98;
  const filters = useLitInSight(group);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GROUPS.filter((g) => group === "all" || g.key === group)
      .map((g) => ({ ...g, cards: q ? g.cards.filter((d) => `${d.name} ${d.upright.join(" ")} ${d.reversed.join(" ")}`.toLowerCase().includes(q)) : g.cards }))
      .filter((g) => g.cards.length > 0);
  }, [group, query]);
  const flat = useMemo(() => groups.flatMap((g) => g.cards), [groups]);
  const card = DECK.find((d) => d.id === pick) ?? null;

  const step = (dir: number) => {
    if (!flat.length) return;
    const i = flat.findIndex((d) => d.id === pick);
    setPick(flat[(i + dir + flat.length) % flat.length].id);
  };

  useEffect(() => {
    if (!pick) return;
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector("dialog[open]")) return; // the download's, over the card: Escape closes that one
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
      if (e.key === "Escape") setPick(null);
      else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        const i = flat.findIndex((d) => d.id === pick);
        if (flat.length) setPick(flat[(i + (e.key === "ArrowRight" ? 1 : -1) + flat.length) % flat.length].id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pick, flat]);

  return (
    <div className="grid gap-5 desk:grid-cols-[minmax(0,1fr)_330px] items-start">
      <div className="flex flex-col gap-4 min-w-0">
        <div className="flex flex-col gap-2.5">
          {/* the chips of the other two tabs, one row of them on a phone too (six small ones left Pentacles alone on a second) */}
          <div ref={filters} className={wall.chips} data-fill="" role="group" aria-label="Show">
            <button type="button" aria-pressed={group === "all"} onClick={() => setGroup("all")} className={`${s.chip} ${group === "all" ? s.chipOn : ""}`}>
              All <span className="num">{DECK.length}</span>
            </button>
            {GROUPS.map((g) => (
              <button key={g.key} type="button" aria-pressed={group === g.key} onClick={() => setGroup(g.key)} style={tinted(g.key === "major" ? "#a2ff57" : glowOf(g.key))} className={`${s.chip} ${group === g.key ? s.chipOn : ""}`}>
                <span aria-hidden="true" className={s.chipGlyph}>
                  ◆
                </span>
                {g.title}
              </button>
            ))}
          </div>
          <input className={`${inputClass} min-h-[40px]`} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a card or a meaning" aria-label="Find a card or a meaning" />
        </div>
        {groups.length === 0 && <p className="m-0 text-small text-ink-3">No card matches that.</p>}
        {groups.map((g) => (
          <section key={g.key} aria-label={g.title} className="flex flex-col gap-2">
            <h3 className="m-0 eyebrow flex items-center gap-[0.7em]">
              <span aria-hidden="true" style={{ color: g.key === "major" ? "#a2ff57" : glowOf(g.key) }}>
                ◆
              </span>
              {g.title}
              <span className="text-ink-4 normal-case tracking-normal">· {g.cards.length}</span>
            </h3>
            <ul className="m-0 p-0 list-none grid gap-x-2.5 gap-y-3 justify-items-center" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${w}px, 1fr))` }}>
              {g.cards.map((d) => {
                const on = pick === d.id;
                return (
                  <li key={d.id}>
                    <button type="button" onClick={() => setPick(on ? null : d.id)} aria-pressed={on} className="group flex flex-col items-center gap-1.5 bg-transparent border-0 p-0 cursor-pointer">
                      <span className="block rounded-[6px]" style={on ? { outline: "2px solid var(--color-primary)", outlineOffset: 3, boxShadow: "0 0 26px rgba(162,255,87,0.45)" } : undefined}>
                        <Holo glow={glowOf(d.suit)} max={12}>
                          <CardFace card={d} width={w} />
                        </Holo>
                      </span>
                      <span className={`text-tiny text-center leading-tight ${on ? "text-primary" : "text-ink-3 group-hover:text-ink-1"}`} style={{ maxWidth: w }}>
                        {d.name}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      {desk ? (
        <aside className="surface-card p-4 sticky top-[84px]" aria-live="polite">
          {card ? <CardDetail card={card} onStep={step} width={210} /> : <p className="m-0 text-small text-ink-3 text-center py-10">Pick a card to read it.</p>}
        </aside>
      ) : (
        card && (
          <div role="dialog" aria-modal="true" aria-label={card.name} className="fixed inset-0 z-[400] flex items-end">
            <button type="button" aria-label="Close" className="absolute inset-0 bg-[rgba(0,0,0,0.6)] border-0 cursor-default" onClick={() => setPick(null)} />
            <div className="relative w-full max-h-[86vh] overflow-y-auto surface-card rounded-b-none p-4 pb-8">
              <CardDetail card={card} onStep={step} onClose={() => setPick(null)} width={180} />
            </div>
          </div>
        )
      )}
    </div>
  );
}

function CardDetail({ card, onStep, onClose, width }: { card: Card; onStep: (dir: number) => void; onClose?: () => void; width: number }) {
  const [saving, setSaving] = useState(false);
  const suit = card.suit ? SUIT_INFO[card.suit] : null;
  const arrow = "grid place-items-center w-10 h-10 rounded-full border border-line-ctrl bg-raised text-ink-1 cursor-pointer hover:border-primary hover:text-primary text-[18px] leading-none";
  return (
    <div className="flex flex-col items-center gap-3 text-small">
      <div className="w-full flex items-center justify-between gap-2">
        <button type="button" className={arrow} onClick={() => onStep(-1)} aria-label="Previous card">
          ‹
        </button>
        <span className="text-tiny uppercase tracking-[0.14em] text-ink-4 text-center">{card.arcana === "major" ? `Major Arcana · ${card.glyph}` : `${card.suit} · ${suit?.element}`}</span>
        <span className="flex gap-2">
          <button type="button" className={arrow} onClick={() => onStep(1)} aria-label="Next card">
            ›
          </button>
          {onClose && (
            <button type="button" className={arrow} onClick={onClose} aria-label="Close">
              ×
            </button>
          )}
        </span>
      </div>
      <Holo glow={glowOf(card.suit)}>
        <CardFace card={card} width={width} />
      </Holo>
      <b className="font-display text-[28px] leading-none tracking-[0.02em] text-ink-1 text-center">{card.name}</b>
      <p className="m-0 text-ink-2 text-center leading-[1.55]">{card.text}</p>
      <div className="w-full grid grid-cols-2 gap-2">
        <div className="rounded-[10px] border border-line-ctrl p-2.5">
          <span className="block text-tiny uppercase tracking-[0.12em] text-primary mb-1">Upright</span>
          <span className="text-tiny text-ink-2">{card.upright.join(", ")}</span>
        </div>
        <div className="rounded-[10px] border border-line-ctrl p-2.5">
          <span className="block text-tiny uppercase tracking-[0.12em] text-ink-4 mb-1">Reversed</span>
          <span className="text-tiny text-ink-2">{card.reversed.join(", ")}</span>
        </div>
      </div>
      {suit && <p className="m-0 text-tiny text-ink-4 text-center">{`${card.suit} are ${suit.element.toLowerCase()}: ${suit.domain}.`}</p>}
      <button type="button" className={`${secondaryBtn} w-full min-h-[40px]`} title="See this card with its name and meanings as a picture, then download it" onClick={() => setSaving(true)}>
        <span aria-hidden="true">⇩</span> Download this card
      </button>
      {saving && (
        <DownloadPreview
          title={`Download ${card.name}`}
          what="The card with its name and what it means, upright and reversed, as one picture."
          make={() => makeCardPicture(card)}
          version={card.id}
          tint={glowOf(card.suit)}
          onClose={() => setSaving(false)}
        />
      )}
    </div>
  );
}
