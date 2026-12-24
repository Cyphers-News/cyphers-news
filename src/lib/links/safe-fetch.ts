import { Resolver } from "node:dns/promises";
import type { IncomingMessage } from "node:http";
import { request } from "node:https";
import { BlockList, isIP } from "node:net";
import { pipeline } from "node:stream/promises";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";
import { ONLY, WHICH } from "./known.ts";

/*
 * Reading an address from the site's server: a link's page on one of the
 * three sites known.ts lets through, and the picture it names. The danger is
 * that the server can reach places a member cannot: itself, the machines
 * beside it, and the address where a cloud host hands out its keys. So:
 *
 *   - https on its usual port, a real name with a dot in it, no password
 *   - every address the name leads to must be on the open internet, and the
 *     connection goes to those very addresses: the name is looked up once,
 *     here, and cannot answer differently a moment later
 *   - a redirect is a new address and is checked like the first, four at most
 *   - one clock for all of it, and a size that is counted while reading,
 *     also after unpacking
 *   - no cookies, nothing about the member, and only GET
 *
 * Node only: tests/security/links.test.ts loads it as it is.
 */

/** Plain, with nobody's name in it. */
const AGENT = "Mozilla/5.0 (compatible; LinkPreview/1.0)";
const MOST_HOPS = 4;
const LONGEST = 2000;

export type Why = "address" | "private" | "unknown" | "unreachable" | "slow" | "too-big" | "redirects" | "other" | "which" | "share" | "gone" | "closed";
const WORDS: Record<Why, string> = {
  address: "That doesn't look like a web address. Copy it from your browser and paste it again.",
  private: "That address can't be shared here. Use one that anybody can open.",
  unknown: "We couldn't find that site. Check the address.",
  unreachable: "That site didn't answer. Check the address, or try again later.",
  slow: "That site took too long to answer. Try again in a minute.",
  "too-big": "That page is too big to look at. Try another address.",
  redirects: "That link keeps sending us on. Open it yourself and paste the address you end up at.",
  // said by look.ts: not one of the three sites, no page of theirs that can be shared, one Instagram won't name, and one that is not there for everybody
  other: ONLY,
  which: WHICH,
  share: "Instagram didn't tell us which post that is. Open the link yourself and paste the address you end up at.",
  gone: "That page isn't there any more. Check the address.",
  closed: "That is private or has been deleted, so it can't be shared here.",
};

/** An address that is not read, and what to tell the member. */
export class LinkRefused extends Error {
  readonly why: Why;
  constructor(why: Why, detail?: string) {
    super(WORDS[why], detail ? { cause: detail } : undefined);
    this.why = why;
  }
}

/* --------------------------------------------------------- which addresses */

/** Everything in IPv4 that is not somebody's public address (IANA's special-purpose registry). */
const CLOSED_4 = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8], // this network
  ["10.0.0.0", 8], // private
  ["100.64.0.0", 10], // a provider's own (CGNAT), and Alibaba's metadata
  ["127.0.0.0", 8], // this computer
  ["168.63.129.16", 32], // Azure's own door into a machine
  ["169.254.0.0", 16], // link-local, and the metadata address of most clouds
  ["172.16.0.0", 12], // private
  ["192.0.0.0", 24], // protocol assignments, Oracle's metadata
  ["192.0.2.0", 24], // documentation
  ["192.31.196.0", 24], // AS112
  ["192.52.193.0", 24], // AMT
  ["192.88.99.0", 24], // 6to4 relays
  ["192.168.0.0", 16], // private
  ["192.175.48.0", 24], // AS112
  ["198.18.0.0", 15], // benchmarking
  ["198.51.100.0", 24], // documentation
  ["203.0.113.0", 24], // documentation
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved, broadcast
] as const) CLOSED_4.addSubnet(net, bits, "ipv4");

/*
 * In IPv6 the open internet is 2000::/3 and nothing else. That alone leaves
 * out ::1, private (fc00::/7), link-local (fe80::/10) and multicast
 * addresses, and the ones that carry an IPv4 address inside: mapped
 * (::ffff:0:0/96) and NAT64 (64:ff9b::/96, 64:ff9b:1::/48).
 */
const OPEN_6 = new BlockList();
OPEN_6.addSubnet("2000::", 3, "ipv6");
const CLOSED_6 = new BlockList();
for (const [net, bits] of [
  ["2001::", 23], // protocol assignments, Teredo (an IPv4 address inside), ORCHID
  ["2001:db8::", 32], // documentation
  ["2002::", 16], // 6to4: an IPv4 address inside
  ["2620:4f:8000::", 48], // AS112
  ["3fff::", 20], // documentation
] as const) CLOSED_6.addSubnet(net, bits, "ipv6");

