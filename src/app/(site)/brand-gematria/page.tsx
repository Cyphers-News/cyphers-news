import type { Metadata } from "next";
import { Suspense } from "react";
import { MembersOnly } from "@/components/MembersOnly";
import { BrandGematria } from "@/components/decode/BrandGematria";
import { SectionTabs } from "@/components/nav/SectionTabs";

export const metadata: Metadata = { title: "Brand gematria" };

/** Brand gematria: a reading of a brand, a project or a title, a tab of Gematria (Mystic). */
export default function Page() {
  return (
    <div className="flex flex-col gap-4">
      <SectionTabs label="Gematria" set="gematria" />
      <Suspense fallback={null}>
        <MembersOnly kicker="Gematria" title="Brand gematria" blurb="Read a brand, a project or a title: its core number, what the cyphers make of it and the days ahead that carry it." path="/brand-gematria">
          <BrandGematria />
        </MembersOnly>
      </Suspense>
    </div>
  );
}
