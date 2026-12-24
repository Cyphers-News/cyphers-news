"use client";

import { useId, useState, type ReactNode } from "react";
import { Confirm } from "@/components/community/ui";
import { inputClass, miniBtn } from "@/components/form-styles";
import { COLLECTION_NAME_MAX, COLLECTIONS_MAX, collections, useCollections, type Collection } from "@/lib/reports/collections";

/*
 * The member's own collections of saved readings, kept in this browser
 * (src/lib/reports/collections.ts): the row of them above the library, and
 * the control on an open reading that puts it in one or takes it out.
 */

const FULL = `That's ${COLLECTIONS_MAX} collections, the most this browser keeps. Delete one to make another.`;
const TAKEN = "Another collection has that name.";
/** The fill button's look at the small size: the one lime thing while readings are being picked. */
const PICKING = "inline-flex items-center gap-[0.35em] rounded-full bg-primary border border-primary text-on-primary font-semibold text-tiny px-[0.85em] py-[0.3em] leading-control cursor-pointer shadow-glow";

/** A pill that stays pressed while its collection is the one shown. */
function Chip({ on, onClick, count, children }: { on: boolean; onClick: () => void; count?: number; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`inline-flex items-center gap-[0.45em] rounded-full border px-[0.95em] py-[0.35em] text-tiny leading-control cursor-pointer max-w-[16rem] ${
        on ? "bg-primary border-primary text-on-primary font-semibold shadow-glow" : "bg-raised border-line-ctrl text-ink-2 hover:bg-raised-hover hover:text-ink-1"
      }`}
    >
      {on && (
        <span aria-hidden="true" className="text-[0.75em]">
          ◆
        </span>
      )}
      <span className="truncate">{children}</span>
      {count !== undefined && <span className={`num text-[0.85em] ${on ? "text-on-primary/70" : "text-ink-4"}`}>{count}</span>}
    </button>
  );
}

/** A one-line form for a collection's name: Enter or the button keeps it, Escape or Cancel lets it go. */
function NameForm({ initial = "", label, submit, onSubmit, onCancel }: { initial?: string; label: string; submit: string; onSubmit: (name: string) => string | null; onCancel: () => void }) {
  const [name, setName] = useState(initial);
  const [err, setErr] = useState<string | null>(null);
  const errId = useId();
  return (
    <form
      className="flex flex-wrap items-center gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        const problem = onSubmit(name);
        setErr(problem);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          onCancel();
        }
      }}
    >
      <input
        autoFocus
        // a rename starts with the old name chosen, so typing replaces it
        onFocus={(e) => e.currentTarget.select()}
        value={name}
        onChange={(e) => {
          setName(e.target.value);
          setErr(null);
        }}
        maxLength={COLLECTION_NAME_MAX}
        placeholder="Name it, e.g. Dreams"
        aria-label={label}
        aria-invalid={err ? true : undefined}
        aria-describedby={err ? errId : undefined}
        autoComplete="off"
        className={`${inputClass} w-[14rem] max-w-full text-[16px] desk:text-small py-[0.4em]`}
      />
      <button type="submit" disabled={!name.trim()} className={miniBtn}>
        {submit}
      </button>
      <button type="button" onClick={onCancel} className={miniBtn}>
        Cancel
      </button>
      {err && (
        <span id={errId} role="alert" className="basis-full text-tiny text-danger-text">
          {err}
        </span>
      )}
    </form>
  );
}

/**
 * The collections row above the library: every collection with how many of
 * the readings shown here it holds, a way to make one, and, for the one
 * being shown, the ways to fill it, rename it or let it go. A new collection
 * opens ready to fill.
 */
