import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { CYPHER_BY_NAME } from "@/lib/cyphers/engine";
import { cipherSlug, inAlmanac, topicSlug } from "@/lib/almanac/href";
import type { AlmanacEntry, AlmanacIndex, IndexEntry } from "@/lib/almanac/data";
import { BASIS, type Drawer } from "@/lib/almanac/groups";
import { Badge, Panel } from "@/components/ui";
import { Notice } from "@/components/community/ui";
import styles from "../almanac.module.css";
import { PickPhrase } from "./Pick";

/* ---- shared bits ---------------------------------------------------- */

function cipherOf(index: AlmanacIndex, code: string) {
  const info = index.ciphers[code];
  const name = info?.name ?? code;
  return { name, label: info?.label ?? code, colour: CYPHER_BY_NAME.get(name)?.colour };
}

/** A cipher's short label in its own colour, the full name on hover. */
function Code({ index, code }: { index: AlmanacIndex; code: string }) {
  const c = cipherOf(index, code);
  return (
    <span className={styles.code} style={{ color: c.colour }} title={c.name}>
      {c.label}
    </span>
  );
}

/** A number that links into the Almanac when the book has it. */
function N({ n, children }: { n: number; children?: ReactNode }) {
  if (!inAlmanac(n)) return <span className="font-mono text-ink-2">{children ?? n}</span>;
  return (
    <Link href={`/almanac/${n}` as never} className="font-mono text-primary no-underline hover:underline">
      {children ?? n}
    </Link>
  );
}

const topicsOf = (entry: AlmanacEntry, index: AlmanacIndex) => index.topics.filter((t) => entry.keyDecodes.some((k) => k.topic === t));

/* ---- the header ----------------------------------------------------- */

type InDrawer = Pick<Drawer, "key" | "label" | "glyph" | "colour" | "basis">;

