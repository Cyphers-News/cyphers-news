"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { glowMove } from "@/components/astro/Spotlight";
import { PersonBadge } from "@/components/astro/PeoplePanel";
import { useMyAvatar } from "@/components/astro/my-avatar";
import { setViewing, useBirth, useHydrated, usePeople } from "@/components/astro/birth-store";
import { Confirm, Empty } from "@/components/community/ui";
import { SearchPill } from "@/components/community/SearchPill";
import { fieldLabel, inputClass, miniBtn } from "@/components/form-styles";
import { ListSyncNote } from "@/components/ListSyncNote";
import { reportsSync } from "@/lib/account-lists/lists";
import { collections, useCollections } from "@/lib/reports/collections";
import { saved, useSaved, type Saved, SAVED_MAX } from "@/lib/reports/saved";
import { downloadSaved, excerptOf, fold, kindMeta, nameInTitle, pairInTitle, reportFromSaved, sameName, savedDay } from "@/lib/reports/library";
import { CompatBoard } from "@/components/astro/CompatBoard";
import { replayCompat } from "@/lib/reports/compat-board";
import { CollectionsBar, KeepIn } from "./Collections";
import { CoverCard } from "./ReportCover";
import { ReportView, type SavedActions } from "./ReportView";
import { parseTarot, wordsOf } from "@/lib/tarot/log";
import { TarotReplay } from "@/components/tarot/TarotReplay";

/**
 * A saved reading opened again, looking and moving as it did when it first
 * dropped: a compatibility reading redraws its match board (when both people
 * still give exactly the match that was saved); a tarot reading opens as
 * its own page, its cards dealt again (TarotReplay), the same one as in Tarot
 * reports; any other reading deals its sections in as the reading page does.
 */
function Reopened({ reading, kept }: { reading: Saved; kept: SavedActions }) {
  const me = useBirth();
  const people = usePeople();
  const board = useMemo(() => (reading.kind === "compatibility" ? replayCompat(reading, [me, ...people.map((p) => p.birth)]) : null), [reading, me, people]);
  const tarot = useMemo(() => (reading.kind === "tarot" ? parseTarot(reading) : null), [reading]);
  if (board) return <CompatBoard match={board.match} a={board.ca} b={board.cb} da={board.da} db={board.db} ea={board.ea} eb={board.eb} exprNote={board.exprNote} names={board.names} zodiac={board.zodiac} report={board.report} kept={kept} />;
  if (tarot)
    return (
      <TarotReplay entry={tarot} id={`saved-${reading.id}`}>
        <TarotWords kept={kept} />
      </TarotReplay>
    );
  return (
    <>
      {reading.kind === "compatibility" && /\bRead as (lovers|friends)\b/.test(reading.subtitle) && (
        <p className="m-0 text-tiny text-ink-3">The match board is drawn from both people&apos;s details as they were on the day you saved it. Those details have changed since (or someone left People), so here is the reading exactly as saved.</p>
      )}
      <ReportView report={reportFromSaved(reading)} kept={kept} />
    </>
  );
}

/**
 * Beside a tarot reading's name and note: its words, to copy or save, and
 * taking it out. They were a fold under the page that showed the whole
 * reading a second time.
 */
function TarotWords({ kept }: { kept: SavedActions }) {
  const [copied, setCopied] = useState("");
  const quiet = `${miniBtn} min-h-[40px] justify-center`;
  // the red takes the grey's place: side by side in one class the grey won
  const red = quiet.replace("text-ink-2", "text-danger-text").replace("hover:text-ink-1", "hover:text-danger-text");
  const copy = () => navigator.clipboard?.writeText(wordsOf(kept.text)).then(() => setCopied("Copied ✓"), () => setCopied("Could not copy"));
  return (
    <section className="flex flex-col gap-2" aria-label="This reading">
      <span className={fieldLabel}>This reading</span>
      {/* in even columns: two and one under both on a phone, three on a tablet, one under the other beside the note on a computer */}
      <div className="grid grid-cols-2 min-[560px]:grid-cols-3 desk:grid-cols-1 gap-2">
        <button type="button" className={quiet} onClick={copy} onBlur={() => setCopied("")}>
          <span role="status">{copied || "Copy the words"}</span>
        </button>
        <button type="button" className={quiet} onClick={kept.onDownload}>
          Save as text
        </button>
        <Confirm label="Delete this reading" confirm="Sure? It can't be undone" danger className={`${red} max-[559px]:col-span-2`} onConfirm={kept.onRemove} />
      </div>
    </section>
  );
}

