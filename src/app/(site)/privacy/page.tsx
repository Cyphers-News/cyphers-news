import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { PageHead } from "@/components/community/ui";
import { GIF_SEARCH } from "@/lib/community/klipy";
import { PRIVACY_SHORT } from "@/lib/privacy-short";
import { BackButton, OpenAll } from "./PolicyControls";
import s from "./privacy.module.css";

export const metadata: Metadata = { title: "Privacy and data" };

type Topic = { id: string; emoji: string; title: string; teaser: string; lines: [string, ReactNode][] };

/*
 * What is kept, where, and how to take it back. Plain words; checked against
 * the code, not written by a lawyer. One topic to a drop-down, one fact to a
 * line with an emoji leading it. Change a fact here and check
 * the short version in lib/privacy-short.ts still holds.
 */
const TOPICS: Topic[] = [
  {
    id: "browser",
    emoji: "💻",
    title: "In your browser",
    teaser: "Not logged in? It stays with you",
    lines: [
      [
        "🗂️",
        "Without an account, what you keep here stays in this browser’s local storage, and we don’t store it: birth details (yours and anyone you compare with), your calculator history, the planner, the numbers and sightings in My numbers, dates you keep, saved reports and tarot readings you log, your journal, your Akashic notebook, the brand you are reading, films you add to Movies and what you write about them, the cyphers you have on and your page settings.",
      ],
      ["🧹", "Clear them from the page they belong to, or by clearing the site’s data in your browser."],
      [
        "🛰️",
        <>
          Some things still pass through our servers on the way: a phrase in a calculator link (an address ending <span className="font-mono">?phrase=</span>) is part of the address your browser asks for, and the On this day panel asks our server for the day and month you pick. Neither is stored.
        </>,
      ],
      ["🏠", "With an account, the brand you are reading, your Akashic notebook and your page settings stay in the browser only."],
    ],
  },
  {
    id: "account",
    emoji: "🔐",
    title: "With an account",
    teaser: "What your account keeps, so it follows you",
    lines: [
      ["📧", "If you make an account we hold your email address and sign-in method, your username and avatar, and your profile settings."],
      [
        "🧳",
        "We also keep, so they follow you to any device you log in on: your birth details and planner, the numbers and sightings in My numbers, your journal, the dates you keep, the colours and brand names you choose for your calendar, the reports you save (tarot readings you log included), and the calculator’s settings and custom cyphers.",
      ],
      [
        "⌨️",
        "While you are logged in, birth details, the planner’s two notes and your notes in My numbers are saved to your account as you type, and journal entries when you log or save them. Every phrase you enter in the calculator is added to your saved history.",
      ],
      ["🎚️", "You can switch history saving off with Automatic in Settings, under Your data, and clear the saved table there. If you turn on all-time history in Saved, a separate private copy of your current and future synced phrases stays in your account until you remove it. You can remove individual phrases or turn off and erase the archive in Saved."],
      ["👀", "Only you can read those."],
      [
        "💬",
        "What you share is kept too: the phrases you publish, your reactions, your posts with their pictures, videos and links, your notes on headlines, the films, segments and comments you add in Movies, your messages, group chats and forum posts, your friends, and any reports you make about other members. We also keep when you were last active.",
      ],
      ["👁", "When you watch a Story, including one that plays next automatically, its author can see your name and avatar while it’s live. Repeat views count once. Only the author can see who sent hearts. Removing a heart keeps your view. Viewer records and hearts are removed when the Story is deleted or during daily cleanup after expiry."],
      ["🧮", "The older calculator at ciphers.news used this same database, so an account made there is the same account here."],
    ],
  },
  {
    id: "seen",
    emoji: "👥",
    title: "What other members see",
    teaser: "Your switches decide most of it",
    lines: [
      [
        "🎛️",
        "Other members see what your privacy settings allow: online status, last active, mutual friends, friend count and whether the profile is public are each a switch in Settings, under Privacy (and in your profile).",
      ],
      [
        "🌍",
        "Some things are public whatever the settings: phrases you publish, which other members can read; notes on headlines, and the films, segments and comments you add in Movies, which anyone can read, logged in or not; and pictures you upload (photos in chats are not among them), which anyone with the picture’s address can open.",
      ],
      [
        "🎬",
        "A video you share on Sync waits until a moderator has looked at it. Until then only you and the moderators can play it. After that, members who can see the post can play it too, and nobody who isn’t logged in.",
      ],
      [
        "📷",
        "Photos you send in Lodges, group chats and private chats are in private storage, with no public address. Only members who can read the message can open them. If somebody reports the message, the moderators can open its photo too, and it is kept until they have decided, even if you delete the message.",
      ],
    ],
  },
  {
    id: "pictures",
    emoji: "🖼️",
    title: "Pictures and videos you upload",
    teaser: "Checked and cleaned before they’re kept",
    lines: [
      ["🧼", "Pictures you upload (your avatar and profile header, and photos on posts, comments, Stories and in chats) are checked on our server before they are stored: the file is redrawn, which removes location and camera details."],
      ["🛡️", "An automatic check refuses nudity, sexual and graphic content. A picture that fails is not kept."],
      ["📍", "Phones write where and when a video was filmed into the file (MP4 and MOV). Your browser takes that out before it sends the video. The still picture on the post is checked like any photo."],
      ["🧹", "A video you never posted, or whose post you delete, is removed by the nightly clean-up."],
    ],
  },
  {
    id: "services",
    emoji: "🤝",
    title: "Services that see some of it",
    teaser: "The few other companies involved, and what they see",
    lines: [
      ["🗄️", "Supabase runs the database and the sign-in, and Vercel hosts the site."],
      ["🤖", "Cloudflare Turnstile checks the sign-in, sign-up and password reset forms for bots."],
      ["🔑", "If you log in with Discord or Google, they confirm who you are."],
      ["🗺️", "A birthplace you type in the calculator’s astrology or chart tools is looked up with OpenStreetMap, straight from your browser, so OpenStreetMap sees the place name."],
      ["🔎", "OpenAI checks uploaded pictures, the still from a video and the pictures on link cards for explicit content; when automatic message checking is switched on, it also checks the text of chat messages before they are sent. We do not keep a copy of what is checked."],
      ["🎨", "The News pages draw pictures of names from the day’s headlines with OpenAI or xAI; no member data goes into those requests, and an xAI picture loads from xAI’s own servers."],
      [
        "🌐",
        "Some pictures load straight from other sites, which then see your browser’s address like any website would: Discord avatars from Discord, news photos from the publishers, stills in the trailer chart from YouTube, and On this day pictures and film covers from Wikimedia.",
      ],
      ["📰", "The headlines themselves and Wikipedia’s On this day list are fetched by our server, with nothing about you attached."],
      ["🔗", "When you paste a YouTube, X or Instagram link on Sync, our server looks at the page and keeps its title, a few of its words and a copy of its picture for the card. The site sees our server, not you, and it sees nobody who reads your post until they open the link."],
      ["▶️", "Those links can play on Sync. Nothing loads from them until you press play. Then they see you as they do on their own site, and their own rules apply."],
      ...(GIF_SEARCH
        ? ([
            ["🎞️", "The GIF search is KLIPY’s, asked straight from your browser. It sees your browser’s address as soon as you press GIF, because the window opens on that search, and the words you look for. It sees your browser again when a GIF from there is on your screen. We don’t tell it who you are. This site is made independently of KLIPY, which doesn’t endorse it. The Cyphers GIFs are our own and ask nobody."],
          ] satisfies Topic["lines"])
        : []),
      ["📺", "Film trailers in Movies and the Livestream page play from YouTube too. A trailer loads when you open its tape, and the Livestream player while a stream is on. That is when YouTube sees you."],
      ["📵", "There is no advertising, analytics or tracking code on the site."],
    ],
  },
  {
    id: "open-source",
    emoji: "🧑‍💻",
    title: "The code",
    teaser: "Public, for this site and the calculator",
    lines: [
      ["📖", "This site’s code is public, and so is the older calculator’s. Our own part is under the GPL. Some parts are other people’s work on other terms: the file NOTICE.md in the code says more."],
      ["🔒", "The code is not the data: nothing in it can read a member’s account, and the keys that protect the database are never kept in it."],
      ["✅", "Anyone can check how the site works and how the calculator counts, which is rather the point."],
    ],
  },
  {
    id: "never",
    emoji: "🚫",
    title: "What we don’t do",
    teaser: "No ads, no selling, no reading your messages",
    lines: [
      ["💸", "No advertising, no selling of data, no data brokers."],
      ["✉️", "We do not read your messages."],
      [
        "🚩",
        "When a member reports a message, the moderators see that message and the conversation around it (from two hours before to half an hour after), including what others in that chat wrote.",
      ],
    ],
  },
  {
    id: "take-back",
    emoji: "🗑️",
    title: "Taking it back",
    teaser: "Download it, or delete it all",
    lines: [
      ["📥", "Download your history any time in Settings, under Your data, or from the calculator’s Export menu."],
      [
        "🧾",
        <>
          Delete the account in{" "}
          <Link href={"/settings#delete-account" as "/"} className={s.link}>
            Settings
          </Link>{" "}
          after a quick check that it is really you (your password, or a link sent to your email).
        </>,
      ],
      [
        "🧹",
        "That removes the profile, history, the calculator’s saved settings, presets and charts, birth details, planner, My numbers, journal, kept dates, calendar colours, saved reports, posts, notes on headlines, segments and comments in Movies, friendships, messages, reactions and the phrases you published, and clears the copies kept in the browser you delete it from.",
      ],
      ["📼", "Films you added to Movies stay on the shelves, with no name on them."],
      ["📚", "Phrases of yours that were added to the calculator’s phrase list stay in it, with no name on them."],
      ["🌙", "Pictures and videos you uploaded are removed by a nightly clean-up, so a picture can still open at its address until then (at most a day)."],
      ["💻", "Copies in other browsers you used stay there until you clear them."],
      ["🗄️", "Database backups kept by Supabase roll over within their retention period."],
      [
        "📋",
        "Reports are kept for moderation after an account is deleted, so deleting one cannot wipe a record of abuse: reports made about you, with the reported words and the name you had then, and reports you made, with your name. If something of yours (a story, a post photo, a picture or a Discover project) is reported and you delete your account before a moderator has looked, a copy of it is kept for moderators for up to 90 days, then deleted.",
      ],
    ],
  },
];

