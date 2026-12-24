"use client";

import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { phrases as api } from "@/lib/community/api";
import { extras, linkProblem, MAX_LINKS, MAX_PINS, type ProfileLink } from "@/lib/community/profile-extras";
import type { PhraseRow, Reaction } from "@/lib/community/types";
import { cyphersNamed, DEFAULT_SET } from "@/lib/cyphers/engine";
import { openInCalculator } from "@/lib/calculator";
import { inputClass, miniBtn, primaryBtn } from "@/components/form-styles";
import { CypherValue } from "@/components/ui";
import { applyReaction, rowCounts } from "./PhraseList";
import { usePaged } from "./use-paged";
import { ReactionPills } from "./Reactions";
import { LoadMore } from "./LoadMore";
import { CypherTag, Empty, MemberLink, Tabs, When } from "./ui";

/*
 * The pieces of a profile page laid out as cards: the featured phrase (a
 * strip under the name, and a card with its values in the member's favourite
 * cyphers), the pinned phrases (Top Picks), the picker that chooses them, and
 * a plain card for the rest. The member's own page edits; a visitor only
 * reacts.
 */

type Patch = (fn: (rows: PhraseRow[]) => PhraseRow[]) => void;
type OnError = (message: string) => void;

/** A card of the overview: a title, an optional pinned tag, an action at the right, then whatever it holds. */
export function Card({ title, tag, action, children, className = "" }: { title: string; tag?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`border border-line bg-panel p-4 flex flex-col gap-3 ${className}`}>
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="m-0 text-[112%] text-ink-1 font-semibold leading-tight">{title}</h2>
        {tag && (
          <span className="microcap text-primary">
            <span aria-hidden="true">📌</span> {tag}
          </span>
        )}
        {action && <span className="ml-auto flex items-center gap-1">{action}</span>}
      </header>
      {children}
    </section>
  );
}

/** The rows behind a list of submission ids, in that order. A row drops out the moment its id does; new ones arrive when fetched. */
export function usePhraseRows(ids: string[]) {
  const key = ids.join("\n");
  const [state, setState] = useState<{ key: string; rows: PhraseRow[]; error: string | null }>({ key: "", rows: [], error: null });

  useEffect(() => {
    if (!key) return;
    let alive = true;
    extras
      .rows(key.split("\n"))
      .then((rows) => alive && setState({ key, rows, error: null }))
      .catch((e: Error) => alive && setState({ key, rows: [], error: e.message }));
    return () => {
      alive = false;
    };
  }, [key]);

  const patch = useCallback<Patch>((fn) => setState((s) => ({ ...s, rows: fn(s.rows) })), []);
  const rows = key ? state.rows.filter((r) => ids.includes(r.submission_id)) : [];
  return { rows, busy: !!key && state.key !== key, error: state.key === key ? state.error : null, patch };
}

/** Give or take a reaction on one row of a list: the count moves at once and goes back if the database says no. */
function reactOn(userId: string, patch: Patch, onError: OnError) {
  return async (row: PhraseRow, r: Reaction, on: boolean) => {
    patch((rs) => rs.map((x) => (x.submission_id === row.submission_id ? applyReaction(x, r, on) : x)));
    try {
      await api.react(row.submission_id, userId, r, on);
    } catch (e) {
      patch((rs) => rs.map((x) => (x.submission_id === row.submission_id ? applyReaction(x, r, !on) : x)));
      onError((e as Error).message);
    }
  };
}

function PhraseButton({ phrase, className = "" }: { phrase: string; className?: string }) {
  return (
    <button type="button" onClick={() => openInCalculator(phrase)} title="Put this phrase in the calculator" className={`bg-transparent border-0 p-0 text-left text-ink-1 cursor-pointer hover:text-primary break-words min-w-0 max-w-full ${className}`}>
      {phrase}
    </button>
  );
}

/** One published phrase on a line: the phrase, its cypher and value, who (unless it is the page's owner), when, the reactions, and anything at the right. */
export function PhraseLine({ row, userId, owner, patch, onError, right }: { row: PhraseRow; userId: string; owner?: string; patch: Patch; onError: OnError; right?: ReactNode }) {
  const toggle = reactOn(userId, patch, onError);
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-[0.5em] border-b border-line last:border-b-0">
      <PhraseButton phrase={row.phrase} className="font-medium" />
      <CypherTag name={row.cipher} value={row.value} />
      <span className="ml-auto flex items-center gap-3 min-w-0">
        {row.contributor_name && row.user_id !== owner && <MemberLink id={row.user_id} name={row.contributor_name} avatar={row.contributor_avatar} size={16} muted />}
        <When iso={row.created_at ?? row.published_at} />
        <ReactionPills compact counts={rowCounts(row)} onToggle={(r, on) => toggle(row, r, on)} />
        {right}
      </span>
    </li>
  );
}

