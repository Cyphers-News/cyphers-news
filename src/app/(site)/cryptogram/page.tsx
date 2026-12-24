import type { Metadata } from "next";
import { CryptogramView } from "@/components/cryptogram/CryptogramView";

export const metadata: Metadata = {
  title: "Cryptogram",
  description: "Make a gematria cypher of your own and try it on any phrase, or hide a message in the ciphers history used: Caesar, Atbash, Vigenère, Polybius, Morse and more.",
};

/**
 * Cryptogram (Encoder pack): make a cypher of your own, and secret writing
 * with the ciphers history used. Worked out on the reader's device; the
 * cyphers they make stay in their browser (lib/cryptogram/own.ts) unless they
 * send one to the calculator or share it as a link.
 */
export default function CryptogramPage() {
  return <CryptogramView />;
}