export default function Page() {
  return (
    <div className="flex flex-col gap-6 max-w-[780px]">
      <div>
        <BackButton />
      </div>
      <PageHead kicker="Account" title="Privacy and data" />
      <p className="m-0 -mt-2 text-small text-ink-3 max-w-[34em]">🔍 What this site keeps, where it keeps it, and how you take it back. Short, because there is not much.</p>

      <section className={s.short} aria-labelledby="privacy-short">
        <p id="privacy-short" className={s.shortTitle}>
          ✨ The short version
        </p>
        <ul className={s.lines}>
          {PRIVACY_SHORT.map((k) => (
            <li key={k.title}>
              <span aria-hidden="true" className={s.emoji}>
                {k.emoji}
              </span>
              <span>
                <b>{k.title}</b> {k.text}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="microcap m-0">📚 The full policy, topic by topic</p>
          <OpenAll />
        </div>
        {TOPICS.map((t) => (
          <details key={t.id} id={t.id} data-policy className={s.topic}>
            <summary className={s.summary}>
              <span aria-hidden="true" className={s.topicEmoji}>
                {t.emoji}
              </span>
              <span className={s.summaryText}>
                <span className={s.topicTitle}>{t.title}</span>
                <span className={s.teaser}>{t.teaser}</span>
              </span>
              <span aria-hidden="true" className={s.chev}>
                ▾
              </span>
            </summary>
            <ul className={`${s.lines} ${s.topicLines}`}>
              {t.lines.map(([emoji, text], i) => (
                <li key={i}>
                  <span aria-hidden="true" className={s.emoji}>
                    {emoji}
                  </span>
                  <span>{text}</span>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <BackButton />
        <p className="m-0 text-micro text-ink-4">📝 This page describes cyphers.news. If you run a copy of the site for other people, write your own.</p>
      </div>
    </div>
  );
}
