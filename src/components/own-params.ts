"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";

/**
 * The words after the ? in the page's own address. A page that was left is
 * kept alive behind the next one (cacheComponents), and useSearchParams then
 * hands it the next one's: it would take that page's ?tab= or ?by= for its own,
 * and start over behind it. This keeps what it had until it is the page that
 * shows again.
 */
export function useOwnParams(): ReturnType<typeof useSearchParams> {
  const params = useSearchParams();
  const path = usePathname();
  const [home] = useState(path);
  const [own, setOwn] = useState(params);
  if (path !== home) return own;
  if (own !== params) setOwn(params);
  return params;
}
