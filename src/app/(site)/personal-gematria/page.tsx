import type { Metadata } from "next";
import { Suspense } from "react";
import { MembersOnly } from "@/components/MembersOnly";
import { PersonalGematria } from "@/components/decode/PersonalGematria";
import { SectionTabs } from "@/components/nav/SectionTabs";

export const metadata: Metadata = { title: "Personal gematria" };

/** Personal gematria: a reading of your own name and birth date, a tab of Gematria (Mystic). */
export default function Page() {
  return (
    <div className="flex flex-col gap-4">
      <SectionTabs label="Gematria" set="gematria" />
      <Suspense fallback={null}>
        <MembersOnly kicker="Gematria" title="Personal gematria" blurb="Your own numbers: your name in every cypher, your birth date and where they meet." path="/personal-gematria">
          <PersonalGematria />
        </MembersOnly>
      </Suspense>
    </div>
  );
}
