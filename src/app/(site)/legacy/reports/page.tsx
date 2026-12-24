import type { Metadata } from "next";
import { Suspense } from "react";
import { MembersOnly } from "@/components/MembersOnly";
import { PageHead } from "@/components/community/ui";
import { ReportsShelf } from "@/components/legacy/ReportsShelf";
import { SectionTabs } from "@/components/nav/SectionTabs";
import { SavedLibrary } from "@/components/reports/SavedLibrary";

export const metadata: Metadata = { title: "Legacy reports" };

/*
 * Legacy › Reports: where each kind of reading is made, then every reading
 * you saved, whatever it is (each section's own Reports shows only its own).
 * Saved Reports, under the calculator, and the old /saved-reports open here.
 */
export default function Page() {
  return (
    <div className="flex flex-col gap-4 max-w-[1180px]">
      <SectionTabs label="Legacy" set="legacy" />
      <Suspense fallback={null}>
        <MembersOnly kicker="Legacy" title="Reports" blurb="Every reading you saved, astrology, tarot, gematria and your soul record, ready to open again." path="/legacy/reports">
          <PageHead kicker="Legacy" title="Reports">
            <p className="m-0 text-small text-ink-3 max-w-[38em]">Every reading you saved, in one place: astrology, tarot, gematria, your soul record and reiki. Astrology, Tarot and Gematria each keep their own too.</p>
          </PageHead>
          <div className="flex flex-col gap-6">
            <ReportsShelf />
            <SavedLibrary scope="all" />
          </div>
        </MembersOnly>
      </Suspense>
    </div>
  );
}
