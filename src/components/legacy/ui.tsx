"use client";

import Link from "next/link";
import type { ReactNode } from "react";

/** One figure with its label and a word under it, as a tile. */
export function Tile({ label, value, hint, link }: { label: string; value: ReactNode; hint?: string; link?: string }) {
  const body = (
    <>
      <p className="microcap m-0">{label}</p>
      <p className="m-0 text-value text-ink-1 leading-tight">{value}</p>
      {hint && <p className="m-0 text-micro text-ink-4">{hint}</p>}
    </>
  );
  return link ? (
    <Link href={link as never} className="border border-line bg-panel px-3 py-2 block no-underline hover:border-line-ctrl">
      {body}
    </Link>
  ) : (
    <div className="border border-line bg-panel px-3 py-2">{body}</div>
  );
}

/** Where a sync stands, in a few words: amber while the live schema is behind, red on an error, grey otherwise. */
export function SyncLine({ state, offText, className = "" }: { state: { status: string; message: string }; offText: string; className?: string }) {
  const tone = state.status === "missing" ? "text-warn-1" : state.status === "error" ? "text-danger-text" : "";
  return <span className={`${tone} ${className}`}>{state.status === "off" ? offText : state.message}</span>;
}
