/*
 * What a page says about itself: its title, its own description, its picture.
 * All of it is somebody else's words, so it comes out as plain text: no tags,
 * no control characters, nothing that turns the direction of the words
 * around it, and no longer than the table link_cards takes (20261223210000).
 *
 * One pass over the page, however it is written: the time it takes grows with
 * its length and no faster. No imports, so tests/security/links.test.ts loads
 * it as it is.
 */

/** Names for characters in HTML: the Latin ones in order from U+00A0, and the others that turn up in titles. */
const LATIN =
  "nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml";
const NAMED = new Map<string, string>([
  ...LATIN.split(" ").map((n, i): [string, string] => [n, String.fromCharCode(0xa0 + i)]),
  ...Object.entries({
    amp: "&", AMP: "&", lt: "<", LT: "<", gt: ">", GT: ">", quot: '"', QUOT: '"', apos: "'", hellip: "…", mdash: "—", ndash: "–", minus: "−",
    lsquo: "‘", rsquo: "’", sbquo: "‚", ldquo: "“", rdquo: "”", bdquo: "„", lsaquo: "‹", rsaquo: "›", bull: "•", euro: "€", trade: "™",
    OElig: "Œ", oelig: "œ", Scaron: "Š", scaron: "š", Yuml: "Ÿ", ensp: " ", emsp: " ", thinsp: " ", larr: "←", rarr: "→", uarr: "↑", darr: "↓",
    num: "#", excl: "!", quest: "?", colon: ":", comma: ",", period: ".", lpar: "(", rpar: ")", sol: "/", commat: "@", vert: "|", lowbar: "_",
  }),
]);

export function decodeEntities(text: string): string {
  return text.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z][a-z0-9]{1,15}));/gi, (whole, dec?: string, hex?: string, name?: string) => {
    if (name) return NAMED.get(name) ?? whole;
    const n = dec ? Number(dec) : parseInt(hex!, 16);
    // 128 to 159 are the old Windows letters, as every browser reads them
    if (n >= 0x80 && n < 0xa0) return new TextDecoder("windows-1252").decode(Uint8Array.of(n));
    return n === 0 || n > 0x10ffff || (n >= 0xd800 && n < 0xe000) ? "" : String.fromCodePoint(n);
  });
}

/** Words as plain text of at most `most` characters, on one line unless `lines`; null when nothing is left. */
export function plain(text: unknown, most: number, lines = false): string | null {
  if (typeof text !== "string") return null;
  const tidy = text
    .slice(0, most * 20)
    .replace(/\r\n?|[\u0085\u2028\u2029]/g, "\n")
    .replace(/[\t\v\f]/g, " ")
    // controls, marks that turn the direction, invisible ones and halves of characters; the joiners inside emoji and Persian words stay
    .replace(/(?![\n\u200c\u200d])[\p{Cc}\p{Cf}\p{Cs}\p{Co}]/gu, "")
    // accents piled up to run over the lines above and below
    .replace(/(\p{M}{3})\p{M}+/gu, "$1")
    .replace(lines ? /[^\S\n]+/g : /\s+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const all = [...tidy];
  if (all.length <= most) return tidy || null;
  const cut = all.slice(0, most - 1).join("");
  const gap = cut.search(/\s\S*$/);
  return (gap > cut.length * 0.7 ? cut.slice(0, gap) : cut).replace(/[\s.,;:|–—-]+$/, "") + "…";
}

/** The parts of one tag from just behind its name, and where it ends. */
function attributes(html: string, at: number): [Map<string, string>, number] {
  const out = new Map<string, string>();
  const gap = /[\s/]*/y;
  const key = /[^\s/>][^\s/>=]*/y;
  const is = /\s*=\s*/y;
  const bare = /[^\s>]*/y;
  const take = (r: RegExp, from: number) => {
    r.lastIndex = from;
    return r.exec(html)?.[0] ?? "";
  };
  let i = at;
  for (;;) {
    i += take(gap, i).length;
    if (i >= html.length || html[i] === ">") return [out, i + 1];
    const name = take(key, i);
    i += name.length;
    let value = "";
    const eq = take(is, i);
    if (eq) {
      i += eq.length;
      const quote = html[i];
      if (quote === '"' || quote === "'") {
        const end = html.indexOf(quote, i + 1);
        if (end < 0) return [out, html.length];
        value = html.slice(i + 1, end);
        i = end + 1;
      } else {
        value = take(bare, i);
        i += value.length;
      }
    }
    const k = name.toLowerCase();
    if (!out.has(k)) out.set(k, value);
  }
}

export type PageFacts = { title: string | null; words: string | null; pictures: string[] };

export function readPage(html: string, base: URL): PageFacts {
  const meta = new Map<string, string>();
  let title = "";
  let linked = "";
  // the insides of these are not the page's own tags; a <title> in a drawing is the drawing's
  const start = /<(meta|title|link|script|style|svg|textarea|noscript|template)(?=[\s/>])|<!--/gi;
  for (let m = start.exec(html); m; m = start.exec(html)) {
    const tag = m[1]?.toLowerCase();
    if (!tag) {
      const end = html.indexOf("-->", m.index + 4);
      if (end < 0) break;
      start.lastIndex = end + 3;
      continue;
    }
    const [facts, after] = attributes(html, start.lastIndex);
    start.lastIndex = after;
    if (tag === "meta") {
      const content = facts.get("content")?.trim();
      if (!content) continue;
      for (const k of ["property", "name", "itemprop"]) {
        const name = facts.get(k)?.trim().toLowerCase();
        if (name && !meta.has(name)) meta.set(name, content);
      }
    } else if (tag === "link") {
      if (!linked && /(?:^|\s)image_src(?:\s|$)/i.test(facts.get("rel") ?? "")) linked = facts.get("href") ?? "";
    } else if (tag !== "noscript" && tag !== "template") {
      const close = new RegExp(`</${tag}`, "gi");
      close.lastIndex = after;
      const end = close.exec(html);
      if (tag === "title" && !title) title = html.slice(after, end?.index ?? after + 1000);
      if (!end) break;
      start.lastIndex = close.lastIndex;
    }
  }

  const first = (most: number, ...names: string[]) => {
    for (const n of names) {
      const words = plain(decodeEntities(meta.get(n) ?? ""), most);
      if (words) return words;
    }
    return null;
  };
  const pictures: string[] = [];
  for (const said of [meta.get("og:image"), meta.get("og:image:secure_url"), meta.get("og:image:url"), meta.get("twitter:image"), meta.get("twitter:image:src"), linked]) {
    if (!said) continue;
    try {
      const u = new URL(decodeEntities(said).trim(), base);
      if (/^https?:$/.test(u.protocol) && !pictures.includes(u.href)) pictures.push(u.href);
    } catch {}
  }
  return {
    title: first(200, "og:title", "twitter:title") ?? plain(decodeEntities(title), 200),
    words: first(600, "og:description", "twitter:description", "description"),
    pictures,
  };
}

/** The words of a post on X, out of the HTML its oEmbed answers with: its first paragraph, without the short links X puts in for pictures and quotes. */
export function tweetWords(html: unknown): string | null {
  if (typeof html !== "string") return null;
  const from = html.search(/<p[\s>]/i);
  if (from < 0) return null;
  const end = html.indexOf("</p>", from);
  const text = html
    .slice(from, Math.min(end < 0 ? Infinity : end, from + 20_000))
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*(?:>|$)/g, "");
  return plain(decodeEntities(text).replace(/\s*(?:https?:\/\/t\.co\/\w+|\bpic\.(?:twitter|x)\.com\/\w+)/g, ""), 600, true);
}
