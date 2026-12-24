/**
 * Pictures are screened, as a reduced copy, before anybody sees them. A
 * missing key or a failed check stops the upload.
 */
export type Verdict =
  | { decision: "allow"; scores: Scores }
  | { decision: "block"; reason: "minors" | "sexual" | "graphic"; scores: Scores }
  | { decision: "review"; reason: "sexual" | "flagged"; scores: Scores }
  | { decision: "unavailable"; why: "no-key" | "error" };

export type Scores = { sexual: number; minors: number; graphic: number };

/** The limits, from 0 to 1. These are examples: every site should set its own, and keep them to itself. Minors should be by far the strictest. */
export const LIMITS = { minors: 0.1, sexualBlock: 0.5, sexualReview: 0.2, graphicBlock: 0.5 } as const;

export function judge(scores: Scores): Verdict {
  if (scores.minors >= LIMITS.minors) return { decision: "block", reason: "minors", scores };
  if (scores.sexual >= LIMITS.sexualBlock) return { decision: "block", reason: "sexual", scores };
  if (scores.graphic >= LIMITS.graphicBlock) return { decision: "block", reason: "graphic", scores };
  if (scores.sexual >= LIMITS.sexualReview) return { decision: "review", reason: "sexual", scores };
  return { decision: "allow", scores };
}

type Env = Record<string, string | undefined>;

export function moderationKey(env: Env = process.env): string | null {
  return env.MODERATION_API_KEY || env.OPENAI_API_KEY || null;
}

/** `jpeg` is a small JPEG copy of the cleaned picture (the provider's safest input). */
export async function moderateImage(
  jpeg: Uint8Array,
  env: Env = process.env,
  fetcher: typeof fetch = fetch,
): Promise<Verdict> {
  const key = moderationKey(env);
  if (!key) return { decision: "unavailable", why: "no-key" };
  const url = `data:image/jpeg;base64,${Buffer.from(jpeg).toString("base64")}`;
  try {
    const res = await fetcher(`${env.MODERATION_API_BASE || "https://api.openai.com/v1"}/moderations`, {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ model: "omni-moderation-latest", input: [{ type: "image_url", image_url: { url } }] }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return { decision: "unavailable", why: "error" };
    const body = (await res.json()) as { results?: { flagged?: boolean; category_scores?: Record<string, number> }[] };
    const s = body.results?.[0]?.category_scores;
    if (!s) return { decision: "unavailable", why: "error" };
    const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1 ? v : 1); // unknown = worst
    const decision = judge({
      sexual: num(s["sexual"]),
      minors: num(s["sexual/minors"]),
      graphic: num(s["violence/graphic"]),
    });
    if (decision.decision === "allow" && body.results?.[0]?.flagged === true)
      return { decision: "review", reason: "flagged", scores: decision.scores };
    return decision;
  } catch {
    return { decision: "unavailable", why: "error" };
  }
}