export function EntryHeader({ entry, prev, next, kind, drawers = [] }: { entry: AlmanacEntry; prev: IndexEntry | null; next: IndexEntry | null; kind: string; drawers?: InDrawer[] }) {
  return (
    <header className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3 text-small">
        <Link href="/almanac" className="text-ink-3 no-underline hover:text-primary">
          ‹ Index
        </Link>
        <span className="flex items-center gap-3 font-mono text-ink-3">
          {prev && (
            <Link href={`/almanac/${prev.n}` as never} className="no-underline hover:text-primary" aria-label={`Previous entry, ${prev.n}`}>
              ‹ {prev.n}
            </Link>
          )}
          {next && (
            <Link href={`/almanac/${next.n}` as never} className="no-underline hover:text-primary" aria-label={`Next entry, ${next.n}`}>
              {next.n} ›
            </Link>
          )}
        </span>
      </div>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
        <h1 className={`${styles.big} m-0`}>{entry.n}</h1>
        <div className="flex flex-col gap-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="microcap m-0">Cyphers News Almanac</p>
            <Badge>{kind}</Badge>
          </div>
          <p className="m-0 text-title font-semibold text-ink-1 leading-tight">{entry.words}</p>
          <p className="m-0 text-small text-ink-3 font-mono">{entry.tagline}</p>
        </div>
      </div>
      {drawers.length > 0 && (
        <nav aria-label={`Drawers ${entry.n} is in`} className="flex flex-wrap items-center gap-1.5">
          <span className="microcap text-ink-3 mr-1">Important numbers</span>
          {drawers.map((d) => (
            <Link
              key={d.key}
              href={`/almanac?drawer=${d.key}#drawers` as never}
              title={`${BASIS[d.basis].label}: ${BASIS[d.basis].text}`}
              style={{ "--c": d.colour } as CSSProperties}
              className="no-underline rounded-full border border-[color-mix(in_srgb,var(--c)_45%,transparent)] bg-[color-mix(in_srgb,var(--c)_9%,transparent)] px-2.5 py-[3px] text-tiny text-ink-1 flex items-center gap-1.5 hover:border-[var(--c)]"
            >
              <span aria-hidden="true" className="text-[var(--c)]">
                {d.glyph}
              </span>
              {d.label}
              <span className="text-ink-3">· {BASIS[d.basis].label.toLowerCase()}</span>
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}

export function SectionNav({ entry, index }: { entry: AlmanacEntry; index: AlmanacIndex }) {
  const topics = topicsOf(entry, index);
  return (
    <nav aria-label="On this page" className={`${styles.anchors} border-y border-rule py-2`}>
      <a href="#decodes">Decodes</a>
      <a href="#top-matches">Top Matches · {entry.topMatches.length}</a>
      <a href="#key-decodes">Key Decodes · {entry.keyDecodes.length}</a>
      <a href="#ciphers">Cipher pages · {entry.bands.reduce((s, b) => s + b.ciphers.reduce((t, c) => t + c.phrases.length, 0), 0)}</a>
      <a href="#facts">Facts</a>
      <span className="text-ink-4">|</span>
      {topics.map((t) => (
        <a key={t} href={`#${topicSlug(t)}`} className="text-tiny">
          {t.toLowerCase()}
        </a>
      ))}
    </nav>
  );
}

/* ---- the decodes, for everyone: first, before anything else ---------- */

/** "JESUS IS THE SUN = 189" -> "JESUS IS THE SUN", so a called-out decode can be picked like the rest. */
function calloutPhrase(title: string): string | null {
  const m = /^(.*?)\s*=\s*\d+\s*$/.exec(title);
  return m && m[1].trim() ? m[1].trim() : null;
}

export function Decodes({ entry, index }: { entry: AlmanacEntry; index: AlmanacIndex }) {
  if (entry.breakdowns.length === 0 && entry.callouts.length === 0) return null;
  return (
    <section id="decodes" className="flex flex-col gap-3 scroll-mt-20">
      <div className="flex items-baseline justify-between gap-3 flex-wrap">
        <h2 className="microcap m-0">Decodes</h2>
        <p className="m-0 text-tiny text-ink-3">Press a phrase to put it in the calculator, or tick a few and add them together.</p>
      </div>
      <div className="grid gap-4 desk:grid-cols-2">
        {entry.breakdowns.length > 0 && (
          <Panel title="Letter by letter">
            <ul className="m-0 p-0 list-none">
              {entry.breakdowns.map((b, i) => (
                <li key={i} className={styles.phrase}>
                  <PickPhrase phrase={b.phrase} />
                  <Code index={index} code={b.cipher} />
                </li>
              ))}
            </ul>
            <p className="m-0 mt-3 text-tiny text-ink-3">Each comes to {entry.n} in the cipher named.</p>
          </Panel>
        )}
        {entry.callouts.length > 0 && (
          <Panel title="Called out">
            <ul className="m-0 p-0 list-none flex flex-col gap-3">
              {entry.callouts.map((c, i) => {
                const phrase = calloutPhrase(c.title);
                return (
                  <li key={i} className="flex flex-col gap-[0.15em]">
                    <span className="font-mono text-ink-1">{phrase ? <PickPhrase phrase={phrase} /> : c.title}</span>
                    <span className="text-tiny text-ink-3">{c.text}</span>
                  </li>
                );
              })}
            </ul>
          </Panel>
        )}
      </div>
    </section>
  );
}

/* ---- the number's facts, folded away at the foot -------------------- */

export function MoreFacts({ entry }: { entry: AlmanacEntry }) {
  const stats: [string, string][] = [
    ["Factors", entry.factors],
    ["Divisors", entry.divisorCount],
    ["Digit root", entry.digitRoot],
    ["Roman", entry.roman],
    ["Binary", entry.binary],
    ["Coprimes below", entry.coprimes],
  ].filter((s): s is [string, string] => !!s[1]);

  return (
    <details id="facts" className={`${styles.more} scroll-mt-20`}>
      <summary className="microcap py-2">More about {entry.n}: factors, neighbours and facts</summary>
      <div className="flex flex-col gap-4 pt-3">
        <Panel>
          <dl className={`${styles.stats} m-0`}>
            {stats.map(([k, v]) => (
              <div key={k} className={styles.stat}>
                <dt className="microcap">{k}</dt>
                <dd className="m-0">
                  <b>{v}</b>
                </dd>
              </div>
            ))}
          </dl>
        </Panel>
        <div className="grid gap-4 desk:grid-cols-2">
          {entry.facts.length > 0 && (
            <Panel title="Facts">
              <ul className="m-0 p-0 list-none flex flex-col gap-2">
                {entry.facts.map((f, i) => (
                  <li key={i} className="flex items-baseline gap-3 flex-wrap">
                    <span className="microcap min-w-[8em]">{f.label}</span>
                    <span className="font-mono text-ink-1">{f.head}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          <div className="flex flex-col gap-4">
            {entry.divisors.length > 1 && (
              <Panel title="Divides by">
                <p className="m-0 flex flex-wrap gap-x-3 gap-y-1 text-small">
                  {entry.divisors.map((d) => (
                    <N key={d} n={d} />
                  ))}
                </p>
              </Panel>
            )}
            {entry.seeAlso.length > 0 && (
              <Panel title="See also">
                <ul className="m-0 p-0 list-none flex flex-col gap-2 text-small">
                  {entry.seeAlso.map((s, i) => (
                    <li key={i} className="flex gap-3">
                      <N n={s.n} />
                      <span className="text-ink-2">{s.text}</span>
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
          </div>
        </div>
      </div>
    </details>
  );
}

/* ---- the member sections -------------------------------------------- */

/** The invitation in place of the member sections, with the topics in place so #links still land. */
export function MembersOnly({ entry, index, pending }: { entry: AlmanacEntry; index: AlmanacIndex; pending?: boolean }) {
  const topics = topicsOf(entry, index);
  const phrases = entry.bands.reduce((s, b) => s + b.ciphers.reduce((t, c) => t + c.phrases.length, 0), 0);
  const back = `/almanac/${entry.n}`;
  return (
    <section id="top-matches" className="flex flex-col gap-4">
      <h2 className="microcap m-0">Top Matches, Key Decodes and cipher pages</h2>
      {pending ? (
        <p className="m-0 text-small text-ink-3">Checking your membership…</p>
      ) : (
        <Notice>
          {entry.topMatches.length} top matches, {entry.keyDecodes.length} key decodes and {phrases} phrases in {entry.bands.reduce((s, b) => s + b.ciphers.length, 0)} ciphers wait here for members. Membership is free:{" "}
          <Link href={`/login?next=${encodeURIComponent(back)}`}>log in</Link> or <Link href="/signup">join</Link>.
        </Notice>
      )}
      <Panel title="Key Decodes by topic">
        <ul id="key-decodes" className={`${styles.chips}`}>
          {topics.map((t) => (
            <li key={t} id={topicSlug(t)} className={styles.chip}>
              {t.toLowerCase()} <span className="font-mono text-ink-3">{entry.keyDecodes.filter((k) => k.topic === t).length}</span>
            </li>
          ))}
        </ul>
      </Panel>
      <div id="ciphers" />
    </section>
  );
}

export function TopMatches({ entry, index }: { entry: AlmanacEntry; index: AlmanacIndex }) {
  return (
    <section id="top-matches" className="flex flex-col gap-3">
      <h2 className="microcap m-0">Top Matches · {entry.topMatches.length}</h2>
      <Panel>
        <p className="m-0 mb-3 text-tiny text-ink-3">From the Cyphers database, with every cipher in which each comes to {entry.n}.</p>
        <ul className={styles.phrases}>
          {entry.topMatches.map((t, i) => (
            <li key={i} className={styles.phrase}>
              <PickPhrase phrase={t.phrase} />
              <span className="flex gap-2 flex-wrap justify-end">
                {t.ciphers.map((c) => (
                  <Code key={c} index={index} code={c} />
                ))}
              </span>
            </li>
          ))}
        </ul>
      </Panel>
    </section>
  );
}

export function KeyDecodes({ entry, index }: { entry: AlmanacEntry; index: AlmanacIndex }) {
  const topics = topicsOf(entry, index);
  return (
    <section id="key-decodes" className="flex flex-col gap-3">
      <h2 className="microcap m-0">Key Decodes · {entry.keyDecodes.length}</h2>
      <div className="grid gap-4 desk:grid-cols-2">
        {topics.map((t) => {
          const rows = entry.keyDecodes.filter((k) => k.topic === t);
          return (
            <section key={t} id={topicSlug(t)} className={`${styles.topic} border border-line bg-panel p-[1em] scroll-mt-20`}>
              <h3 className="microcap m-0 pb-[0.6em] mb-[0.8em] border-b border-rule flex justify-between gap-2">
                <span className="text-ink-1">{t}</span>
                <span className="font-mono">{rows.length}</span>
              </h3>
              <ul className="m-0 p-0 list-none">
                {rows.map((k, i) => (
                  <li key={i} className={styles.phrase}>
                    <PickPhrase phrase={k.phrase} />
                    <Code index={index} code={k.cipher} />
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </section>
  );
}

export function CipherPages({ entry, index }: { entry: AlmanacEntry; index: AlmanacIndex }) {
  return (
    <section id="ciphers" className="flex flex-col gap-3">
      <h2 className="microcap m-0">Cipher pages</h2>
      <p className="m-0 text-tiny text-ink-3">Every phrase in the database that comes to {entry.n}, cipher by cipher, in the book&apos;s seven bands.</p>
      {entry.bands.map((b) => (
        <Panel key={b.band} title={b.band}>
          <div className="flex flex-col gap-4">
            {b.ciphers.map((c) => {
              const info = cipherOf(index, c.cipher);
              return (
                <section key={c.cipher} id={cipherSlug(info.name)} className={`${styles.cipherBlock} scroll-mt-20`}>
                  <h3 className="m-0 mb-2 text-small font-semibold flex items-baseline gap-2" style={{ color: info.colour }}>
                    {info.name}
                    <span className="font-mono font-normal text-tiny text-ink-3">
                      {c.cipher} · {c.phrases.length}
                    </span>
                  </h3>
                  <ul className={styles.chips}>
                    {c.phrases.map((p, i) => (
                      <li key={i} className={styles.chip}>
                        <PickPhrase phrase={p} />
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        </Panel>
      ))}
    </section>
  );
}
