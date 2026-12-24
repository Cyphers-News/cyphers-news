import type { SupabaseClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import type { LinkCard } from "@/lib/community/extras";
import { whyNot } from "@/lib/links/known";
import { keyOf, lookAt } from "@/lib/links/look";
import { keepPicture } from "@/lib/links/picture";
import { LinkRefused, tidyAddress } from "@/lib/links/safe-fetch";
import { supabaseService } from "@/lib/supabase/service";
import { memberPost, notThere, refusal, say } from "@/lib/uploads/member-post";

/** A slow page, a slow picture and the picture's check, one after the other. */
export const maxDuration = 40;

const DOOR = {
  what: "link",
  most: 20,
  windowMs: 5 * 60 * 1000,
  logIn: "Log in to share a link.",
  notNow: "Your account can't share links right now.",
  tooMany: "That is a lot of links at once. Wait a few minutes and try again.",
};
const OFF = "Links can't be added right now. Try again later.";

const DAY = 24 * 60 * 60 * 1000;
/** A card that came out empty, because the site had a bad moment, is asked for again sooner. */
const SOON = 10 * 60 * 1000;

type Kept = LinkCard & { made_at?: string };
/** The database is older than this part of the site. */
class NotYet extends Error {}
const cardOf = ({ url, kind, ref, site, title, words, author, handle, picture }: Kept): LinkCard => ({ url, kind, ref, site, title, words, author, handle, picture });

/**
 * What a YouTube, X or Instagram link a member pasted leads to, for its card
 * on Sync; every other address is refused before anybody is asked. JSON body:
 * { url }; answers { card } (LinkCard in lib/community/extras.ts) or { error }.
 *
 * The site's own server reads the address, so the reading is fenced in: see
 * src/lib/links/safe-fetch.ts. The card is written with the service key
 * (link_card_put), and a post can only carry a card that is there: whatever a
 * browser sends, the words on a card are the page's own.
 */
export async function POST(req: NextRequest) {
  const asked = await memberPost(req, DOOR);
  if (!("uid" in asked)) return asked;
  if (typeof asked.body.url !== "string") return say({ error: "Paste a web address." }, 400);

  const service = supabaseService();
  if (!service) return say({ error: OFF }, 503);

  let old: Kept | null = null;
  try {
    const url = tidyAddress(asked.body.url);
    const no = whyNot(url);
    if (no) return say({ error: no }, 422);
    old = await kept(service, keyOf(url));
    if (old && fresh(old)) return say({ card: cardOf(old) });

    const { card, pictures } = await lookAt(url);
    if (card.url !== old?.url) {
      old = await kept(service, card.url);
      if (old && fresh(old)) return say({ card: cardOf(old) });
    }
    // nothing learned this time, and something the last time: that stays
    if (old && !told(card) && told(old)) return say({ card: cardOf(old) });

    // the site's copies of pictures have a ceiling in the database: without room for one more, a card goes without
    const room = pictures.length > 0 && (await service.rpc("link_picture_room", { member: asked.uid })).data === true;
    // the one it had stays when there is no better
    const picture = (room ? await keepPicture(service, card.url, pictures) : null) ?? old?.picture ?? null;
    const { data, error } = await service.rpc("link_card_put", { facts: { ...card, picture } });
    if (!error && data) return say({ card: cardOf(data as Kept) });
    const words = error && refusal(error);
    if (words) return say({ error: words }, 409);
    if (error && notThere(error)) throw new NotYet();
    console.error("sync/link put:", error?.message);
    return say({ error: "That link could not be saved. Try again in a minute." }, 502);
  } catch (e) {
    if (e instanceof NotYet) return say({ error: OFF }, 503);
    if (e instanceof LinkRefused) {
      // a page that was there yesterday and is slow today keeps its card
      if (old && (e.why === "slow" || e.why === "unreachable")) return say({ card: cardOf(old) });
      return say({ error: e.message }, 422);
    }
    console.error("sync/link:", (e as Error).message);
    return say({ error: "That link could not be looked at. Try again in a minute." }, 502);
  }
}

async function kept(service: SupabaseClient, url: string | null): Promise<Kept | null> {
  if (!url) return null;
  const { data, error } = await service.from("link_cards").select("url, kind, ref, site, title, words, author, handle, picture, made_at").eq("url", url).maybeSingle();
  // before anything is fetched or stored for a card that has nowhere to go
  if (error && notThere(error)) throw new NotYet();
  if (error) console.error("sync/link kept:", error.message);
  return data as Kept | null;
}

const told = (c: Pick<Kept, "title" | "words">) => Boolean(c.title || c.words);
const fresh = (c: Kept) => Date.now() - Date.parse(c.made_at ?? "") < (told(c) || c.picture ? DAY : SOON);
