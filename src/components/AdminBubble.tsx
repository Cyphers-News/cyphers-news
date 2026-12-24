"use client";

import Link from "next/link";
import { useAdminWaiting, useIsAdmin } from "@/lib/admin-client";

/**
 * The gold Admin bubble in the top bar, just after the code rain: drawn only for admins, it opens the Admin page (/moderation), with
 * how much waits there on it (phrases put forward for the phrase database
 * and open member reports). Nothing shows for anyone else, and the page
 * checks again on the server, so the bubble is not the control.
 */
export function AdminBubble({ calc = false }: { calc?: boolean }) {
  const admin = useIsAdmin();
  const waiting = useAdminWaiting(admin);
  if (!admin) return null;

  const n = waiting ? waiting.phrases + waiting.reports : 0;
  const said = waiting
    ? `Admin: ${waiting.phrases} phrase${waiting.phrases === 1 ? "" : "s"} waiting, ${waiting.reports} open report${waiting.reports === 1 ? "" : "s"}`
    : "Admin";
  const className =
    "relative inline-flex shrink-0 items-center gap-1 desk:gap-1.5 h-7 ml-0.5 desk:ml-2 mr-0.5 desk:mr-1 px-1.5 desk:px-2.5 rounded-full no-underline text-micro desk:text-tiny font-semibold tracking-wide text-[#2a2000]! hover:text-[#2a2000]! bg-[linear-gradient(135deg,#fff4c2,#ffd166_55%,#f0c24b)] shadow-[0_0_0_1px_rgba(255,209,102,0.55),0_0_14px_-3px_rgba(255,209,102,0.75)] transition-[box-shadow,filter] hover:brightness-110 hover:shadow-[0_0_0_1px_rgba(255,230,150,0.9),0_0_20px_-2px_rgba(255,209,102,0.95)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffd166]";
  const inside = (
    <>
      <ShieldIcon />
      <span className="max-[767px]:hidden">Admin</span>
      {n > 0 && (
        <span aria-hidden="true" className="min-w-[16px] h-[16px] px-[4px] rounded-full bg-[#2a2000] text-[#ffd166] font-mono text-[10px] leading-[16px] text-center">
          {n > 99 ? "99+" : n}
        </span>
      )}
    </>
  );

  // over the calculator the page is a full load, as the calculator's own links are
  return calc ? (
    <a href="/moderation" aria-label={said} title={said} className={className}>
      {inside}
    </a>
  ) : (
    <Link href="/moderation" aria-label={said} title={said} className={className}>
      {inside}
    </Link>
  );
}

function ShieldIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="block shrink-0">
      <path d="M12 3l7 3v5.5c0 4.3-2.9 7.9-7 9.5-4.1-1.6-7-5.2-7-9.5V6l7-3z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  );
}
