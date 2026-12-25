import Link from "next/link";
import type { ReactNode } from "react";
import { almanacHref, inAlmanac } from "@/lib/almanac/href";

/**
 * A phrase's number as a link into the Index (/almanac), landing on its topic's Key
 * Decodes or its cipher's page. When the Index has no entry for the
 * number, the children (or the number itself) render as they are.
 */
export function AlmanacLink({ value, cipher, topic, className = "", title, children }: { value: number | null | undefined; cipher?: string | null; topic?: string | null; className?: string; title?: string; children?: ReactNode }) {
  if (!inAlmanac(value)) return <>{children ?? value}</>;
  return (
    <Link href={almanacHref({ value, cipher, topic }) as never} className={`no-underline hover:underline ${className}`} title={title ?? `${value} in the Index`}>
      {children ?? value}
    </Link>
  );
}
