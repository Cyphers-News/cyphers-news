import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { almanacEntry, almanacIndex, neighbours, KIND_LABEL } from "@/lib/almanac/data";
import { slugify } from "@/lib/almanac/href";
import { DRAWERS } from "@/lib/almanac/groups";
import { supabaseServer } from "@/lib/supabase/server";
import { CipherPages, Decodes, EntryHeader, KeyDecodes, MembersOnly, MoreFacts, SectionNav, TopMatches } from "./EntryView";
import { PickProvider } from "./Pick";
import { SocietyTies } from "./SocietyTies";
import { TopicJump } from "./TopicJump";

type Props = PageProps<"/almanac/[number]">;

export async function generateStaticParams() {
  const index = await almanacIndex();
  return index.entries.map((e) => ({ number: String(e.n) }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { number } = await params;
  const entry = await almanacEntry(Number(number));
  if (!entry) return { title: "Index" };
  const topics = [...new Set(entry.keyDecodes.map((k) => k.topic))].length;
  return {
    title: `${entry.n} · Index`,
    description: `${entry.words}. ${entry.tagline}. ${entry.topMatches.length} top matches, ${entry.keyDecodes.length} key decodes across ${topics} topics, and phrases that come to ${entry.n}.`,
  };
}

/** One number of the Index (the Almanac, until it had that name too): its profile for everyone, its phrases for members. */
export default function EntryPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<p className="text-ink-3">Loading…</p>}>
      <EntryContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function EntryContent({ params, searchParams }: { params: Props["params"]; searchParams: Props["searchParams"] }) {
  const { number } = await params;
  const n = Number(number);
  const [entry, index] = await Promise.all([almanacEntry(n), almanacIndex()]);
  if (!entry) notFound();
  const { prev, next } = neighbours(index, n);
  // the drawers this number sits in (not the catch-alls its kind already says)
  const filed = index.entries.map((e) => ({ n: e.n, kind: e.kind, phrases: e.counts.phrases }));
  const drawers = DRAWERS.filter((d) => !["all", "keys", "dates"].includes(d.key) && d.pick(filed).some((e) => e.n === n)).map(({ key, label, glyph, colour, basis }) => ({ key, label, glyph, colour, basis }));

  return (
    <article className="flex flex-col gap-5 max-w-[1100px]">
      <EntryHeader entry={entry} prev={prev} next={next} kind={KIND_LABEL[entry.kind]} drawers={drawers} />
      <SocietyTies n={n} />
      <SectionNav entry={entry} index={index} />
      <PickProvider>
        <div className="flex flex-col gap-5">
          <Decodes entry={entry} index={index} />
          <Suspense fallback={<MembersOnly entry={entry} index={index} pending />}>
            <MemberSections n={n} entryPromise={Promise.resolve(entry)} />
          </Suspense>
        </div>
      </PickProvider>
      <MoreFacts entry={entry} />
      <Suspense fallback={null}>
        <Jump searchParams={searchParams} />
      </Suspense>
      <nav aria-label="Neighbouring entries" className="flex justify-between gap-4 text-small pt-2 border-t border-rule">
        {prev ? (
          <Link href={`/almanac/${prev.n}` as never} className="text-ink-2 no-underline hover:text-primary">
            ‹ <span className="font-mono">{prev.n}</span> <span className="text-ink-3">{prev.words}</span>
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link href={`/almanac/${next.n}` as never} className="text-ink-2 no-underline hover:text-primary text-right">
            <span className="text-ink-3">{next.words}</span> <span className="font-mono">{next.n}</span> ›
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </article>
  );
}

/** Top Matches, Key Decodes and the cipher pages, for a signed-in member; the invitation otherwise. */
async function MemberSections({ n, entryPromise }: { n: number; entryPromise: ReturnType<typeof almanacEntry> }) {
  const [entry, index, supabase] = await Promise.all([entryPromise, almanacIndex(), supabaseServer()]);
  if (!entry) return null;
  const { data } = await supabase.auth.getClaims();
  const member = !!data?.claims.sub;
  if (!member) return <MembersOnly entry={entry} index={index} />;
  return (
    <>
      <TopMatches entry={entry} index={index} />
      <KeyDecodes entry={entry} index={index} />
      <CipherPages entry={entry} index={index} />
      <p className="m-0 text-tiny text-ink-4">
        Entry {n} · the Cyphers News Index, edition of {index.builtAt}. Values are the calculator&apos;s, in its default mode.
      </p>
    </>
  );
}

async function Jump({ searchParams }: { searchParams: Props["searchParams"] }) {
  const { topic } = await searchParams;
  const value = Array.isArray(topic) ? topic[0] : topic;
  if (!value) return null;
  return <TopicJump id={slugify(value)} />;
}