/** Whether an IP address is one anybody on the internet could reach. */
export function isPublicAddress(address: string): boolean {
  try {
    const kind = isIP(address);
    if (kind === 4) return !CLOSED_4.check(address, "ipv4");
    // one with a zone ("fe80::1%en0") is only ever this machine's own
    if (kind === 6 && !address.includes("%")) return OPEN_6.check(address, "ipv6") && !CLOSED_6.check(address, "ipv6");
  } catch {}
  return false;
}

/** Endings that never lead to the open web: a home or office network, this computer, Tor, and names set aside for examples. */
const CLOSED_ENDINGS = new Set(["local", "localhost", "localdomain", "internal", "intranet", "private", "corp", "home", "lan", "arpa", "test", "example", "invalid", "onion", "alt", "i2p"]);

/** Whether a host is a name on the public internet, going by the name alone. */
export function isPublicName(host: string): boolean {
  const name = host.toLowerCase().replace(/\.$/, "");
  if (name.length > 253 || isIP(name) || name.startsWith("[")) return false;
  const parts = name.split(".");
  if (parts.length < 2 || !parts.every((p) => /^[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?$/.test(p))) return false;
  const ending = parts[parts.length - 1];
  // an ending always has a letter in it: anything else is a number dressed as a name
  return /^(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/.test(ending) && !CLOSED_ENDINGS.has(ending);
}

/** What a member typed as an address that may be asked for, always https. Throws LinkRefused. */
export function tidyAddress(typed: string): URL {
  const said = typed.trim();
  if (!said || said.length > LONGEST) throw new LinkRefused("address");
  let u: URL;
  try {
    u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(said) && !/^[^/:@]+\.[^/:@]+:\d/.test(said) ? said : `https://${said}`);
    // http is tried as https, never sent in the clear
    if (u.protocol === "http:") u = new URL(u.href.replace(/^http:/, "https:"));
  } catch {
    throw new LinkRefused("address");
  }
  if (u.protocol !== "https:" || u.username || u.password || u.port) throw new LinkRefused("address");
  if (u.hostname.endsWith(".")) u.hostname = u.hostname.replace(/\.+$/, "");
  if (!isPublicName(u.hostname)) {
    const inside = u.hostname.startsWith("[") || isIP(u.hostname) || CLOSED_ENDINGS.has(u.hostname.split(".").pop()!);
    throw new LinkRefused(inside ? "private" : "address");
  }
  return u;
}

/* -------------------------------------------------------------- the asking */

export type Got = {
  /** Where it ended up, after redirects. */
  url: URL;
  /** The addresses on the way there, the first one asked for first. */
  via: URL[];
  status: number;
  /** The kind of thing it is, "text/html", without its charset. */
  type: string;
  headers: IncomingMessage["headers"];
  /** Empty when `stopAt` or `want` said not to read it. */
  body: Buffer;
  /** Stopped before asking, because `stopAt` knew the address. */
  stopped: boolean;
};

export type Ask = {
  accept: string;
  /** The most bytes that are read, counted after unpacking. */
  max: number;
  /** For all of it: finding, connecting, redirects and reading. */
  ms: number;
  /** Past `max`: keep the start ("cut"), or refuse the lot. */
  over: "cut" | "refuse";
  /** An address on the way that need not be read at all. */
  stopAt?: (u: URL) => boolean;
  /** Which kinds of thing are worth reading. */
  want?: (type: string) => boolean;
};

type Address = { address: string; family: number };
/** How a name is looked up, and how one question is asked. The tests bring their own. */
export type Tools = {
  find: (host: string) => Promise<Address[]>;
  open: (url: URL, addresses: Address[], accept: string, signal: AbortSignal) => Promise<IncomingMessage>;
};

/** The addresses behind a name, every one of them public, or LinkRefused. */
async function addressesOf(host: string, find: Tools["find"]): Promise<Address[]> {
  let all: Address[];
  try {
    all = await find(host);
  } catch (e) {
    throw new LinkRefused("unknown", (e as NodeJS.ErrnoException).code);
  }
  if (!all.length) throw new LinkRefused("unknown");
  // one private address among public ones is refused too: which would be used is luck
  if (!all.every((a) => isPublicAddress(a.address))) throw new LinkRefused("private");
  return [...all].sort((a, b) => a.family - b.family);
}

/** Read an address and whatever it redirects to. Throws LinkRefused, and nothing else. */
export async function safeFetch(start: URL | string, how: Ask, { find, open }: Tools = REAL): Promise<Got> {
  const clock = AbortSignal.timeout(how.ms);
  const late = new Promise<never>((_, fail) => clock.addEventListener("abort", () => fail(new LinkRefused("slow")), { once: true }));
  late.catch(() => {});
  const via: URL[] = [];
  let url = tidyAddress(String(start));
  try {
    for (;;) {
      if (via.length && how.stopAt?.(url)) return { url, via, status: 0, type: "", headers: {}, body: Buffer.alloc(0), stopped: true };
      const addresses = await Promise.race([addressesOf(url.hostname, find), late]);
      const res = await Promise.race([open(url, addresses, how.accept, clock), late]);
      const status = res.statusCode ?? 0;
      const to = res.headers.location;
      if (to && [301, 302, 303, 307, 308].includes(status)) {
        res.destroy();
        via.push(url);
        if (via.length > MOST_HOPS) throw new LinkRefused("redirects");
        let next: URL;
        try {
          next = new URL(to, url);
        } catch {
          throw new LinkRefused("unreachable", "a redirect to nowhere");
        }
        // a part of the page (#…) is carried over a redirect that names none, as browsers do
        if (!next.hash) next.hash = url.hash;
        url = tidyAddress(next.href);
        continue;
      }
      const type = (res.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase();
      if (how.want && !how.want(type)) {
        res.destroy();
        return { url, via, status, type, headers: res.headers, body: Buffer.alloc(0), stopped: false };
      }
      return { url, via, status, type, headers: res.headers, body: await read(res, how), stopped: false };
    }
  } catch (e) {
    if (e instanceof LinkRefused) throw e;
    throw new LinkRefused(clock.aborted ? "slow" : "unreachable", (e as NodeJS.ErrnoException).code ?? (e as Error).message);
  }
}

/** One question, to one of `addresses` and nowhere else. Resolves once the headers are there. */
function connect(url: URL, addresses: Address[], accept: string, signal: AbortSignal): Promise<IncomingMessage> {
  return new Promise((done, fail) => {
    const req = request({
      host: url.hostname,
      servername: url.hostname,
      port: 443,
      path: url.pathname + url.search,
      method: "GET",
      headers: { "user-agent": AGENT, accept, "accept-language": "en-GB,en;q=0.9", "accept-encoding": "gzip, br" },
      // no connection is kept or shared, and the name is never looked up again
      agent: false,
      lookup: (_host, options, back) => {
        if (options.all) back(null, addresses);
        else back(null, addresses[0].address, addresses[0].family);
      },
      maxHeaderSize: 64 * 1024,
      signal,
    });
    // belt and braces: whoever is on the other end is one of those we checked
    req.on("socket", (s) => s.once("connect", () => {
      if (!s.remoteAddress || !isPublicAddress(s.remoteAddress)) req.destroy(new LinkRefused("private"));
    }));
    // the listeners stay: an error nobody hears takes the whole server down
    req.once("response", (res) => done(res.on("error", () => {})));
    req.on("error", fail);
    // an answer that is none ("101 Switching Protocols") ends without either of the two
    req.on("close", () => fail(new Error("closed without an answer")));
    req.end();
  });
}

/**
 * The addresses behind a name, asked for by a resolver of our own that gives
 * up after a moment. The system's (dns.lookup) waits as long as it likes, two
 * at a time: a few names nobody answers for would hold up every other
 * connection this server opens by name.
 */
async function resolve(host: string): Promise<Address[]> {
  const ask = new Resolver({ timeout: 2000, tries: 2 });
  const [four, six] = await Promise.allSettled([ask.resolve4(host), ask.resolve6(host)]);
  if (four.status === "rejected" && six.status === "rejected") throw four.reason;
  const all = (r: PromiseSettledResult<string[]>, family: number) => (r.status === "fulfilled" ? r.value.map((address) => ({ address, family })) : []);
  return [...all(four, 4), ...all(six, 6)];
}

const REAL: Tools = { find: resolve, open: connect };

const FULL = new Error("full");

async function read(res: IncomingMessage, { max, over }: Ask): Promise<Buffer> {
  if (over === "refuse" && Number(res.headers["content-length"] ?? 0) > max) {
    res.destroy();
    throw new LinkRefused("too-big");
  }
  const packed = (res.headers["content-encoding"] ?? "").trim().toLowerCase();
  const unpack = packed === "gzip" || packed === "x-gzip" ? createGunzip() : packed === "br" ? createBrotliDecompress() : packed === "deflate" ? createInflate() : null;
  if (!unpack && packed && packed !== "identity") {
    res.destroy();
    throw new LinkRefused("unreachable", `packed as ${packed.slice(0, 20)}`);
  }
  const parts: Buffer[] = [];
  let size = 0;
  /** Counts what comes over the wire as well: a packed file can be endless and hold nothing. */
  const wire = async function* (source: AsyncIterable<Buffer>) {
    let came = 0;
    for await (const c of source) {
      came += c.length;
      if (came > max + 64 * 1024) throw FULL;
      yield c;
    }
  };
  const keep = async (source: AsyncIterable<Buffer>) => {
    for await (const c of source) {
      parts.push(c.subarray(0, max - size));
      size += c.length;
      if (size > max) throw FULL;
    }
  };
  try {
    if (unpack) await pipeline(res, wire, unpack, keep);
    else await pipeline(res, wire, keep);
  } catch (e) {
    if (e === FULL && over === "refuse") throw new LinkRefused("too-big");
    // the start of a page is enough, also when the connection broke off after it
    if (!(over === "cut" && size > 0)) throw e;
  }
  return Buffer.concat(parts);
}
