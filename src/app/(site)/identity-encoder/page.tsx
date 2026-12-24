import type { Metadata } from "next";
import { Suspense } from "react";
import { MembersOnly } from "@/components/MembersOnly";
import { IdentityEncoder } from "@/components/decode/IdentityEncoder";
import { SectionTabs } from "@/components/nav/SectionTabs";

export const metadata: Metadata = { title: "Identity encoder" };

/** The identity encoder: a number turned back into words, the second tab of Encrypt (Encoder). */
export default function Page() {
  return (
    <div className="flex flex-col gap-4">
      <SectionTabs label="Encrypt" set="encrypt" />
      <Suspense fallback={null}>
        <MembersOnly kicker="Encrypt" title="Identity encoder" blurb="Turn a number back into words: every phrase in the database that carries it in the cypher you choose." path="/identity-encoder">
          <IdentityEncoder />
        </MembersOnly>
      </Suspense>
    </div>
  );
}
