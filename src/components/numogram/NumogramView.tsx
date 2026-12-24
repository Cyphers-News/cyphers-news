"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useRouter, useSearchParams } from "next/navigation";
import { CATEGORIES, CYPHERS } from "@/lib/cyphers/engine";
import { GATES, LEMURS, PLANETS, SYSTEMS, ZONE_LORE, currentOf, lemurFor, quasiName, syzygyOf, type Lemur, type Pair } from "@/lib/numogram/model";
import { AQ, NAME_MAX, chain, decodeOne, read, working, type Decoded, type Problem, type Reading } from "@/lib/numogram/decode";
import { DEFAULT_LOOK, PRESETS, clearLook, decodeLook, encodeLook, inkOn, lightsOf, presetLook, saveLook, useLook, type Focus, type Look, type Show, type SyKey } from "@/lib/numogram/look";
import { PageHead } from "@/components/community/ui";
import { miniBtn, primaryBtn } from "@/components/form-styles";
import c from "@/components/community/chart.module.css";
import { DownloadPreview, type Made } from "@/components/export/DownloadPreview";
import dl from "@/components/export/download.module.css";
import { useArt } from "@/lib/numogram/bodies";
import { NO_ZONES, Poster } from "./Plate";
import { GridStage } from "./GridStage";
import { pngBlob, svgBlob } from "./export";
import s from "./numogram.module.css";

type PageSize = "A4" | "A3" | "letter";
type Tab = "apparatus" | "lemurs" | "decode";
type Names = { a: string; b: string; cy: string };

const useMounted = () =>
  useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

const pad = (n: number) => String(n).padStart(2, "0");
const lemurByMesh = (mesh: number | null) => (mesh === null ? null : (LEMURS.find((l) => l.mesh === mesh) ?? null));

/**
 * The Numogram page, laid out after the calculator's own: the
 * drawing on an open grid you drag and zoom, with panels that pop in over
 * its right side: the apparatus (open from the start: the zones to read,
 * regions, layers, colour), the 45 Lemurs of the Pandemonium, and Decode,
 * two names onto the zones. Hover a zone to light what belongs to it,
 * click to read it; hover a Lemur to see its span, click to hold it.
 * Download makes the poster and shows it before it saves.
 */
