import type { Metadata } from "next";
import Link from "next/link";
import { PageHead } from "@/components/community/ui";
import { SectionTabs } from "@/components/nav/SectionTabs";

export const metadata: Metadata = {
  title: "Gematria",
  description: "Gematria readings: your own name and birth date in every cypher, or a brand, a project or a title.",
};

const READINGS = [
  {
    href: "/personal-gematria",
    title: "Personal gematria",
    blurb: "Your own numbers: your name in every cypher, your birth date and where they meet.",
  },
  {
    href: "/brand-gematria",
    title: "Brand gematria",
    blurb: "Read a brand, a project or a title: its core number, what the cyphers make of it and the days ahead that carry it.",
  },
];

/** Gematria (Mystic): the gematria readings in one place, the personal and the brand report as its tabs. Open to everyone to look at; the reports themselves are for members. */
export default function GematriaPage() {
  return (
    <div className="flex flex-col gap-5 max-w-[860px]">
      <SectionTabs label="Gematria" set="gematria" />
      <PageHead kicker="Mystic" title="Gematria">
        <p className="m-0 text-small text-ink-3 max-w-[40em]">
          Readings built from the cyphers: a word&apos;s letters turned into numbers, then read for what they share. A way of looking, not a proof of anything.
        </p>
      </PageHead>
      <div className="grid gap-4 desk:grid-cols-2">
        {READINGS.map((r) => (
          <Link key={r.href} href={r.href as "/"} className="surface-card p-5 flex flex-col gap-2 no-underline text-ink-1 hover:shadow-[inset_0_0_0_1px_rgba(162,255,87,0.45)] transition-shadow">
            <span className="text-note font-semibold">{r.title}</span>
            <span className="text-small text-ink-3">{r.blurb}</span>
            <span className="mt-1 text-tiny text-primary">Open ›</span>
          </Link>
        ))}
      </div>
      <p className="m-0 text-tiny text-ink-4">Both reports are for members, free. They use the name and birth date you give them.</p>
    </div>
  );
}