export function CollectionsBar({
  list,
  counts,
  active,
  onPick,
  picking,
  onPicking,
}: {
  list: Collection[];
  counts: Map<string, number>;
  active: Collection | null;
  onPick: (id: string | null) => void;
  picking: boolean;
  onPicking: (on: boolean) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-2">
      <div role="group" aria-label="Collections" className="flex flex-wrap items-center gap-1.5">
        <span className="microcap text-ink-3 mr-1">Collections</span>
        <Chip on={!active} onClick={() => onPick(null)}>
          All readings
        </Chip>
        {list.map((c) => (
          <Chip key={c.id} on={active?.id === c.id} count={counts.get(c.id) ?? 0} onClick={() => onPick(active?.id === c.id ? null : c.id)}>
            {c.name}
          </Chip>
        ))}
        {adding ? (
          <NameForm
            label="New collection name"
            submit="Make it"
            onCancel={() => setAdding(false)}
            onSubmit={(name) => {
              const made = collections.create(name);
              if (!made) return FULL;
              setAdding(false);
              onPick(made.id);
              onPicking(true);
              return null;
            }}
          />
        ) : (
          <button type="button" onClick={() => setAdding(true)} className={`${miniBtn} border-dashed`}>
            + New collection
          </button>
        )}
      </div>
      {active &&
        (renaming === active.id ? (
          <NameForm
            initial={active.name}
            label={`New name for ${active.name}`}
            submit="Rename"
            onCancel={() => setRenaming(null)}
            onSubmit={(name) => {
              if (!collections.rename(active.id, name)) return TAKEN;
              setRenaming(null);
              return null;
            }}
          />
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" aria-pressed={picking} onClick={() => onPicking(!picking)} className={picking ? PICKING : miniBtn}>
              {picking ? "✓ Done" : "+ Add or remove readings"}
            </button>
            <button type="button" onClick={() => setRenaming(active.id)} className={miniBtn}>
              Rename
            </button>
            <Confirm
              label="Delete collection"
              confirm={`Delete “${active.name}”? The readings stay saved.`}
              danger
              onConfirm={() => {
                collections.remove(active.id);
                onPicking(false);
                onPick(null);
              }}
            />
          </div>
        ))}
    </div>
  );
}

/**
 * On an open saved reading: which of your collections it is in, a press to
 * put it in one or take it out, and a box to make a new one with it in.
 */
export function KeepIn({ id, tint }: { id: string; tint: string }) {
  const list = useCollections();
  const [open, setOpen] = useState(false);
  const panel = useId();
  const inN = list.filter((c) => c.ids.includes(id)).length;
  return (
    <div className="flex flex-col items-end gap-2 max-w-full">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panel}
        onClick={() => setOpen((o) => !o)}
        className="rounded-full border bg-transparent px-4 py-[7px] text-tiny text-ink-2 hover:text-ink-1 cursor-pointer"
        style={{ borderColor: open || inN ? `${tint}88` : "rgba(255,255,255,0.16)" }}
      >
        <span aria-hidden="true" style={{ color: tint }}>
          ◇
        </span>{" "}
        Collections
        {inN > 0 && <span className="num text-ink-3"> · in {inN}</span>}
      </button>
      {open && (
        <div id={panel} className="w-[min(26rem,calc(100vw-2rem))] rounded-[18px] rounded-tr-[6px] border bg-[rgba(5,8,7,0.82)] p-3 flex flex-col gap-2.5 glass" style={{ borderColor: `${tint}44` }}>
          <p className="m-0 text-tiny text-ink-3">Keep this reading in a collection. Collections stay in this browser.</p>
          {list.length > 0 && (
            <div role="group" aria-label="Your collections" className="flex flex-wrap gap-1.5">
              {list.map((c) => {
                const on = c.ids.includes(id);
                return (
                  <Chip key={c.id} on={on} onClick={() => collections.put(c.id, [id], !on)}>
                    {on ? "" : "+ "}
                    {c.name}
                  </Chip>
                );
              })}
            </div>
          )}
          <NewWith id={id} />
        </div>
      )}
    </div>
  );
}

/** A new collection with this reading already in it. */
function NewWith({ id }: { id: string }) {
  const [name, setName] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const errId = useId();
  return (
    <form
      className="flex flex-wrap items-center gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!collections.create(name, [id])) return setErr(FULL);
        setName("");
        setErr(null);
      }}
    >
      <input
        value={name}
        onChange={(e) => {
          setName(e.target.value);
          setErr(null);
        }}
        maxLength={COLLECTION_NAME_MAX}
        placeholder="New collection"
        aria-label="New collection name"
        aria-invalid={err ? true : undefined}
        aria-describedby={err ? errId : undefined}
        autoComplete="off"
        className={`${inputClass} flex-1 min-w-[10rem] text-[16px] desk:text-small py-[0.4em]`}
      />
      <button type="submit" disabled={!name.trim()} className={miniBtn}>
        + Add
      </button>
      {err && (
        <span id={errId} role="alert" className="basis-full text-tiny text-danger-text">
          {err}
        </span>
      )}
    </form>
  );
}
