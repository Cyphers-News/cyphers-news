"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { CYPHERS, type Cypher } from "@/lib/cyphers/engine";
import { inputClass } from "@/components/form-styles";

/**
 * Pick any cypher, not only the ones on in the calculator: type to search
 * the whole list by name or family, the ones on in the calculator first.
 * Each row shows what the phrase comes to in that cypher. Arrow keys move,
 * Enter picks, Escape closes. Each cypher's colour is a dot beside its name,
 * with the name itself in ink, so dark cypher colours stay readable.
 */
export function CypherPicker({ value, onChange, on, valueOf, placeholder = "Search cyphers", label = "Cypher: type to search every cypher", className = "min-w-[12em] flex-[0_1_15em]" }: { value: Cypher | null; onChange: (c: Cypher) => void; on: readonly Cypher[]; valueOf: (c: Cypher) => number | null; placeholder?: string; label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();

  // the ones on in the calculator first, then every other, each matched on name or family
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const onNames = new Set(on.map((c) => c.name));
    const hit = (c: Cypher) => !needle || c.name.toLowerCase().includes(needle) || c.cat.toLowerCase().includes(needle);
    return [...on.filter(hit).map((c) => ({ c, on: true })), ...CYPHERS.filter((c) => !onNames.has(c.name) && hit(c)).map((c) => ({ c, on: false }))];
  }, [q, on]);

  // closes on a press anywhere else
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  // keeps the lit row in view
  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  const choose = (c: Cypher) => {
    onChange(c);
    setOpen(false);
    setQ("");
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(rows.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter") {
      if (!open) return; // a closed picker leaves Enter to the form: publish
      e.preventDefault();
      if (rows[active]) choose(rows[active].c);
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      setOpen(false);
      setQ("");
    }
  };

  const firstOff = rows.findIndex((r) => !r.on);

  return (
    <div ref={box} className={`relative ${className}`}>
      {/* the picked cypher's colour as a dot, so its name can stay in readable ink on the dark box */}
      {!open && value && <span aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full" style={{ background: value.colour, boxShadow: `0 0 8px ${value.colour}` }} />}
      <input
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open && rows[active] ? `${id}-${active}` : undefined}
        value={open ? q : (value?.name ?? "")}
        placeholder={value?.name ?? placeholder}
        onFocus={() => {
          setOpen(true);
          setActive(0);
        }}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onKeyDown={onKey}
        className={`${inputClass} pr-8 ${!open && value ? "pl-8" : ""}`}
        autoComplete="off"
        spellCheck={false}
      />
      <span aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-4 text-tiny">
        ⌕
      </span>
      {/* the raised tint over the solid page colour: the tint alone is see-through, and the cards behind showed through the names */}
      {open && (
        <ul ref={list} id={`${id}-list`} role="listbox" aria-label="Cyphers" className="absolute z-30 left-0 right-0 mt-1 max-h-[18em] overflow-y-auto m-0 p-1 list-none rounded-ctrl border border-line-ctrl [background:linear-gradient(var(--surface-raised),var(--surface-raised)),var(--page-base)] shadow-[0_18px_40px_-16px_rgba(0,0,0,0.9)] min-w-[21em]">
          {rows.length === 0 && <li className="px-3 py-2 text-tiny text-ink-3">No cypher called “{q}”</li>}
          {rows.map((r, i) => {
            const v = valueOf(r.c);
            return (
              <li key={r.c.name} className="contents">
                {(i === 0 || i === firstOff) && <span className="block px-3 pt-2 pb-1 text-[0.68rem] uppercase tracking-[0.12em] text-ink-3">{r.on ? "On in the calculator" : "Every other cypher"}</span>}
                <div
                  id={`${id}-${i}`}
                  data-i={i}
                  role="option"
                  aria-selected={value?.name === r.c.name}
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() => choose(r.c)}
                  onPointerEnter={() => setActive(i)}
                  className={`flex items-center gap-2 px-3 py-[0.45em] rounded-[8px] cursor-pointer text-small ${i === active ? "bg-well ring-1 ring-inset ring-line-lime" : ""}`}
                >
                  {/* the cypher's colour as a dot and the name in ink: some cypher colours are too dark to read on this box */}
                  <span aria-hidden="true" className="flex-none w-2.5 h-2.5 rounded-full" style={{ background: r.c.colour, boxShadow: `0 0 6px ${r.c.colour}` }} />
                  <span className="truncate text-ink-1">{r.c.name}</span>
                  <span className="text-tiny text-ink-3 truncate">{r.c.cat}</span>
                  <span className="ml-auto font-mono text-ink-1">{v ?? ""}</span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
