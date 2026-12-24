import type { LinkCard } from "@/lib/community/extras";

/** Ask the site's server to look at an address. Resolves to its card; rejects with words fit to show. */
export async function lookUpLink(address: string, signal?: AbortSignal): Promise<LinkCard> {
  let res: Response;
  try {
    res = await fetch("/api/sync/link", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url: address }),
      credentials: "same-origin",
      signal,
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new Error("That link could not be looked at. Check your connection and try again.");
  }
  const body = (await res.json().catch(() => ({}))) as { card?: LinkCard; error?: string };
  if (!res.ok || !body.card) throw new Error(body.error || "That link could not be looked at.");
  return body.card;
}