export function NumogramView() {
  const [look, setLook] = useLook();
  /** the zones picked, in the order they were, each toggled on and off on its own */
  const [sel, setSel] = useState<readonly number[]>(NO_ZONES);
  /** a Lemur held from the deck, by its mesh number */
  const [held, setHeld] = useState<number | null>(null);
  /** a Lemur hovered (or focused) in the deck: shown on the grid while it is */
  const [peek, setPeek] = useState<number | null>(null);
  const [names, setNames] = useState<Names>({ a: "", b: "", cy: AQ });
  /** the panel popped in over the grid's right side, if one is: the apparatus to start with */
  const [panel, setPanel] = useState<Tab | null>("apparatus");
  // the zones from solid balls (-1) through balls of energy (0) to planets (1): every visit opens on energy
  const [form, setForm] = useState(0);
  const [page, setPage] = useState<PageSize>("A4");
  const [inkSaver, setInkSaver] = useState(false);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState("");
  const exportRef = useRef<SVGSVGElement>(null);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const mounted = useMounted();
  const params = useSearchParams();
  const router = useRouter();

  // typing in the decoder takes over the lighting from a picked zone or a held Lemur (a cypher change with nothing typed changes nothing)
  const edit = (patch: Partial<Names>) => {
    setNames((n) => ({ ...n, ...patch }));
    if (patch.cy === undefined || names.a.trim() || names.b.trim()) {
      setSel(NO_ZONES);
      setHeld(null);
    }
  };
  const da = decodeOne(names.a, names.cy);
  const db = decodeOne(names.b, names.cy);
  const okA = da && !("error" in da) ? da : null;
  const okB = db && !("error" in db) ? db : null;
  // one name alone, whichever field it is in, is read on its own
  const first = okA ?? okB;
  const reading = first ? read(first, okA && okB ? okB : null) : null;
  const za = reading?.a.zone ?? null;
  const zb = reading && reading.kind !== "one" ? reading.b.zone : null;
  const decoded = useMemo<Pair | null>(() => (za === null ? null : { a: za, b: zb }), [za, zb]);
  const shownDemon = lemurByMesh(peek ?? held);
  const da2 = shownDemon?.a ?? null;
  const db2 = shownDemon?.b ?? null;
  const demonPair = useMemo<Pair | null>(() => (da2 === null ? null : { a: da2, b: db2 }), [da2, db2]);
  const pair = demonPair ?? decoded;

  // a zone toggles on or off on its own, and the last one picked is read at the top of the apparatus;
  // picking zones lets go of a region (Torque, Warp, Plex), so clicking them off again lights everything
  const pick = (z: number) => {
    setSel((cur) => (cur.includes(z) ? cur.filter((x) => x !== z) : [...cur, z]));
    setHeld(null);
    setPanel("apparatus");
    if (look.focus !== "all") setLook({ focus: "all" });
  };
  const clear = () => {
    setSel(NO_ZONES);
    setHeld(null);
  };
  const hold = (mesh: number) => {
    setHeld((h) => (h === mesh ? null : mesh));
    setSel(NO_ZONES);
  };
  // a Lemur picked from a zone's reading opens in the deck, held
  const meet = (mesh: number) => {
    setHeld(mesh);
    setSel(NO_ZONES);
    setPanel("lemurs");
  };

  // a shared look arrives as ?look=: keep it, then tidy the address
  useEffect(() => {
    const shared = params.get("look");
    if (!shared) return;
    const l = decodeLook(shared);
    if (l) saveLook(l);
    router.replace("/numogram", { scroll: false });
  }, [params, router]);

  // printing (from the download pop-up) shows the flat poster alone, on the page size picked
  useEffect(() => {
    const style = document.createElement("style");
    style.textContent = `@page { size: ${page === "letter" ? "letter" : page} portrait; margin: 8mm; }`;
    const before = () => {
      document.documentElement.classList.add("num-printing");
      document.head.appendChild(style);
    };
    const after = () => {
      document.documentElement.classList.remove("num-printing");
      style.remove();
    };
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
      after();
    };
  }, [page]);

  const flash = (text: string) => {
    setNote(text);
    window.setTimeout(() => setNote((n) => (n === text ? "" : n)), 3000);
  };

  const cosmic = look.orb === "cosmic";
  const art = useArt([...new Set(Object.values(lightsOf(look)))], cosmic);
  const morph = (v: number) => {
    setForm(v);
    // the slider is the solid-energy-planets zones: moving it brings them back from another style
    if (!cosmic) setLook({ orb: "cosmic" });
  };

  const exportLook = useMemo(() => (inkSaver ? presetLook("paper", look) : look), [inkSaver, look]);
  const fileName = (exportLook.title.trim() || "numogram").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "numogram";

  const make = async (fmt: string): Promise<Made> => {
    const svg = exportRef.current;
    if (!svg) throw new Error("The drawing isn’t ready yet. Try again in a moment.");
    if (fmt === "svg") return { blob: await svgBlob(svg), name: `${fileName}.svg` };
    return { blob: await pngBlob(svg, fmt === "png4" ? 4 : 2), name: `${fileName}${fmt === "png4" ? "-large" : ""}.png` };
  };

  const copyLink = async () => {
    const url = `${location.origin}/numogram?look=${encodeLook(look)}`;
    try {
      await navigator.clipboard.writeText(url);
      flash("Link copied: whoever opens it gets this look.");
    } catch {
      flash("Could not copy the link.");
    }
  };

  const L = lightsOf(look);
  const TABS: [Tab, string, string][] = [
    ["apparatus", "Apparatus", "⚙︎"],
    ["lemurs", "Lemurs", "✶"],
    ["decode", "Decode", "◈"],
  ];

  return (
    <div className="flex flex-col gap-4">
      {/* the slider sits in the head, between the title and Download, so the grid below is all drawing */}
      <div className={s.head}>
        <PageHead kicker="CCRU" title="Numogram">
          <div className={s.headStrip}>
            <ControlStrip look={look} setLook={setLook} form={cosmic ? form : 0} onForm={morph} />
          </div>
          <div className={`${s.headActs} flex flex-wrap items-center justify-end gap-2`}>
            <span role="status" className="text-tiny text-ink-3">
              {note}
            </span>
            <button type="button" className={miniBtn} onClick={copyLink} title="A link that opens the Numogram looking like this">
              Copy link
            </button>
            <button type="button" className={primaryBtn} onClick={() => setSaving(true)}>
              <span aria-hidden="true">↓</span> Download
            </button>
          </div>
        </PageHead>
      </div>

      {/* a Lemur hovered or held in the deck shows over a picked zone */}
      <GridStage look={look} sel={demonPair ? NO_ZONES : sel} idp={`${uid}s`} form={form} art={art} pair={pair} onPick={pick} onClear={clear} panelOpen={panel !== null}>
        <div className={s.launch} role="group" aria-label="Panels">
          {TABS.map(([id, label, icon]) => (
            <button key={id} type="button" className={s.launchBtn} aria-pressed={panel === id} aria-controls={`${uid}-panel`} onClick={() => setPanel((p) => (p === id ? null : id))}>
              <span aria-hidden="true" className={s.launchIcon}>
                {icon}
              </span>
              {label}
            </button>
          ))}
        </div>

        {panel && (
          <aside
            key={panel}
            id={`${uid}-panel`}
            className={s.side}
            aria-label={TABS.find((t) => t[0] === panel)![1]}
            onKeyDown={(e) => {
              if (e.key === "Escape") setPanel(null);
            }}
          >
            <header className={s.sideHead}>
              <h2 className={s.sideTitle}>{TABS.find((t) => t[0] === panel)![1]}</h2>
              <button type="button" className={s.sideX} aria-label="Close the panel" onClick={() => setPanel(null)}>
                ✕
              </button>
            </header>
            <div className={s.panel}>
              {panel === "apparatus" && <Apparatus look={look} setLook={setLook} sel={sel} onPick={pick} onMeet={meet} onClear={() => setSel(NO_ZONES)} />}
              {panel === "lemurs" && <DemonDeck L={L} held={held} onHold={hold} onPeek={setPeek} />}
              {panel === "decode" && <DecodePanel names={names} onEdit={edit} da={da} db={db} reading={reading} L={L} onPick={pick} />}
            </div>
          </aside>
        )}
      </GridStage>

      <Sources />

      {/* the flat poster, for download (hidden) and for print (alone on the page) */}
      <div className={s.offscreen} aria-hidden="true">
        <Poster look={exportLook} idp={`${uid}e`} form={form} art={art} svgRef={exportRef} />
      </div>
      {mounted &&
        createPortal(
          <div className={s.print} aria-hidden="true">
            <Poster look={exportLook} idp={`${uid}p`} form={form} art={art} />
          </div>,
          document.body,
        )}

      {saving && (
        <DownloadPreview
          title="Download your Numogram"
          what="The whole drawing as a poster, in the colours and layers you have on it now."
          formats={[
            { id: "png", label: "PNG", hint: "A picture, twice the size it is drawn: right for posting and sharing." },
            { id: "png4", label: "PNG large", hint: "Four times the size, for a big print." },
            { id: "svg", label: "SVG", hint: "A vector drawing: sharp at any size, and editable." },
          ]}
          make={make}
          version={`${JSON.stringify(exportLook)}|${form}`}
          tint={L["3::6"]}
          onSaved={(name) => flash(`Saved ${name} to your downloads.`)}
          onClose={() => setSaving(false)}
        >
          <span className={dl.label}>On the poster</span>
          <label className={dl.field}>
            <span className={dl.hint}>Title</span>
            <input className={dl.input} value={look.title} maxLength={60} onChange={(e) => setLook({ title: e.target.value })} />
          </label>
          <label className={dl.field}>
            <span className={dl.hint}>Caption</span>
            <input className={dl.input} value={look.caption} maxLength={120} onChange={(e) => setLook({ caption: e.target.value })} />
          </label>
          <label className={dl.check}>
            <input type="checkbox" checked={look.show.title} onChange={(e) => setLook({ show: { ...look.show, title: e.target.checked } })} />
            Title and caption on top
          </label>
          <label className={dl.check}>
            <input type="checkbox" checked={look.show.pandemonium} onChange={(e) => setLook({ show: { ...look.show, pandemonium: e.target.checked } })} />
            The 45 Lemurs in a table under it
          </label>
          <label className={dl.check}>
            <input type="checkbox" checked={inkSaver} onChange={(e) => setInkSaver(e.target.checked)} />
            Ink saver: on white, for a home printer
          </label>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <button
              type="button"
              className={dl.link}
              onClick={() => {
                setSaving(false);
                window.setTimeout(() => window.print(), 80);
              }}
            >
              Print it instead
            </button>
            <Pills label="Page size" value={page} onChange={setPage} options={[["A4", "A4"], ["A3", "A3"], ["letter", "Letter"]]} />
          </span>
        </DownloadPreview>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ the bar over the grid

/**
 * Over the grid: the slider that turns the zones from solid balls into
 * balls of energy and on into planets (every
 * visit opens on energy, in the middle), and the neon flow along
 * the currents, on or off and how strong.
 */
function ControlStrip({ look, setLook, form, onForm }: { look: Look; setLook: (p: Partial<Look>) => void; form: number; onForm: (v: number) => void }) {
  const L = lightsOf(look);
  const stage = form <= -0.6 ? "Solid" : form < -0.1 ? "Melting" : form < 0.25 ? "Energy" : form > 0.8 ? "Planets" : "Condensing";
  const track = { "--a": L["3::6"], "--fill": `${(((form + 1) / 2) * 100).toFixed(1)}%` } as CSSProperties;
  return (
    <div className={s.strip}>
      <div className={s.morph}>
        <span className={s.stripEnd} aria-hidden="true">
          <span className={s.dotSolid} style={{ "--c": L["3::6"] } as CSSProperties} />
          Solid
        </span>
        <span className={s.morphTrack}>
          <input type="range" className={s.morphRange} style={track} min={-1} max={1} step={0.01} value={form} onChange={(e) => onForm(Number(e.target.value))} aria-label="Zones, from solid balls through energy to planets" aria-valuetext={stage} />
          {/* the middle stop, where every visit starts */}
          <button type="button" className={s.morphMid} data-on={Math.abs(form) < 0.06 ? "" : undefined} onClick={() => onForm(0)} style={{ "--c": L["3::6"] } as CSSProperties}>
            <span className={s.dotEnergy} style={{ "--c": L["3::6"] } as CSSProperties} aria-hidden="true" />
            Energy
          </button>
        </span>
        <span className={s.stripEnd} aria-hidden="true">
          Planets
          <span className={s.dotPlanet} />
        </span>
      </div>
      <div className={s.flowCtl}>
        <button type="button" className={s.flowToggle} aria-pressed={look.flow} onClick={() => setLook({ flow: !look.flow })} style={{ "--c": L["1::8"] } as CSSProperties}>
          <span className={s.flowKnob} aria-hidden="true" />
          Flow
        </button>
        <label className={`flex items-center gap-2 ${look.flow ? "" : "opacity-40"}`}>
          <span className="text-tiny text-ink-3 font-mono uppercase tracking-[0.14em]">Intensity</span>
          <input type="range" className={s.flowRange} style={{ "--a": L["1::8"], "--fill": `${Math.round(look.flowPower * 100)}%` } as CSSProperties} min={0} max={1} step={0.05} value={look.flowPower} disabled={!look.flow} onChange={(e) => setLook({ flowPower: Number(e.target.value) })} aria-label="Flow intensity" />
        </label>
      </div>
    </div>
  );
}

function Pills<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <span className={c.tabs} role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={String(v)} type="button" aria-pressed={value === v} onClick={() => onChange(v)} className={`${c.tab} ${c.tabSm} ${value === v ? c.tabOn : ""}`}>
          {text}
        </button>
      ))}
    </span>
  );
}

