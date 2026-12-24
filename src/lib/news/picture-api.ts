/**
 * One call to an image API of the OpenAI shape: POST {base}/images/generations
 * with a Bearer key, a model and a prompt, which xAI's Grok Imagine and
 * OpenAI's gpt-image models both answer, each in its own dialect. Nothing
 * from Next is imported here, so a plain Node script can run `draw` against
 * a mock; the caching and the brakes are in pictures.ts.
 */

export type Flavour = "xai" | "openai";

export type Picture = {
  /** What to put in an <img>: a link the provider keeps for us, or a data URL of the bytes. */
  src: string;
  /** How long, in seconds, the src can be trusted. */
  life: number;
};

export type Config = { base: string; key: string; model: string; fetcher?: typeof fetch };

const DAY = 86400;

/** OpenAI's own host speaks the gpt-image dialect; anything else is taken for xAI's. */
export function flavourOf(base: string): Flavour {
  return /openai\.com/i.test(base) ? "openai" : "xai";
}

/**
 * The picture is a mood for the name, never a likeness: the names in the
 * news are mostly people, and the board wants an atmosphere beside the
 * headline, not a face it got wrong.
 */
export function promptFor(term: string): string {
  return (
    `An editorial illustration on the theme of “${term}”, for a board that reads the day's news through number codes. ` +
    "Symbolic and atmospheric rather than literal: no people, no faces, no text, no letters, no logos, no watermarks. " +
    "A dark scene in blacks and deep greens with a faint rain of glowing digital code, cinematic light, fine detail, square composition."
  );
}

type Reply = {
  data?: {
    url?: string | null;
    b64_json?: string | null;
    mime_type?: string | null;
    file_output?: { public_url?: string | { url?: string } | null } | null;
  }[];
};

export async function draw(term: string, cfg: Config): Promise<Picture> {
  const flavour = flavourOf(cfg.base);
  if (flavour === "openai") {
    // the bytes come back inline (gpt-image has no links) and are kept as they are: webp, lightly
    // compressed, at the low quality, the cheapest picture; a host that knows no webp gets the plain ask
    const plain = { model: cfg.model, prompt: promptFor(term), n: 1, size: "1024x1024", quality: "low" };
    try {
      return pictureIn(await post(cfg, { ...plain, output_format: "webp", output_compression: 70 }), "image/webp");
    } catch (e) {
      if (!(e instanceof Refused) || e.status >= 500 || !/output_(format|compression)|unknown|unrecogni[sz]ed|unsupported/i.test(e.message)) throw e;
      return pictureIn(await post(cfg, plain), "image/png");
    }
  }
  // xAI: ask it to keep the file a month and hand back a public link, so the bytes never pass through here;
  // a host that will not store falls back to the plain link, good for an hour or so
  const stored = {
    model: cfg.model,
    prompt: promptFor(term),
    n: 1,
    response_format: "url",
    aspect_ratio: "1:1",
    resolution: "1k",
    storage_options: { filename: `${slug(term)}.jpg`, expires_after: 30 * DAY, public_url: true },
  };
  try {
    return pictureIn(await post(cfg, stored), "image/jpeg");
  } catch (e) {
    if (!(e instanceof Refused) || e.status >= 500 || !/storage/i.test(e.message)) throw e;
    const { storage_options: _dropped, ...plain } = stored;
    void _dropped;
    return pictureIn(await post(cfg, plain), "image/jpeg");
  }
}

/** A 4xx from the provider: the request, not the provider, was the problem. */
export class Refused extends Error {
  readonly status: number;
  constructor(status: number, text: string) {
    super(`${status}: ${text}`);
    this.status = status;
  }
}

async function post(cfg: Config, body: Record<string, unknown>): Promise<Reply> {
  const res = await (cfg.fetcher ?? fetch)(`${cfg.base.replace(/\/+$/, "")}/images/generations`, {
    method: "POST",
    headers: { authorization: `Bearer ${cfg.key}`, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) throw new Refused(res.status, (await res.text()).slice(0, 300));
  return (await res.json()) as Reply;
}

function pictureIn(reply: Reply, mime: string): Picture {
  const first = reply.data?.[0];
  if (!first) throw new Error("no image in the reply");
  if (first.b64_json) return { src: `data:${first.mime_type || mime};base64,${first.b64_json}`, life: 30 * DAY };
  const kept = first.file_output?.public_url;
  const link = typeof kept === "string" ? kept : kept && typeof kept === "object" ? kept.url : undefined;
  if (link) return { src: link, life: 29 * DAY };
  if (first.url) return { src: first.url, life: 50 * 60 };
  throw new Error("the reply had neither bytes nor a link");
}

function slug(s: string): string {
  return (
    s
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "picture"
  );
}
