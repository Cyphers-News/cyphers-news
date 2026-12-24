import type { Metadata } from "next";
import { Suspense } from "react";
import { MembersOnly } from "@/components/MembersOnly";
import { PageHead } from "@/components/community/ui";
import { SectionTabs } from "@/components/nav/SectionTabs";
import { SavedLibrary } from "@/components/reports/SavedLibrary";

export const metadata: Metadata = { title: "Gematria reports" };

/** Gematria › Reports: the personal and brand gematria readings you saved, and nothing else (every reading is in Legacy › Reports too). */
export default function Page() {
  return (
    <div className="flex flex-col gap-4 max-w-[1180px]">
      <SectionTabs label="Gematria" set="gematria" />
      <Suspense fallback={null}>
        <MembersOnly kicker="Gematria" title="Gematria reports" blurb="The gematria readings you saved, ready to open again." path="/gematria/reports">
          <PageHead kicker="Gematria" title="Gematria reports">
            <p className="m-0 text-small text-ink-3 max-w-[34em]">The personal and brand readings you pressed ◆ Save on. Open one to read it again, download it or remove it.</p>
          </PageHead>
          <SavedLibrary scope="gematria" />
        </MembersOnly>
      </Suspense>
    </div>
  );
}