/**
 * Decode: two names side by
 * side from the start. One lands on its zone; two make a Lemur, the span
 * between their zones. The cypher is under them; the reading follows.
 */
function DecodePanel({ names, onEdit, da, db, reading, L, onPick }: { names: Names; onEdit: (p: Partial<Names>) => void; da: Decoded | Problem | null; db: Decoded | Problem | null; reading: Reading | null; L: Record<SyKey, string>; onPick: (z: number) => void }) {
  const id = useId();
  const colOf = (z: number) => L[syzygyOf(z).key as SyKey];
  const problem = (d: Decoded | Problem | null) => (d && "error" in d ? d.error : null);
  const err = problem(da) ?? problem(db);
  const landed = (d: Decoded | Problem | null) => (d && !("error" in d) ? d.zone : null);
  const field = (key: "a" | "b", label: string, place: string, d: Decoded | Problem | null) => {
    const z = landed(d);
    return (
      <label className={s.decodeField} htmlFor={`${id}-${key}`}>
        <span>{label}</span>
        <span className={s.decodeWell} style={{ "--c": z === null ? "transparent" : colOf(z) } as CSSProperties}>
          <input id={`${id}-${key}`} className={s.decodeInput2} value={names[key]} onChange={(e) => onEdit({ [key]: e.target.value })} placeholder={place} maxLength={NAME_MAX} autoComplete="off" spellCheck={false} aria-invalid={!!problem(d)} aria-describedby={err ? `${id}-err` : undefined} />
          {z !== null && (
            <span className={s.decodeOrb} style={{ "--c": colOf(z) } as CSSProperties} aria-live="polite">
              <span className="sr-only">Lands on </span>
              {z}
            </span>
          )}
        </span>
      </label>
    );
  };
  return (
    <div className="flex flex-col gap-4">
      <form className="flex flex-col gap-2.5" role="search" aria-label="Decode a name" onSubmit={(e) => e.preventDefault()}>
        <div className={s.decodePair}>
          {field("a", "A name", "Type a name", da)}
          {field("b", "And another", "For a Lemur", db)}
        </div>
        <div className="flex items-end gap-2">
          <label className={`${s.decodeField} flex-1 min-w-0`}>
            <span>Cypher</span>
            <select className={s.decodeInput2} value={names.cy} onChange={(e) => onEdit({ cy: e.target.value })}>
              {CATEGORIES.map((cat) => (
                <optgroup key={cat} label={cat}>
                  {CYPHERS.filter((x) => x.cat === cat).map((x) => (
                    <option key={x.name} value={x.name}>
                      {x.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          {(names.a || names.b) && (
            <button type="button" className={miniBtn} onClick={() => onEdit({ a: "", b: "" })}>
              Clear
            </button>
          )}
        </div>
        {err && (
          <span id={`${id}-err`} className={s.decodeErr} role="alert">
            {err}
          </span>
        )}
      </form>
      {reading ? <DecodeReading reading={reading} L={L} cy={names.cy} onPick={onPick} /> : <p className={s.decodeNote}>One name lands on a zone. Two names make a Lemur, one of the 45. {names.cy === AQ ? "Alphanumeric Qabbala (A = 10 to Z = 35) is the CCRU circle's own cypher." : "Any cypher works; a number on its own is traced as itself."}</p>}
    </div>
  );
}

// ------------------------------------------------------------------ readings

function Status({ kind }: { kind: "canonical" | "attested" | "experimental" }) {
  const cls = kind === "canonical" ? "border-line-lime text-primary" : kind === "attested" ? "border-[#3ae1da66] text-[#3ae1da]" : "border-line-ctrl text-ink-3";
  return <span className={`inline-block rounded-full border px-2 py-[1px] text-[10px] uppercase tracking-[0.12em] align-middle ${cls}`}>{kind}</span>;
}

/** The ten zones as chips, each in its syzygy's light: a click lights one (or puts it out) and reads it. */
function ZoneChips({ L, sel, onPick }: { L: Record<SyKey, string>; sel: readonly number[]; onPick: (z: number) => void }) {
  return (
    <div className={s.chips} role="group" aria-label="Zones">
      {Array.from({ length: 10 }, (_, z) => (
        <button key={z} type="button" className={s.chip} aria-pressed={sel.includes(z)} onClick={() => onPick(z)} style={{ "--c": L[syzygyOf(z).key as SyKey] } as CSSProperties} title={`Zone-${z} · ${PLANETS[z]}`}>
          {z}
        </button>
      ))}
    </div>
  );
}

function ZoneCard({ zone, L, onPick, onHold, onClose }: { zone: number; L: Record<SyKey, string>; onPick: (z: number) => void; onHold: (mesh: number) => void; onClose: () => void }) {
  const sy = syzygyOf(zone);
  const cur = currentOf(sy);
  const gate = GATES[zone];
  const incoming = GATES.filter((g) => g.to === zone && g.zone !== zone && g.zone !== 0);
  const lemurs = LEMURS.filter((l) => l.a === zone || l.b === zone);
  const sys = SYSTEMS.find((x) => x.key === sy.sys)!;
  const col = L[sy.key as SyKey];
  const zoneBtn = (n: number) => (
    <button type="button" onClick={() => onPick(n)} className={s.inlineLink}>
      Zone-{n}
    </button>
  );
  return (
    <section className={s.card} style={{ "--c": col } as CSSProperties} aria-live="polite" aria-labelledby="zone-title">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span aria-hidden="true" className={s.cardOrb} style={{ color: inkOn(col) === "dark" ? "#04100a" : "#fff" }}>
            {zone}
          </span>
          <div className="min-w-0">
            <h2 id="zone-title" className={s.cardTitle}>
              Zone-{zone}
            </h2>
            <p className="m-0 mt-1 text-tiny text-ink-3">
              {PLANETS[zone]} (Sol-{zone}) · particle <span className="font-mono text-ink-2">{ZONE_LORE[zone].particle}</span>
            </p>
          </div>
        </div>
        <button type="button" className={miniBtn} onClick={onClose}>
          Close
        </button>
      </div>
      <p className="m-0 text-small text-ink-2 leading-[1.5]">{ZONE_LORE[zone].note}</p>
      <dl className={s.facts}>
        <dt>Syzygy</dt>
        <dd>
          {sy.b}::{sy.a}, {sy.demon}, with {zoneBtn(9 - zone)} (the two make nine)
        </dd>
        <dt>Current</dt>
        <dd>
          {sy.current}: {sy.b} − {sy.a} = {cur}, running to {zoneBtn(cur)}
        </dd>
        <dt>System</dt>
        <dd>
          {sys.label}. {sys.note}
        </dd>
        <dt>Gate</dt>
        <dd>
          {zone === 0 ? (
            "Gate 0 opens onto itself, so it is not drawn."
          ) : (
            <>
              Gate {gate.value} (1 + … + {zone}), a channel to {gate.to === zone ? "itself" : zoneBtn(gate.to)}
            </>
          )}
        </dd>
        <dt>Gates in</dt>
        <dd>
          {incoming.length === 0
            ? "None from other zones."
            : incoming.map((g, i) => (
                <span key={g.zone}>
                  {i ? ", " : ""}Gate {g.value} from {zoneBtn(g.zone)}
                </span>
              ))}
        </dd>
      </dl>
      <div className="flex flex-col gap-2">
        <span className={s.railLabel}>Its Lemurs · click one to meet it</span>
        <ul className={s.lemurChips}>
          {lemurs.map((l) => (
            <li key={l.mesh}>
              <button type="button" className={s.lemurChip} data-twin={l.a + l.b === 9 || undefined} onClick={() => onHold(l.mesh)} style={{ "--c": L[syzygyOf(l.a + l.b === 9 ? l.a : l.b).key as SyKey] } as CSSProperties}>
                <span className="font-mono text-ink-4">{pad(l.mesh)}</span> {l.name} <span className="font-mono text-ink-4">{l.b}::{l.a}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** One of the 45, in full: its names, title, class, the two zones it spans and its routes. */
function DemonCard({ lemur: l, L, onPick, onClose }: { lemur: Lemur; L: Record<SyKey, string>; onPick: (z: number) => void; onClose?: () => void }) {
  const twins = l.a + l.b === 9;
  const col = L[syzygyOf(twins ? l.a : l.b).key as SyKey];
  return (
    <section className={s.card} style={{ "--c": col } as CSSProperties} aria-live="polite" aria-labelledby={`demon-${l.mesh}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <span className={s.railLabel}>
            Lemur · Mesh-{pad(l.mesh)} · {l.b}::{l.a}
          </span>
          <h2 id={`demon-${l.mesh}`} className={s.cardTitle}>
            {l.name}
          </h2>
        </div>
        {onClose && (
          <button type="button" className={miniBtn} onClick={onClose}>
            Let go
          </button>
        )}
      </div>
      <p className="m-0 text-small text-ink-2">
        <span className="font-mono text-ink-4" title="Quasiphonic name: the two zones' particles, higher zone first">
          ({quasiName(l)})
        </span>
        {l.alias ? ` ${l.alias} · ` : " "}
        {l.title}
      </p>
      <p className="m-0 text-small text-ink-2 leading-[1.5]">
        {l.klass}.{" "}
        {twins ? (
          <>
            {l.b} + {l.a} = 9: a syzygy Lemur, its two zones twins, carried by the {syzygyOf(l.a).current} current.
          </>
        ) : (
          <>
            {l.b} + {l.a} = {l.a + l.b}, not nine: no current runs straight between them. The gap is {l.b - l.a}.
          </>
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        {[l.b, l.a].map((z) => (
          <button key={z} type="button" className={s.lemurChip} onClick={() => onPick(z)} style={{ "--c": L[syzygyOf(z).key as SyKey] } as CSSProperties}>
            Read Zone-{z} · {PLANETS[z]}
          </button>
        ))}
      </div>
      {l.routes.length > 0 && (
        <ul className={s.routes} aria-label="Routes">
          {l.routes.map((r) => (
            <li key={r.path + r.text} className={s.route}>
              <span className={s.routePath}>{r.path}</span>
              <span>{r.text}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** A decoded name as a lit zone: the number big, the name under it and the reduction in one line. */
function Orb({ d, col, onOpen }: { d: Decoded; col: string; onOpen: () => void }) {
  return (
    <div className={s.orbWrap}>
      {/* keyed by zone so it lands again only when the zone changes; the digit's ink follows the light (Paper's lights are dark) */}
      <span key={d.zone} className={s.orb} style={{ "--c": col, color: inkOn(col) === "dark" ? "#04100a" : "#fff" } as CSSProperties} aria-hidden="true">
        {d.zone}
      </span>
      <span className={s.orbName} title={d.text}>
        {d.text}
      </span>
      <span className={s.orbSum} title={working(d)}>
        {chain(d)}
        <span className="sr-only">, {working(d)}</span>
      </span>
      <button type="button" className={miniBtn} onClick={onOpen}>
        Read Zone-{d.zone}
      </button>
    </div>
  );
}

function DecodeReading({ reading, L, cy, onPick }: { reading: Reading; L: Record<SyKey, string>; cy: string; onPick: (z: number) => void }) {
  const colOf = (z: number) => L[syzygyOf(z).key as SyKey];
  const foot = (
    <p className="m-0 text-tiny text-ink-4 flex flex-wrap items-center gap-x-2 gap-y-1">
      <span>
        {cy} totals {cy === AQ ? <Status kind="attested" /> : null}
      </span>
      <span>
        · landing on a zone by digital root <Status kind="experimental" />
      </span>
    </p>
  );

  if (reading.kind === "one") {
    const z = reading.a.zone;
    return (
      <div className="flex flex-col gap-3">
        <div className={s.decodeOne}>
          <Orb d={reading.a} col={colOf(z)} onOpen={() => onPick(z)} />
          <div className="min-w-0 flex flex-col gap-2">
            <span className={s.railLabel}>
              Zone-{z} · {PLANETS[z]} · particle {ZONE_LORE[z].particle}
            </span>
            <p className="m-0 text-small text-ink-2 leading-[1.5]">{ZONE_LORE[z].note}</p>
          </div>
        </div>
        <ol className="m-0 pl-5 flex flex-col gap-1 text-small text-ink-2">
          {reading.trace.steps.map((step, i) => (
            <li key={i}>{step}</li>
          ))}
        </ol>
        {foot}
      </div>
    );
  }

  if (reading.kind === "same") {
    const z = reading.zone;
    return (
      <div className="flex flex-col gap-3">
        <div className={s.decodeTwo2}>
          <Orb d={reading.a} col={colOf(z)} onOpen={() => onPick(z)} />
          <Orb d={reading.b} col={colOf(z)} onOpen={() => onPick(z)} />
        </div>
        <p className="m-0 text-small text-ink-2 leading-[1.5]">Both names land on Zone-{z}. There is no span between them and so no Lemur: they share a station rather than a passage between two.</p>
        {foot}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className={s.decodeTwo2}>
        <Orb d={reading.a} col={colOf(reading.a.zone)} onOpen={() => onPick(reading.a.zone)} />
        <Orb d={reading.b} col={colOf(reading.b.zone)} onOpen={() => onPick(reading.b.zone)} />
      </div>
      <DemonCard key={reading.lemur.mesh} lemur={reading.lemur} L={L} onPick={onPick} />
      {foot}
    </div>
  );
}

// ------------------------------------------------------------------ the 45 Lemurs

type Grouping = "phase" | "sum" | "diff";

/**
 * The Pandemonium: all forty-five Lemurs, one for every pair of zones,
 * grouped as the calculator groups them (by phase, the higher zone; by the
 * sum, where nine is the five syzygies; or by the difference). Hover or
 * focus one and its span lights on the grid; a click holds it and opens it.
 */
function DemonDeck({ L, held, onHold, onPeek }: { L: Record<SyKey, string>; held: number | null; onHold: (mesh: number) => void; onPeek: (mesh: number | null) => void }) {
  const [group, setGroup] = useState<Grouping>("phase");
  const [q, setQ] = useState("");
  const id = useId();
  const deckRef = useRef<HTMLDivElement>(null);
  // nothing stays peeked once the deck closes
  useEffect(() => () => onPeek(null), [onPeek]);
  // a Lemur met from a zone's reading opens held: scroll the panel (not the page) to it, before it shows
  useLayoutEffect(() => {
    if (held === null) return;
    const box = deckRef.current?.parentElement;
    const row = deckRef.current?.querySelector<HTMLElement>(`.${s.demon}[aria-pressed="true"]`);
    if (!box || !row) return;
    const r = row.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    if (r.top < b.top || r.bottom > b.bottom) box.scrollTop += r.top - b.top - 56;
  }, [held]);
  const needle = q.trim().toLowerCase();
  const list = LEMURS.filter((l) => !needle || `${l.name} ${l.alias} ${l.title} ${l.klass} ${l.b}::${l.a} ${l.b}${l.a}`.toLowerCase().includes(needle));
  const keyOf = (l: Lemur) => (group === "sum" ? l.a + l.b : group === "diff" ? l.b - l.a : l.b);
  const keys = [...new Set(list.map(keyOf))].sort((a, b) => a - b);
  const label = (k: number) => (group === "sum" ? `Sum ${k}` : group === "diff" ? `Gap ${k}` : `Phase ${k}`);

  return (
    <div ref={deckRef} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <span className={s.railLabel}>The Pandemonium · CCRU: Writings 1997–2003</span>
        <p className="m-0 text-tiny text-ink-3">Forty-five Lemurs, one for every pair of zones. Point at one to see its span on the grid; tap or click to hold it.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Pills<Grouping>
          label="Group by"
          value={group}
          onChange={setGroup}
          options={[
            ["phase", "Phase"],
            ["sum", "Sum"],
            ["diff", "Gap"],
          ]}
        />
        <label htmlFor={`${id}-q`} className="sr-only">
          Find a Lemur
        </label>
        <input id={`${id}-q`} className={s.find} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a Lemur" type="search" autoComplete="off" spellCheck={false} />
      </div>
      {keys.map((k) => {
        const inGroup = list.filter((l) => keyOf(l) === k);
        return (
          <section key={k} className={s.deckSeg} data-key={group === "sum" && k === 9 ? "" : undefined}>
            <h3 className={s.deckHead}>
              {label(k)} <span className={s.deckCount}>{inGroup.length}</span>
              {group === "sum" && k === 9 && <span className={s.deckTag}>The syzygies</span>}
            </h3>
            <ul className={s.deck}>
              {inGroup.map((l) => {
                const on = held === l.mesh;
                const twins = l.a + l.b === 9;
                return (
                  <li key={l.mesh}>
                    <button
                      type="button"
                      className={s.demon}
                      aria-pressed={on}
                      data-twin={twins || undefined}
                      style={{ "--c": L[syzygyOf(twins ? l.a : l.b).key as SyKey] } as CSSProperties}
                      onClick={() => onHold(l.mesh)}
                      onPointerEnter={(e) => e.pointerType !== "touch" && onPeek(l.mesh)}
                      onPointerLeave={() => onPeek(null)}
                      onFocus={() => onPeek(l.mesh)}
                      onBlur={() => onPeek(null)}
                    >
                      <span className={s.demonMesh}>{pad(l.mesh)}</span>
                      <span className={s.demonName}>{l.name}</span>
                      <span className={s.demonSpan}>
                        {l.b}::{l.a}
                      </span>
                      <span className={s.demonTitle}>{l.title}</span>
                    </button>
                    {on && (
                      <div className={s.demonMore}>
                        <p className="m-0">
                          {l.alias ? <b>{l.alias}. </b> : null}
                          {l.klass}.
                        </p>
                        {l.routes.map((r) => (
                          <p key={r.path + r.text} className="m-0">
                            <span className={s.routePath}>{r.path}</span> {r.text}
                          </p>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      {list.length === 0 && <p className="m-0 text-small text-ink-3">No Lemur by that name.</p>}
    </div>
  );
}

// ------------------------------------------------------------------ the apparatus

const REGIONS: [Focus, string, string][] = [
  ["all", "All", "Everything lit"],
  ["torque", "Torque", "The inside: zones 1 2 4 5 7 8"],
  ["warp", "Warp", "Above: zones 3 and 6"],
  ["plex", "Plex", "Below: zones 0 and 9"],
];

const LAYERS: [keyof Show, string, string][] = [
  ["currents", "Currents", "The three currents and Warp's and Plex's loops"],
  ["currentNames", "Current names", "Sink, Hold, Surge, Warp, Plex"],
  ["channels", "Channels", "The gates' channels"],
  ["gates", "Gate numbers", "The number on each gate"],
  ["bonds", "Syzygy bonds", "The line between twin zones"],
  ["demons", "Lemur names", "The syzygy Lemurs' names by their twins"],
  ["zoneNums", "Zone numbers", "The digit on each zone"],
  ["systems", "Bands", "Warp, the Torque and Plex: their bands across the grid, lines and names"],
  ["grid", "Inner grid", "The finer grid in the Torque's band"],
];

/**
 * The apparatus, as the calculator's has it, open from the start and
 * tight enough not to scroll:
 * the ten zones at the top (a click reads one, just under them), then the
 * regions, the layers and the colour, in rows that switch as you press
 * them, each with a bar in its own light. Colour is a theme and one glider
 * that turns every light round the wheel together; the shapes are the
 * slider in the page's head.
 */
function Apparatus({ look, setLook, sel, onPick, onMeet, onClear }: { look: Look; setLook: (p: Partial<Look>) => void; sel: readonly number[]; onPick: (z: number) => void; onMeet: (mesh: number) => void; onClear: () => void }) {
  const L = lightsOf(look);
  const barOf: Record<Focus, string> = { all: look.ink, torque: L["1::8"], warp: L["3::6"], plex: L["0::9"] };
  const layerBar = (k: keyof Show) => (k === "currents" || k === "currentNames" ? L["1::8"] : k === "channels" || k === "gates" ? look.gate : k === "bonds" || k === "demons" ? L["3::6"] : k === "zoneNums" ? L["2::7"] : L["4::5"]);
  const changed = JSON.stringify(look) !== JSON.stringify(DEFAULT_LOOK);
  const last = sel.at(-1);
  const pairLemur = sel.length === 2 ? lemurFor(sel[0], sel[1]) : null;
  return (
    <div className="flex flex-col gap-3.5">
      <section className="flex flex-col gap-1.5" aria-labelledby="ap-zones">
        <div className="flex items-center justify-between gap-2">
          <h3 id="ap-zones" className={s.railLabel}>
            Zones · click to light each
          </h3>
          {sel.length > 1 && (
            <button type="button" className={s.inlineLink} onClick={onClear}>
              <span className="text-tiny">Put all out</span>
            </button>
          )}
        </div>
        <ZoneChips L={L} sel={sel} onPick={onPick} />
        {/* two picked make a Lemur: meet it */}
        {pairLemur && (
          <button type="button" className={s.pairLemur} onClick={() => onMeet(pairLemur.mesh)} style={{ "--c": L[syzygyOf(sel[1]).key as SyKey] } as CSSProperties}>
            <span className="font-mono">
              {sel[0]} + {sel[1]}
            </span>
            <span>
              make <b>{pairLemur.name}</b>
            </span>
            <span aria-hidden="true">›</span>
          </button>
        )}
      </section>
      {last !== undefined && <ZoneCard key={last} zone={last} L={L} onPick={onPick} onHold={onMeet} onClose={() => onPick(last)} />}

      <section className="flex flex-col gap-1.5" aria-labelledby="ap-regions">
        <h3 id="ap-regions" className={s.railLabel}>
          Regions
        </h3>
        <div className={`${s.rows} ${s.rows4}`} role="radiogroup" aria-labelledby="ap-regions">
          {REGIONS.map(([k, name, sub]) => (
            <button key={k} type="button" role="radio" aria-checked={look.focus === k} className={`${s.row} ${s.rowTight}`} title={sub} onClick={() => {
                // a region lets go of the zones picked: the two light in turn, never one hidden under the other
                setLook({ focus: k });
                onClear();
              }}
              style={{ "--c": barOf[k] } as CSSProperties}
            >
              <span className={s.rowBar} aria-hidden="true" />
              <span className={s.rowName}>{name}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-1.5" aria-labelledby="ap-layers">
        <h3 id="ap-layers" className={s.railLabel}>
          Layers
        </h3>
        <div className={`${s.rows} ${s.rows3}`}>
          {LAYERS.map(([k, name, about]) => (
            <button key={k} type="button" aria-pressed={look.show[k]} className={`${s.row} ${s.rowTight}`} title={`${about}: ${look.show[k] ? "on" : "off"}`} onClick={() => setLook({ show: { ...look.show, [k]: !look.show[k] } })} style={{ "--c": layerBar(k) } as CSSProperties}>
              <span className={s.rowBar} aria-hidden="true" />
              <span className={s.rowName}>{name}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-2" aria-labelledby="ap-colour">
        <div className="flex items-center justify-between gap-2">
          <h3 id="ap-colour" className={s.railLabel}>
            Colour{look.preset === "custom" ? " · your own" : ""}
          </h3>
          <button type="button" className={s.inlineLink} onClick={clearLook} disabled={!changed}>
            <span className="text-tiny">Reset the look</span>
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button key={p.id} type="button" aria-pressed={look.preset === p.id} onClick={() => saveLook(presetLook(p.id, look))} className={s.theme}>
              <span aria-hidden="true" className="flex -space-x-1">
                {(["3::6", "1::8", "0::9"] as SyKey[]).map((k) => (
                  <span key={k} className="w-2.5 h-2.5 rounded-full border border-black/40" style={{ background: p.look.lights[k] }} />
                ))}
              </span>
              {p.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 min-w-0">
            <span className="flex justify-between text-tiny text-ink-3">
              <span>Colour</span>
              <span className="font-mono">{look.hue ? `${look.hue}°` : "as made"}</span>
            </span>
            <input type="range" className={s.hue} min={0} max={359} step={1} value={look.hue} onChange={(e) => setLook({ hue: Number(e.target.value) })} aria-label="Colour: turns every light round the colour wheel together" />
          </label>
          <label className="flex flex-col gap-1 min-w-0">
            <span className="flex justify-between text-tiny text-ink-3">
              <span>Glow</span>
              <span className="font-mono">{Math.round(look.glow * 100)}%</span>
            </span>
            <input type="range" className={s.range} min={0} max={1} step={0.05} value={look.glow} onChange={(e) => setLook({ glow: Number(e.target.value) })} aria-label="Glow" />
          </label>
        </div>
      </section>
    </div>
  );
}

function Sources(): ReactNode {
  return (
    <details className="surface-card p-5 text-small text-ink-3 leading-[1.55]">
      <summary className="cursor-pointer text-ink-2 font-semibold">Where this comes from</summary>
      <div className="flex flex-col gap-2 pt-3">
        <p className="m-0">
          <Status kind="canonical" /> The structure follows rules stated in CCRU material: zones paired by nine-sum twinning, each syzygy&apos;s current as the difference of its pair, and each zone&apos;s gate as its digital cumulation (1 + 2 + … + n) with the channel running to that number&apos;s digital root. The forty-five Lemurs, with their other names, titles, classes and routes, are the Mesh entries of the same material. Read through community transcriptions of <em>CCRU: Writings 1997–2003</em>, oriented after that book&apos;s cover.
        </p>
        <p className="m-0">
          <Status kind="attested" /> Alphanumeric Qabbala is a real practice of the same circle, but its own system: no source ties it formally to the Numogram.
        </p>
        <p className="m-0">
          <Status kind="experimental" /> Turning a name, phrase or number into a zone by its digital root, and so two names into a Lemur, is this site&apos;s own reading (the calculator&apos;s divination), not CCRU doctrine. The Numogram is a work of theory-fiction; nothing here is offered as fact about the world.
        </p>
        <p className="m-0">
          <Status kind="experimental" /> The drawing is the site&apos;s own too: the Torque shown as the inside (its three currents close into one time-circuit) with Warp and Plex as the outside, the zones as balls of energy that become the planets of the Lemurian Planetwork, and the neon flow along the currents. The planets are painted here from noise, not photographs.
        </p>
      </div>
    </details>
  );
}
