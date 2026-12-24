import type { Metadata } from "next";
import { SectionTabs } from "@/components/nav/SectionTabs";
import { EncryptStudio } from "@/components/encrypt/EncryptStudio";

export const metadata: Metadata = {
  title: "Encrypt",
  description: "Write to a number: lyrics, poems, papers and names counted line by line in your cyphers as you write, with every phrase that lands on the numbers you aim at.",
};

/**
 * Encrypt (Encoder pack): the writing studio, with the identity encoder (a
 * number turned back into words) as its second tab. Drafts stay in the
 * reader's browser (lib/encrypt/drafts.ts).
 */
export default function EncryptPage() {
  return (
    <div className="flex flex-col gap-4">
      <SectionTabs label="Encrypt" set="encrypt" />
      <EncryptStudio />
    </div>
  );
}