// ---- the featured phrase -----------------------------------------------------

/** Under the name: the one phrase the member champions, or the invitation to pick one. */
export function FeaturedStrip({ row, has, canEdit, picking, onChoose, onClear }: { row: PhraseRow | null; has: boolean; canEdit: boolean; picking?: boolean; onChoose?: () => void; onClear?: () => void }) {
  return (
    <section className="border border-line bg-panel px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
      <span aria-hidden="true" className="grid place-items-center w-10 h-10 shrink-0 border border-line-ctrl bg-well text-primary text-[120%]">
        ✦
      </span>
      <div className="flex-1 min-w-[12em]">
        <p className="microcap m-0">Featured phrase</p>
        {has ? (
          row ? (
            <p className="m-0 flex flex-wrap items-baseline gap-x-3">
              <PhraseButton phrase={row.phrase} className="font-semibold text-[108%]" />
              <CypherTag name={row.cipher} value={row.value} />
            </p>
          ) : (
            <p className="m-0 text-small text-ink-3">Loading…</p>
          )
        ) : (
          <p className="m-0 text-small text-ink-2">{canEdit ? "Pick a phrase that greets anyone who opens your profile." : "No featured phrase yet."}</p>
        )}
      </div>
      {canEdit && (
        <span className="flex items-center gap-1">
          <button type="button" onClick={onChoose} aria-expanded={!!picking} className={has ? miniBtn : primaryBtn}>
            {picking ? "Close" : has ? "Change" : "+ Choose"}
          </button>
          {has && (
            <button type="button" onClick={onClear} className={miniBtn}>
              Clear
            </button>
          )}
        </span>
      )}
    </section>
  );
}

/** The overview's featured card: the phrase, its value in the member's favourite cyphers, who published it, the reactions. */
export function FeaturedCard({ row, has, favs, userId, owner, patch, canEdit, onChoose, onError }: { row: PhraseRow | null; has: boolean; favs: string[]; userId: string; owner: string; patch: Patch; canEdit: boolean; onChoose?: () => void; onError: OnError }) {
  if (!has && !canEdit) return null;
  const set = cyphersNamed(favs.length ? favs : DEFAULT_SET.slice(0, 4));
  const toggle = reactOn(userId, patch, onError);
  return (
    <section className="border border-ok-border bg-ok-bg p-4 flex flex-col gap-3">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="m-0 microcap text-ok-text">
          <span aria-hidden="true">★</span> Featured phrase
        </h2>
        {canEdit && (
          <button type="button" onClick={onChoose} className={`${miniBtn} ml-auto`}>
            {has ? "Change" : "★ Feature a phrase"}
          </button>
        )}
      </header>
      {!has ? (
        <p className="m-0 text-small text-ink-2">Feature any published phrase on Cyphers, yours or anyone&apos;s. It greets everyone who opens your profile.</p>
      ) : !row ? (
        <p className="m-0 text-small text-ink-3">Loading…</p>
      ) : (
        <>
          <p className="m-0">
            <PhraseButton phrase={row.phrase} className="font-semibold text-title leading-tight" />
          </p>
          <div className="flex flex-wrap gap-y-2 -mx-[0.6em]">
            {set.map((c) => (
              <CypherValue key={c.name} name={c.name} value={c.value(row.phrase)} color={c.colour} selected={c.name === row.cipher} />
            ))}
          </div>
          <p className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-ink-3">
            {row.contributor_name && row.user_id !== owner && (
              <span className="inline-flex items-center gap-[0.4em]">
                published by <MemberLink id={row.user_id} name={row.contributor_name} avatar={row.contributor_avatar} size={16} />
              </span>
            )}
            <When iso={row.created_at} />
            <span className="ml-auto">
              <ReactionPills counts={rowCounts(row)} onToggle={(r, on) => toggle(row, r, on)} />
            </span>
          </p>
        </>
      )}
    </section>
  );
}

// ---- the pinned phrases: Top Picks ---------------------------------------------