/** One column: a person and the readings kept for them. */
type Shelf = { key: string; name: string; you: boolean; personId: string | null; items: Saved[] };
type Person = { key: string; name: string; you: boolean; personId: string | null };
type People = { id: string; birth: { name: string } }[];

/** The field look for the two filters, sized to their words rather than the whole row. */
const SELECT = `${inputClass.replace("w-full", "w-auto max-w-full")} text-[16px] desk:text-small py-[0.5em]`;

/** One colour per person after you, so each column reads as its own. */
const PERSON_TINT = ["#3ae1da", "#ff8fc8", "#9cc8ff", "#ffd447", "#6dffb8", "#ff5a6e"];

/** Whose a name is: yours (your birth name, or "you"), a saved person's, or someone only named in a title. */
function personOf(name: string | null, myName: string, people: People): Person {
  if (!name || sameName(name, "you") || (myName.trim() && sameName(name, myName))) return { key: "you", name: myName.trim() || "You", you: true, personId: null };
  const p = people.find((x) => x.birth.name.trim() && sameName(x.birth.name, name));
  if (p) return { key: p.id, name: p.birth.name.trim(), you: false, personId: p.id };
  return { key: `name:${name.toLowerCase()}`, name, you: false, personId: null };
}

/** Everyone a reading is about: its one person, both people of a match, nobody for tarot, reiki or a brand. */
function peopleIn(s: Saved, myName: string, people: People): Person[] {
  if (s.kind === "compatibility") {
    const pair = pairInTitle(s);
    return pair ? pair.map((n) => personOf(n, myName, people)) : [];
  }
  return kindMeta(s.kind).person ? [personOf(nameInTitle(s), myName, people)] : [];
}

/**
 * What the library knows about each reading, worked out once per change to
 * the list: who it is about, the text a search looks through, and the line
 * on its cover. Plus the kinds and the people there are, for the filters.
 */
function indexOf(list: Saved[], myName: string, people: People) {
  const whose = new Map<string, string[]>();
  const hay = new Map<string, string>();
  const excerpt = new Map<string, string>();
  const persons = new Map<string, Person>();
  const kinds = new Map<string, number>();
  for (const s of list) {
    const ps = peopleIn(s, myName, people);
    whose.set(s.id, ps.map((p) => p.key));
    for (const p of ps) if (!persons.has(p.key)) persons.set(p.key, p);
    hay.set(s.id, fold([s.title, s.subtitle, kindMeta(s.kind).label, ...ps.map((p) => p.name), s.text].join("\n")));
    excerpt.set(s.id, excerptOf(s));
    kinds.set(s.kind, (kinds.get(s.kind) ?? 0) + 1);
  }
  // you first, then People in their own order, then anyone only named, by name
  const order = (p: Person) => (p.you ? -1 : p.personId ? people.findIndex((x) => x.id === p.personId) : people.length);
  const who = [...persons.values()].sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name));
  const kindList = [...kinds.entries()].map(([kind, n]) => ({ kind, n, label: kindMeta(kind).label })).sort((a, b) => a.label.localeCompare(b.label));
  return { whose, hay, excerpt, who, kinds: kindList };
}

/**
 * Every reading you saved, filed by whose it is: your own column first, a
 * column for each friend, and compatibility on a shelf of its own. A card
 * opens the reading as it looked when you saved it. `scope` keeps to one
 * section's own readings (Astrology's Reports, Gematria's); "all" is every
 * reading, Legacy's Reports. Gematria's readings lie on one shelf, unfiled.
 *
 * Above the shelves: a search through every word of every reading, filters
 * by kind and by person, and the member's own collections (kept in this
 * browser). While filtering, the shelves keep their filing but show only
 * what matches, and shelves with nothing left step aside.
 */
