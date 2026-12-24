import type { Metadata } from "next";
import { SettingsView } from "@/components/account/SettingsView";

export const metadata: Metadata = { title: "Settings" };

/** The account in one place: appearance, membership, privacy and your data (components/account/SettingsView). */
export default function SettingsPage() {
  return <SettingsView />;
}
