"use client";

import { useState } from "react";
import { Avatar, Badge, CypherValue, Panel, Tick } from "@/components/ui";
import { Divider } from "@/components/Divider";
import { alertClass, cardClass, discordBtn, fieldLabel, hintClass, infoClass, inputClass, labelClass, miniBtn, primaryBtn, secondaryBtn, successClass } from "@/components/form-styles";
import { LoadMore } from "@/components/community/LoadMore";
import { Composer, Confirm, CypherTag, Empty, Notice, PageHead, ReactionBar, Skeleton, Tabs, When, bumpCounts } from "@/components/community/ui";
import { emptyTally, type ReactionCounts } from "@/lib/community/types";
import { StoriesSample } from "./StoriesSample";
import { ShareSample } from "./ShareSample";

type Tab = "new" | "trending" | "loved" | "funny";
const TABS: { key: Tab; label: string; count?: number }[] = [
  { key: "new", label: "New", count: 12 },
  { key: "trending", label: "Trending" },
  { key: "loved", label: "Loved", count: 3 },
  { key: "funny", label: "Funny" },
];

/* a fixed moment, so the server and the browser draw the same "ago" */
const WHEN = "2026-12-13T09:00:00.000Z";

const CYPHERS = [
  { name: "Ordinal", value: 74, color: "var(--cypher-ordinal)" },
  { name: "Reduction", value: 29, color: "var(--cypher-reduction)" },
  { name: "Reverse", value: 88, color: "var(--cypher-reverse)" },
  { name: "Standard", value: 353, color: "var(--cypher-standard)" },
  { name: "Jewish", value: 1115, color: "var(--cypher-jewish)" },
  { name: "Satanic", value: 319, color: "var(--cypher-satanic)" },
];