/** What each scope says when it has nothing yet, and where its first reading is made. */
const EMPTY_COPY: Record<Scope, { line: string; more: string; go: string; href: string | null }> = {
  astrology: {
    line: "Nothing saved yet. Open a reading and press ◆ Save: it lands here, under the person it is about.",
    more: "Readings by topic (love, friendship, career, money, home, creativity, purpose) are on Chart › Reading. Year ahead and Compatibility have their own pages.",
    go: "Read your chart ›",
    href: null,
  },
  gematria: {
    line: "No gematria readings saved yet. Read your own name or a brand and press ◆ Save: it lands here.",
    more: "Personal gematria reads your name and birth date; Brand gematria reads a brand, a project or a title.",
    go: "Personal gematria ›",
    href: "/personal-gematria",
  },
  all: {
    line: "Nothing saved yet. Every reading you save lands here: astrology, tarot, gematria, your soul record and reiki.",
    more: "Each section keeps its own too: Astrology › Reports, Tarot › Tarot reports, Gematria › Reports.",
    go: "Read your chart ›",
    href: null,
  },
};

type Scope = "astrology" | "gematria" | "all";

export function SavedLibrary({ scope }: { scope: Scope }) {
  const list = useSaved();
  const mine = useCollections();
  const me = useBirth();
  const people = usePeople();
  const pic = useMyAvatar();
  const ready = useHydrated();
  const router = useRouter();
  const [open, setOpen] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("all");
  const [who, setWho] = useState("all");
  const [col, setCol] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  // opening a reading starts at its top, so its entrance plays on screen; going back returns to its card
  const top = useRef<HTMLDivElement>(null);
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (open) {
      last.current = open;
      top.current?.scrollIntoView({ block: "start" });
      // a tarot reading opens on its title, its rating and the whole of its download: on a small phone the buttons over it make way
      top.current?.querySelector("[data-download]")?.scrollIntoView({ block: "nearest" });
    } else if (last.current) {
      document.querySelector(`[data-saved="${CSS.escape(last.current)}"]`)?.scrollIntoView({ block: "center" });
      last.current = null;
    }
  }, [open]);

  const shown = useMemo(() => list.filter((s) => scope === "all" || kindMeta(s.kind).home === scope), [list, scope]);
  // gematria's few readings lie on one shelf; elsewhere each person has a column
  const columns = scope !== "gematria";
  const index = useMemo(() => indexOf(shown, me.name, people), [shown, me.name, people]);

  // a filter whose choice has gone (its last reading removed, its collection deleted) falls back to all
  const active = mine.find((c) => c.id === col) ?? null;
  const kindOn = index.kinds.some((k) => k.kind === kind) ? kind : "all";
  const whoOn = index.who.some((p) => p.key === who) ? who : "all";
  /** The collection being filled, while readings are being picked for it. */
  const picks = picking && active ? active : null;
  const terms = useMemo(() => fold(q).split(/\s+/).filter(Boolean), [q]);
  const filtering = terms.length > 0 || kindOn !== "all" || whoOn !== "all" || (!!active && !picking);

  const found = useMemo(() => {
    const inCol = active && !picking ? new Set(active.ids) : null;
    return shown.filter(
      (s) =>
        (kindOn === "all" || s.kind === kindOn) &&
        (whoOn === "all" || (index.whose.get(s.id) ?? []).includes(whoOn)) &&
        (!inCol || inCol.has(s.id)) &&
        terms.every((t) => (index.hay.get(s.id) ?? "").includes(t)),
    );
  }, [shown, index, kindOn, whoOn, active, picking, terms]);
  const filed = useMemo(() => file(found, me.name, people, columns), [found, me.name, people, columns]);
  // each person keeps the colour of their place among all the shelves, so a filter never repaints a column
  const tints = useMemo(() => {
    const all = file(shown, me.name, people, columns).shelves;
    return new Map(all.map((sh, i) => [sh.key, sh.you ? "#a2ff57" : PERSON_TINT[(i - 1 + PERSON_TINT.length) % PERSON_TINT.length]]));
  }, [shown, me.name, people, columns]);
  const shelves = filtering ? filed.shelves.filter((sh) => sh.items.length > 0) : filed.shelves;
  const { pairs, other } = filed;

  // how many of the readings shown here each collection holds (a reading gone from the list drops out)
  const counts = useMemo(() => {
    const here = new Set(shown.map((s) => s.id));
    return new Map(mine.map((c) => [c.id, c.ids.filter((id) => here.has(id)).length]));
  }, [mine, shown]);

  const reading = shown.find((s) => s.id === open) ?? null;

  if (reading) {
    return (
      <div ref={top} className="flex flex-col gap-4 scroll-mt-24">
        <div className="flex flex-wrap items-start justify-between gap-2 print:hidden">
          <button type="button" onClick={() => setOpen(null)} className="self-start rounded-full border border-line-ctrl bg-transparent px-4 py-[7px] text-tiny text-ink-2 hover:text-ink-1 hover:border-line-lime cursor-pointer">
            ‹ All saved readings
          </button>
          <KeepIn id={reading.id} tint={kindMeta(reading.kind).c} />
        </div>
        <Reopened
          key={reading.id}
          reading={reading}
          kept={{
            savedOn: savedDay(reading.savedAt),
            text: reading.text,
            onDownload: () => downloadSaved(reading),
            onRemove: () => {
              saved.remove(reading.id);
              collections.forget([reading.id]);
              setOpen(null);
            },
          }}
        />
      </div>
    );
  }

  const readNew = (personId: string | null) => {
    setViewing(personId);
    router.push("/astrology?view=reading" as never);
  };

  const clear = () => {
    setQ("");
    setKind("all");
    setWho("all");
    setCol(null);
    setPicking(false);
  };

  /** A reading's cover: it opens the reading, or while picking puts it in the collection or takes it out. */
  const cover = (s: Saved, i: number, badge?: ReactNode) => {
    const picked = picks ? picks.ids.includes(s.id) : undefined;
    return (
      <CoverCard
        s={s}
        i={i}
        excerpt={index.excerpt.get(s.id) ?? ""}
        badge={badge}
        picked={picked}
        onPress={() => (picks ? collections.put(picks.id, [s.id], !picked) : setOpen(s.id))}
      />
    );
  };

  const nothing = found.length === 0;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="m-0 font-display text-[clamp(1.8rem,3vw,2.4rem)] leading-none tracking-[0.02em] text-ink-1">Your saved readings</h2>
        <p className="m-0 text-tiny text-ink-4 text-right max-w-[34em]">
          <ListSyncNote sync={reportsSync} thing="your readings" /> Up to {SAVED_MAX} readings: past that, saving one lets the oldest go.
        </p>
      </div>
      {!ready ? (
        <div className="grid gap-4 desk:grid-cols-3" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <span key={i} className="block h-40 rounded-[22px] bg-[rgba(255,255,255,0.05)] animate-pulse" />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <div className="rounded-[22px] border border-[rgba(255,255,255,0.1)] bg-[rgba(5,8,7,0.55)] p-5 flex flex-col gap-3">
          <p className="m-0 text-small text-ink-2">{EMPTY_COPY[scope].line}</p>
          <p className="m-0 text-tiny text-ink-3">{EMPTY_COPY[scope].more}</p>
          <button
            type="button"
            onClick={() => {
              const href = EMPTY_COPY[scope].href;
              if (href) router.push(href as never);
              else readNew(null);
            }}
            className="self-start rounded-full border-0 px-4 py-[7px] text-tiny font-bold uppercase tracking-[0.1em] text-[#06100a] bg-primary cursor-pointer"
          >
            {EMPTY_COPY[scope].go}
          </button>
        </div>
      ) : (
        <>
          {/* find: words, a kind, a person; then the member's own collections */}
          <div className="flex flex-col gap-3 rounded-[22px] rounded-bl-[8px] border border-[rgba(255,255,255,0.08)] bg-[rgba(5,8,7,0.55)] p-3 desk:p-4">
            <div className="flex flex-wrap items-center gap-2">
              <SearchPill value={q} onChange={setQ} placeholder="Search your readings" label="Search your saved readings" className="flex-[1_1_16rem] max-w-[560px]" />
              {index.kinds.length > 1 && (
                <select value={kindOn} onChange={(e) => setKind(e.target.value)} aria-label="Kind of reading" className={SELECT}>
                  <option value="all">Every kind</option>
                  {index.kinds.map((k) => (
                    <option key={k.kind} value={k.kind}>
                      {k.label} ({k.n})
                    </option>
                  ))}
                </select>
              )}
              {index.who.length > 1 && (
                <select value={whoOn} onChange={(e) => setWho(e.target.value)} aria-label="Whose reading" className={SELECT}>
                  <option value="all">Everyone</option>
                  {index.who.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.you ? (p.name === "You" ? "You" : `You (${p.name})`) : p.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <CollectionsBar
              list={mine}
              counts={counts}
              active={active}
              picking={!!picks}
              onPick={(id) => {
                setCol(id);
                setPicking(false);
              }}
              onPicking={setPicking}
            />
            {picks ? (
              <p className="m-0 text-tiny text-ink-2" role="status">
                Picking for <span className="font-semibold text-ink-1">{picks.name}</span>: press a reading to put it in, press again to take it out. Readings stay where they are filed.
              </p>
            ) : (
              filtering && (
                <p className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-tiny text-ink-3" role="status">
                  <span>
                    <span className="num text-ink-1">{found.length}</span> of <span className="num">{shown.length}</span> readings
                  </span>
                  <button type="button" onClick={clear} className="border-0 bg-transparent p-0 text-tiny text-ink-2 underline underline-offset-4 hover:text-ink-1 cursor-pointer">
                    Clear filters
                  </button>
                </p>
              )
            )}
          </div>

          {nothing ? (
            active && !picking && terms.length === 0 && kindOn === "all" && whoOn === "all" ? (
              <div className="flex flex-col items-center gap-3">
                <Empty>Nothing in {active.name} yet. Press Add or remove readings, then press the readings you want in it.</Empty>
                <button type="button" onClick={() => setPicking(true)} className="rounded-full border-0 px-4 py-[7px] text-tiny font-bold uppercase tracking-[0.1em] text-[#06100a] bg-primary cursor-pointer">
                  + Add readings
                </button>
              </div>
            ) : (
              <Empty>No saved readings match. Try other words, or clear the filters.</Empty>
            )
          ) : (
            <>
              {shelves.length > 0 && (
                <div className="grid gap-4 grid-cols-1 min-[700px]:grid-cols-2 desk:grid-cols-[repeat(auto-fit,minmax(280px,1fr))] items-start" data-in="" onPointerMove={glowMove}>
                  {shelves.map((sh, i) => (
                    <Column
                      key={sh.key}
                      shelf={sh}
                      tint={tints.get(sh.key) ?? PERSON_TINT[i % PERSON_TINT.length]}
                      pic={sh.you ? pic : null}
                      cover={cover}
                      onNew={!picks && (sh.you || sh.personId) ? () => readNew(sh.personId) : undefined}
                    />
                  ))}
                </div>
              )}
              {pairs.length > 0 && (
                <section aria-labelledby="lib-compat" className="flex flex-col gap-3">
                  <h3 id="lib-compat" className="m-0 flex items-center gap-2 font-display font-normal text-[26px] leading-none tracking-[0.03em] text-[#ff8fc8]">
                    <span aria-hidden="true">♡</span> Compatibility
                  </h3>
                  <ul className="m-0 p-0 list-none grid gap-3 grid-cols-1 min-[560px]:grid-cols-2 desk:grid-cols-3" data-in="" onPointerMove={glowMove}>
                    {pairs.map((s, i) => {
                      const names = pairInTitle(s) ?? [s.title, ""];
                      return (
                        <li key={s.id}>
                          {cover(
                            s,
                            i,
                            <span className="flex">
                              <PersonBadge name={names[0]} src={sameName(names[0], me.name) || sameName(names[0], "you") ? pic : null} on size={32} />
                              <span className="-ml-2.5">
                                <PersonBadge name={names[1] || "?"} src={sameName(names[1], me.name) ? pic : null} on size={32} />
                              </span>
                            </span>,
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}
              {other.length > 0 && (
                <section aria-labelledby="lib-other" className="flex flex-col gap-3">
                  <h3 id="lib-other" className="m-0 font-display font-normal text-[26px] leading-none tracking-[0.03em] text-ink-1">
                    {scope === "gematria" ? "Your gematria readings" : andList([...new Set(other.map((s) => kindMeta(s.kind).label))])}
                  </h3>
                  <ul className="m-0 p-0 list-none grid gap-3 grid-cols-1 min-[560px]:grid-cols-2 desk:grid-cols-3" data-in="" onPointerMove={glowMove}>
                    {other.map((s, i) => (
                      <li key={s.id}>{cover(s, i)}</li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          )}
          {!filtering && !picks && (
            <Confirm
              label={scope === "all" ? "Remove every saved reading" : scope === "gematria" ? "Remove every saved gematria reading" : "Remove every saved chart reading"}
              confirm={`Remove all ${shown.length}? This can't be undone.`}
              onConfirm={() => {
                const ids = shown.map((s) => s.id);
                saved.removeMany(ids);
                collections.forget(ids);
              }}
              danger
              className="self-start"
            />
          )}
        </>
      )}
    </div>
  );
}

/** A person's column: their picture, their name and the covers of the readings kept for them, newest first. */
function Column({ shelf, tint, pic, cover, onNew }: { shelf: Shelf; tint: string; pic: string | null; cover: (s: Saved, i: number) => ReactNode; onNew?: () => void }) {
  return (
    <section
      aria-label={`${shelf.name}'s readings`}
      className="@container flex flex-col gap-2 rounded-[24px] rounded-bl-[8px] border p-3"
      style={{ borderColor: `${tint}33`, background: `radial-gradient(120% 60% at 0% 0%, ${tint}1c, transparent 60%), rgba(5,8,7,0.6)` }}
    >
      <header className="flex items-center gap-2.5 px-1 pb-1">
        <PersonBadge name={shelf.name} src={pic} on size={40} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-display text-[22px] leading-none tracking-[0.03em]" style={{ color: tint }}>
            {shelf.you ? "You" : shelf.name}
          </span>
          <span className="block text-micro text-ink-4">
            {shelf.items.length} saved{shelf.you && shelf.name !== "You" ? ` · ${shelf.name}` : ""}
          </span>
        </span>
        {onNew && (
          <button type="button" onClick={onNew} className="rounded-full border border-[rgba(255,255,255,0.14)] bg-transparent px-3 py-[5px] text-micro text-ink-2 hover:text-ink-1 cursor-pointer" style={{ borderColor: `${tint}55` }}>
            + New
          </button>
        )}
      </header>
      {shelf.items.length === 0 ? (
        <p className="m-0 px-1 text-tiny text-ink-3">Nothing kept yet. Read a topic on the Chart and press ◆ Save.</p>
      ) : (
        // one cover a row in a narrow column; two or three when the column has the width (a single person's shelf)
        <ul className="m-0 p-0 list-none grid gap-2.5 grid-cols-1 @2xl:grid-cols-2 @5xl:grid-cols-3">
          {shelf.items.map((s, i) => (
            <li key={s.id}>{cover(s, i)}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * Files each reading under its person by the name in its title: your own
 * (your birth name, or "you" when no name was given), then each saved
 * person, then anyone else named. Compatibility goes to its own shelf, tarot,
 * reiki and brands to theirs; without `columns`, everything goes there.
 */
function file(list: Saved[], myName: string, people: People, columns = true) {
  const you: Shelf = { key: "you", name: myName.trim() || "You", you: true, personId: null, items: [] };
  const byPerson = new Map<string, Shelf>();
  const byName = new Map<string, Shelf>();
  const pairs: Saved[] = [];
  const other: Saved[] = [];
  for (const s of list) {
    if (s.kind === "compatibility" && columns) {
      pairs.push(s);
      continue;
    }
    if (!columns || !kindMeta(s.kind).person) {
      other.push(s);
      continue;
    }
    const p = personOf(nameInTitle(s), myName, people);
    if (p.you) {
      you.items.push(s);
      continue;
    }
    const into = p.personId ? byPerson : byName;
    const sh = into.get(p.key) ?? { key: p.key, name: p.name, you: false, personId: p.personId, items: [] };
    sh.items.push(s);
    into.set(p.key, sh);
  }
  const friends = people.map((p) => byPerson.get(p.id)).filter((x): x is Shelf => !!x);
  const named = [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
  return { shelves: columns ? [you, ...friends, ...named] : [], pairs, other };
}

/** "Tarot", "Tarot and Reiki", "Soul record, Tarot and Reiki". */
function andList(words: string[]): string {
  return words.length < 2 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}
