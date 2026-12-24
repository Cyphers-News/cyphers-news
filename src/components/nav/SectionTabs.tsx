"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type SectionTab = { href: string; label: string };

/**
 * The tabs of a page that holds others inside it (the lib/nav.ts `also`
 * pages): Encrypt and the
 * identity encoder, Gematria and its two readings and their saved reports,
 * Legacy's soul record and every report. Kept in here and named by
 * key from a page: this is a client module, so a server page that read
 * this object itself would only get a reference to it, not its lists.
 */
const SECTION_TABS = {
  encrypt: [
    { href: "/encrypt", label: "Encrypt" },
    { href: "/identity-encoder", label: "Identity encoder" },
  ],
  gematria: [
    { href: "/gematria", label: "Gematria" },
    { href: "/personal-gematria", label: "Personal" },
    { href: "/brand-gematria", label: "Brand" },
    { href: "/gematria/reports", label: "Reports" },
  ],
  // Legacy: the soul record first, then every report (Saved Reports, under the calculator, opens the second)
  legacy: [
    { href: "/legacy", label: "Soul record" },
    { href: "/legacy/reports", label: "Reports" },
  ],
} satisfies Record<string, SectionTab[]>;

/**
 * A row of pill tabs over a page, in the look of the News wires: the tab
 * of the page you are on lit in lime. Each tab is a page of its own, so a
 * link lands on it and the back button walks them.
 */
export function SectionTabs({ label, set }: { label: string; set: keyof typeof SECTION_TABS }) {
  const pathname = usePathname();
  const tabs: SectionTab[] = SECTION_TABS[set];
  return (
    <nav aria-label={label} className="flex flex-wrap items-center gap-1">
      {tabs.map((t) => {
        const on = pathname === t.href;
        return (
          <Link
            key={t.href}
            href={t.href as "/"}
            aria-current={on ? "page" : undefined}
            className={`no-underline rounded-full px-3 py-[4px] text-tiny font-medium ${on ? "bg-[rgba(162,255,87,0.14)] text-primary shadow-[inset_0_0_0_1px_rgba(162,255,87,0.45)]" : "text-ink-3 hover:text-ink-1"}`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