/** Every section is a heading in the display voice over the real components. */
function Section({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="display m-0 text-[2.5rem] leading-[0.95] flex items-baseline gap-3">
        <span className="num text-[0.45em] text-ink-5 tracking-[0.18em]">{n}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

export function Gallery() {
  const [tab, setTab] = useState<Tab>("new");
  const [draft, setDraft] = useState("");
  const [counts, setCounts] = useState<ReactionCounts[string] | undefined>(() => {
    const t = emptyTally();
    return { ...t, heart: 4, like: 1, mine: { ...t.mine, heart: true } };
  });
  const now = WHEN;

  return (
    <div className="flex flex-col gap-12 max-w-[1120px] mx-auto">
      <PageHead kicker="Design system" title="Obsidian Signal">
        <Badge tone="ok">In development</Badge>
      </PageHead>

      <Section n="01" title="Type">
        <Panel>
          <div className="flex flex-col gap-6">
            <div>
              <p className="eyebrow m-0 mb-3 flex items-center gap-[0.7em]">
                <span aria-hidden="true" className="text-primary">
                  ◆
                </span>
                Bebas Neue · hero
              </p>
              <p className="display m-0 text-[clamp(3.75rem,8vw,6.5rem)] leading-[0.9] [text-shadow:var(--glow-text)]">
                Every number <span className="text-primary">has a story</span>
              </p>
            </div>
            <div className="grid gap-6 desk:grid-cols-2">
              <div>
                <p className="eyebrow m-0 mb-2">Page title 72</p>
                <p className="display m-0 text-[4.5rem] leading-[0.9]">Community</p>
              </div>
              <div>
                <p className="eyebrow m-0 mb-2">Section 40 · card title 32</p>
                <p className="display m-0 text-[2.5rem] leading-[0.95]">Leaders this week</p>
                <p className="display m-0 text-[2rem] leading-[0.98] text-ink-2">Decode the headlines</p>
              </div>
              <div>
                <p className="eyebrow m-0 mb-2">Montserrat · body 16 / UI 13.5</p>
                <p className="m-0 text-[16px] leading-[1.55] text-ink-2">
                  Montserrat carries every sentence. It stays at 500, steps up to 600 for a name or a control, and never goes into capitals: the eyebrow and the chips are Roboto Mono&apos;s job.
                </p>
              </div>
              <div>
                <p className="eyebrow m-0 mb-2">Roboto Mono · numbers</p>
                <p className="num m-0 text-[3.5rem] leading-none text-primary">1115</p>
                <p className="microcap m-0 mt-2">Jewish · the value in its own voice</p>
              </div>
            </div>
          </div>
        </Panel>
      </Section>

      <Section n="02" title="Surfaces">
        <div className="grid gap-4 desk:grid-cols-3">
          <Panel title="Card">
            <p className="m-0 text-small text-ink-2">The gradient on glass, a lime hairline at 12%, the deep shadow, 18px corners. Every panel on the site is this.</p>
          </Panel>
          <div className={cardClass}>
            <p className="eyebrow m-0 mb-3">Glass card</p>
            <p className="m-0 text-small text-ink-2">The same card with the blur behind it, for the auth form and anything that floats over the rain.</p>
          </div>
          <div className="surface-tile p-4 flex flex-col gap-2">
            <p className="eyebrow m-0">Tile</p>
            <p className="m-0 text-small text-ink-2">Rows, loaders and small blocks: lighter, 14px corners, no drop shadow.</p>
            <div className="flex gap-2 mt-1">
              <span className="w-8 h-8 rounded-ctrl bg-well border border-line-ctrl" title="well" />
              <span className="w-8 h-8 rounded-ctrl bg-raised border border-line-ctrl" title="raised" />
              <span className="w-8 h-8 rounded-ctrl bg-raised-hover border border-line-ctrl" title="raised hover" />
              <span className="w-8 h-8 rounded-ctrl bg-lime-soft border border-line-lime-strong" title="lime soft" />
              <span className="w-8 h-8 rounded-ctrl bg-primary shadow-glow" title="lime" />
            </div>
          </div>
        </div>
      </Section>

      <Section n="03" title="Controls">
        <Panel>
          <div className="flex flex-col gap-6">
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className={primaryBtn}>
                Publish phrase
              </button>
              <button type="button" className={secondaryBtn}>
                Save for later
              </button>
              <button type="button" className={miniBtn}>
                Reply
              </button>
              <Confirm label="Delete" confirm="Really delete?" onConfirm={() => undefined} danger />
              <button type="button" className={primaryBtn} disabled>
                Disabled
              </button>
              <button type="button" className={secondaryBtn} disabled>
                Disabled
              </button>
            </div>
            <div className="grid gap-4 desk:grid-cols-3">
              <label className={labelClass}>
                <span className={fieldLabel}>Phrase</span>
                <input className={inputClass} defaultValue="Every number has a story" />
                <span className={hintClass}>Hover lifts the line, focus draws the lime ring.</span>
              </label>
              <label className={labelClass}>
                <span className={fieldLabel}>Email</span>
                <input className={inputClass} defaultValue="not an email" aria-invalid="true" />
                <span className={`${hintClass} text-danger-text`}>That is not an address.</span>
              </label>
              <label className={labelClass}>
                <span className={fieldLabel}>Disabled</span>
                <input className={inputClass} defaultValue="Read only" disabled />
              </label>
            </div>
            <div className="max-w-[420px] flex flex-col gap-3">
              <button type="button" className={discordBtn}>
                Continue with Discord
              </button>
              <Divider label="or" />
              <button type="button" className={`${secondaryBtn} w-full`}>
                Continue with email
              </button>
            </div>
          </div>
        </Panel>
      </Section>

      <Section n="04" title="Tabs and chips">
        <Panel>
          <div className="flex flex-col gap-5">
            <Tabs<Tab> label="Example" value={tab} onChange={setTab} items={TABS} />
            <div className="flex flex-wrap items-center gap-2">
              <Badge>Neutral</Badge>
              <Badge tone="ok">Published</Badge>
              <Badge tone="bad">Hidden</Badge>
              <CypherTag name="Ordinal" value={74} />
              <CypherTag name="Jewish" value={1115} />
              <When iso={now} />
            </div>
            <ReactionBar counts={counts} onToggle={async (r, on) => setCounts((c) => bumpCounts(c, r, on))} />
          </div>
        </Panel>
      </Section>

      <Section n="05" title="Notices and states">
        <div className="grid gap-3 desk:grid-cols-3">
          <Notice>Your phrase is in the queue. It appears once three members react.</Notice>
          <Notice tone="ok">Saved. The report is in your library.</Notice>
          <Notice tone="bad">That name is taken. Try another.</Notice>
          <p className={`m-0 ${infoClass}`}>infoClass, from the form styles.</p>
          <p className={`m-0 ${successClass}`}>successClass, from the form styles.</p>
          <p className={`m-0 ${alertClass}`}>alertClass, from the form styles.</p>
        </div>
        <div className="grid gap-4 desk:grid-cols-2">
          <div className="flex flex-col gap-3">
            <p className="eyebrow m-0">Loading</p>
            <Skeleton rows={3} lines={2} />
          </div>
          <div className="flex flex-col gap-3">
            <p className="eyebrow m-0">Empty · load more</p>
            <Empty>Nothing here yet. Decode a headline and it lands here.</Empty>
            <LoadMore onClick={() => undefined} busy={false} hasMore />
          </div>
        </div>
      </Section>

      <Section n="06" title="Numbers and members">
        <Panel title="Cypher values">
          <div className="flex flex-wrap gap-2">
            {CYPHERS.map((c, i) => (
              <CypherValue key={c.name} name={c.name} value={c.value} color={c.color} selected={i === 0} />
            ))}
          </div>
        </Panel>
        <Panel title="Members">
          <div className="flex flex-wrap items-center gap-6">
            <span className="inline-flex items-center gap-2 text-ink-1">
              <Avatar name="Ada" size={28} /> Ada
            </span>
            <span className="inline-flex items-center gap-2 text-ink-1">
              <Avatar name="Paper Owl" size={36} /> Paper Owl
            </span>
            <ul className="m-0 p-0 list-none flex flex-col gap-1">
              <Tick>Shared login with the calculator</Tick>
              <Tick>History synced across tabs</Tick>
            </ul>
          </div>
        </Panel>
      </Section>

      <Section n="07" title="Composer">
        <Panel>
          <Composer value={draft} onChange={setDraft} onSend={() => setDraft("")} max={280} placeholder="Say something to the room" problem={null} busy={false} />
        </Panel>
      </Section>

      <Section n="08" title="Stories">
        <Panel>
          <StoriesSample />
        </Panel>
      </Section>

      <Section n="09" title="Share cards">
        <Panel>
          <ShareSample />
        </Panel>
      </Section>
    </div>
  );
}