/** The pins, numbered, two to a row on a desk. */
function PinnedRows({ rows, userId, owner, patch, onUnpin, onError }: { rows: PhraseRow[]; userId: string; owner: string; patch: Patch; onUnpin?: (id: string) => void; onError: OnError }) {
  const toggle = reactOn(userId, patch, onError);
  return (
    <ol className="m-0 p-0 list-none grid gap-2 desk:grid-cols-2">
      {rows.map((row, i) => (
        <li key={row.submission_id} className="border border-line bg-inset px-3 py-2 flex flex-col gap-1 min-w-0">
          <div className="flex items-start gap-2">
            <span className="font-mono text-tiny text-ink-4 pt-[0.25em] shrink-0">{String(i + 1).padStart(2, "0")}</span>
            <PhraseButton phrase={row.phrase} className="font-semibold flex-1" />
            {onUnpin && (
              <button type="button" onClick={() => onUnpin(row.submission_id)} title="Unpin" aria-label={`Unpin ${row.phrase}`} className="bg-transparent border-0 p-0 text-ink-4 hover:text-danger-text cursor-pointer leading-none text-[120%]">
                ×
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pl-[2.1em]">
            <CypherTag name={row.cipher} value={row.value} />
            {row.contributor_name && row.user_id !== owner && <MemberLink id={row.user_id} name={row.contributor_name} avatar={row.contributor_avatar} size={16} muted />}
            <When iso={row.created_at} />
            <span className="ml-auto">
              <ReactionPills compact counts={rowCounts(row)} onToggle={(r, on) => toggle(row, r, on)} />
            </span>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Top Picks: the phrases the member pinned, with the picker to change them on their own page. */
export function PinnedCard({ owner, userId, ids, canEdit, onChange, onError }: { owner: string; userId: string; ids: string[]; canEdit: boolean; onChange?: (ids: string[]) => void; onError: OnError }) {
  const list = usePhraseRows(ids);
  const [picking, setPicking] = useState(false);
  return (
    <Card
      title="Top Picks"
      tag="Pinned"
      action={
        canEdit && (
          <button type="button" onClick={() => setPicking((v) => !v)} aria-expanded={picking} className={miniBtn}>
            {picking ? "Done" : "+ Pin phrases"}
          </button>
        )
      }
    >
      {list.error && <p className="m-0 text-tiny text-danger-text">{list.error}</p>}
      {ids.length === 0 ? (
        <p className="m-0 text-small text-ink-3">{canEdit ? "Pin the phrases that define you. They show here for everyone who visits." : "Nothing pinned yet."}</p>
      ) : list.rows.length === 0 && list.busy ? (
        <p className="m-0 text-small text-ink-3">Loading…</p>
      ) : (
        <PinnedRows rows={list.rows} userId={userId} owner={owner} patch={list.patch} onUnpin={canEdit && onChange ? (id) => onChange(ids.filter((x) => x !== id)) : undefined} onError={onError} />
      )}
      {canEdit && (
        <p className="m-0 text-micro text-ink-4">
          {ids.length} of {MAX_PINS} pinned
        </p>
      )}
      {picking && canEdit && onChange && (
        <PhrasePicker
          userId={userId}
          selected={ids}
          max={MAX_PINS}
          labels={{ on: "Pinned", off: "Pin" }}
          onPick={(row, on) => onChange(on ? [...ids, row.submission_id] : ids.filter((x) => x !== row.submission_id))}
          onClose={() => setPicking(false)}
        />
      )}
    </Card>
  );
}

// ---- the picker ------------------------------------------------------------------

/**
 * Choose published phrases: your own, newest first, or anyone's by searching
 * words or a value. Each line has a button that turns the choice on or off;
 * with max above one, the rest grey out once the list is full.
 */
export function PhrasePicker({ userId, selected, max, labels, onPick, onClose }: { userId: string; selected: string[]; max: number; labels: { on: string; off: string }; onPick: (row: PhraseRow, on: boolean) => void; onClose: () => void }) {
  const [scope, setScope] = useState<"mine" | "all">("mine");
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ q: string; rows: PhraseRow[] }>({ q: "", rows: [] });
  const [error, setError] = useState<string | null>(null);
  const fetcher = useCallback((cursor: unknown) => api.byContributor(userId, "recent", cursor, 30), [userId]);
  const mine = usePaged<PhraseRow>(fetcher);
  const text = q.trim();

  useEffect(() => {
    if (scope !== "all" || !text) return;
    let alive = true;
    const timer = setTimeout(() => {
      extras
        .search(text)
        .then((rows) => {
          if (!alive) return;
          setFound({ q: text, rows });
          setError(null);
        })
        .catch((e: Error) => alive && setError(e.message));
    }, 350);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [scope, text]);

  const full = max > 1 && selected.length >= max;
  const lower = text.toLowerCase();
  const rows = scope === "mine" ? mine.rows.filter((r) => !lower || r.phrase.toLowerCase().includes(lower)) : text && found.q === text ? found.rows : [];
  const searching = scope === "all" && !!text && found.q !== text;

  return (
    <div className="border border-line-ctrl bg-well p-3 flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Tabs<"mine" | "all">
          label="Pick from"
          value={scope}
          onChange={setScope}
          items={[
            { key: "mine", label: "Your phrases" },
            { key: "all", label: "Everyone's" },
          ]}
        />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={scope === "mine" ? "Filter your phrases" : "Words or a value, e.g. satan 666"} aria-label="Search phrases" className={`${inputClass} max-w-[22em] text-small py-[0.4em]`} />
        <button type="button" onClick={onClose} aria-label="Close" className="ml-auto bg-transparent border-0 p-0 text-ink-3 hover:text-ink-1 cursor-pointer text-[120%] leading-none">
          ×
        </button>
      </div>
      {(error || mine.error) && <p className="m-0 text-tiny text-danger-text">{error ?? mine.error}</p>}
      <ul className="m-0 p-0 list-none max-h-[20em] overflow-y-auto">
        {rows.map((row) => {
          const on = selected.includes(row.submission_id);
          return (
            <li key={row.submission_id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-[0.45em] border-b border-line">
              <span className="text-ink-1 font-medium break-words min-w-0 flex-1">{row.phrase}</span>
              <CypherTag name={row.cipher} value={row.value} />
              <When iso={row.created_at} />
              <button type="button" aria-pressed={on} disabled={!on && full} onClick={() => onPick(row, !on)} className={`${miniBtn} ${on ? "bg-btn-active text-ink-1 border-ok-border" : ""} disabled:opacity-50 disabled:cursor-default`}>
                {on ? labels.on : labels.off}
              </button>
            </li>
          );
        })}
      </ul>
      {scope === "mine" && !mine.busy && mine.rows.length === 0 && <Empty>You have not published a phrase yet. Do it from News.</Empty>}
      {scope === "mine" && mine.busy && mine.rows.length === 0 && <Empty>Loading…</Empty>}
      {scope === "mine" && !lower && <LoadMore onClick={mine.more} busy={mine.busy} hasMore={mine.hasMore} />}
      {scope === "all" && !text && <Empty>Type a word or a value to search every published phrase.</Empty>}
      {scope === "all" && searching && <Empty>Searching…</Empty>}
      {scope === "all" && !!text && !searching && rows.length === 0 && <Empty>No published phrase matches.</Empty>}
      {full && <p className="m-0 text-micro text-ink-4">The list is full: unpin one to pin another.</p>}
    </div>
  );
}


/* ---------- Links: the member's sites and socials ---------- */

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** The links on a profile page. Nothing at all for a visitor when there are none. */
export function LinksCard({ links, canEdit, onEdit }: { links: ProfileLink[]; canEdit: boolean; onEdit?: () => void }) {
  if (!links.length && !canEdit) return null;
  return (
    <Card
      title="Links"
      action={
        canEdit && onEdit ? (
          <button type="button" onClick={onEdit} className={miniBtn}>
            Edit
          </button>
        ) : undefined
      }
    >
      {links.length ? (
        <ul className="m-0 p-0 list-none flex flex-col">
          {links.map((l) => (
            <li key={l.url} className="border-t border-line first:border-t-0">
              {/* each link lights up as a rounded box on hover, in the brand's lime */}
              <a
                href={l.url}
                target="_blank"
                rel="noopener noreferrer me"
                className="group -mx-2 my-[2px] flex items-baseline gap-2 rounded-[10px] px-2 py-[0.45em] no-underline transition-[background-color,box-shadow] hover:bg-[rgba(162,255,87,0.1)] hover:shadow-[inset_0_0_0_1px_rgba(162,255,87,0.5),0_0_14px_-6px_rgba(162,255,87,0.6)] focus-visible:bg-[rgba(162,255,87,0.1)] focus-visible:shadow-[inset_0_0_0_1px_rgba(162,255,87,0.5)]"
              >
                <span className="text-small font-semibold text-ink-1 group-hover:text-primary truncate">{l.label}</span>
                <span className="text-tiny text-ink-4 truncate">{hostOf(l.url)}</span>
                <span aria-hidden="true" className="ml-auto text-tiny text-ink-4 group-hover:text-primary">
                  ↗
                </span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 text-small text-ink-3">Your sites and socials, for anyone who opens your page. Up to {MAX_LINKS}.</p>
      )}
    </Card>
  );
}

/**
 * The colours for what a member is into: the site's neon set, no purple, orange or brown, ordered so
 * neighbours never match. Each interest takes the colour of its place in the
 * list of interests, so it is the same colour everywhere.
 */
const ROLE_COLOURS = ["#ff7ac6", "#7fe7ff", "#ffd166", "#a2ff57", "#ff5c7a", "#5ef2c2", "#6fa8ff", "#e8ff6b"];
function roleColour(id: string, place: number) {
  if (place >= 0) return ROLE_COLOURS[place % ROLE_COLOURS.length];
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return ROLE_COLOURS[h % ROLE_COLOURS.length];
}

/** One thing a member is into, as a chip in its own colour, the emoji first. On a member's page and your own. `options` is the whole list of interests. */
export function RoleChip({ id, options }: { id: string; options: { key: string; emoji: string; label: string }[] }) {
  const place = options.findIndex((r) => r.key === id);
  const option = options[place];
  return (
    <span
      style={{ "--rc": roleColour(id, place) } as CSSProperties}
      className="inline-flex items-center gap-[0.45em] rounded-full border border-[color-mix(in_srgb,var(--rc)_45%,transparent)] bg-[color-mix(in_srgb,var(--rc)_12%,transparent)] px-[0.8em] py-[0.3em] text-tiny font-semibold text-[color-mix(in_srgb,var(--rc)_80%,white)] shadow-[0_0_14px_-8px_var(--rc)] transition-[box-shadow,background-color] hover:bg-[color-mix(in_srgb,var(--rc)_20%,transparent)] hover:shadow-[0_0_16px_-4px_var(--rc)]"
    >
      {option ? (
        <>
          <span aria-hidden="true">{option.emoji}</span>
          {option.label}
        </>
      ) : (
        id.replace(/_/g, " ")
      )}
    </span>
  );
}

/** Edit the links: a name and an https address each, saved together. */
export function LinksEditor({ value, onSave }: { value: ProfileLink[]; onSave: (links: ProfileLink[]) => void }) {
  const [draft, setDraft] = useState<ProfileLink[]>(value.length ? value : [{ label: "", url: "" }]);
  const problems = draft.map((l) => (l.label || l.url ? linkProblem(l) : null));
  const kept = draft.filter((l) => l.label || l.url);
  const valid = kept.every((l) => !linkProblem(l));
  const changed = JSON.stringify(kept) !== JSON.stringify(value);
  const set = (i: number, patch: Partial<ProfileLink>) => setDraft((d) => d.map((l, n) => (n === i ? { ...l, ...patch } : l)));

  return (
    <div className="flex flex-col gap-2">
      {draft.map((l, i) => (
        <div key={i} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] gap-2 items-start">
          <input value={l.label} onChange={(e) => set(i, { label: e.target.value })} maxLength={40} placeholder="Name (YouTube, my site…)" aria-label={`Link ${i + 1} name`} className={inputClass} />
          <div className="flex flex-col gap-1 min-w-0">
            <input value={l.url} onChange={(e) => set(i, { url: e.target.value })} type="url" inputMode="url" maxLength={200} placeholder="https://" aria-label={`Link ${i + 1} address`} aria-invalid={!!problems[i]} className={inputClass} />
            {problems[i] && <span className="text-tiny text-danger-text">{problems[i]}</span>}
          </div>
          <button type="button" onClick={() => setDraft((d) => (d.length > 1 ? d.filter((_, n) => n !== i) : [{ label: "", url: "" }]))} aria-label="Remove this link" className={`${miniBtn} h-[2.1em]`}>
            ×
          </button>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setDraft((d) => [...d, { label: "", url: "" }])} disabled={draft.length >= MAX_LINKS} className={miniBtn}>
          + Add link
        </button>
        <span className="text-micro text-ink-4">
          {kept.length}/{MAX_LINKS}
        </span>
        <button type="button" onClick={() => onSave(kept.map((l) => ({ label: l.label.trim(), url: l.url.trim() })))} disabled={!valid || !changed} className={`${primaryBtn} ml-auto`}>
          Save links
        </button>
      </div>
    </div>
  );
}
