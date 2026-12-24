# Who made what

Cyphers News is made by **Net Void**. The site's own code is under the GNU General Public
License, version 2 (see [LICENSE](LICENSE)): © 2026 Net Void, Cyphers News and contributors.
This file is about the parts that are **not** simply that: other people's work, facts from
public sources, and what is left out. It does not name everybody who ever helped. "Not
confirmed" means we looked and could not find out.

## The calculator

The calculator in `public/calc/` was not written from nothing. It is based on GEMATRO
(2021) and has been changed by Cyphers News since 2023.

| Who | What | Files | Terms |
| --- | --- | --- | --- |
| **Net Void** (Cyphers News) | The site, and the changes to the calculator since 2023, with the help of contributors | everything this file does not put down to somebody else, and the changes since 2023 in the files below | GPL-2.0 |
| The author of **GEMATRO** (GitHub: gematro) | The original calculator | 17 scripts in `public/calc/`: `breakdown`, `calc`, `ciphers`, `coderain`, `database`, `date-calc`, `edit-ciphers`, `encoding-ciphers`, `encoding`, `export-csv`, `export`, `gematria`, `highlighter`, `init-variables`, `localstorage`, `num-prop`, `quick-guide`; also `styles.css`, and `src/components/calculator/markup.ts`, made from its page | See "Where the terms do not fit together" |
| **Alektryon** ([gematria](https://github.com/Alektryon/gematria)), also known as Gematria Research | Cypher tables and write-ups, listed below | `public/calc/ciphers.js`, `public/calc/quick-guide.js`, and the copies the site makes of them: `src/lib/cyphers/tables.ts` and `info.ts` | [AGPL-3.0](licenses/AGPL-3.0.txt). 12 of the tables came under GPL-2.0 before that, see below. |
| **Hyperdope** ([hyperdope-gematria](https://github.com/malonehunter/hyperdope-gematria)) | The version our copy began from in September 2023, the loading of the phrase list, and the ten colour themes | `public/calc/`, `public/theme/` | GPL-2.0 |
| **Lake Onyx** and **Truth Audit** | Named as contributors in the calculator's own credits. Which parts are theirs is not written down. | not confirmed | not confirmed |
| **Resonating Loop** | A previous contributor, with our thanks. Worked on many parts of the calculator in 2026, the share cards, removing several rows of the history at once, and the pages of the leaderboard among them | parts of `public/calc/` and `public/auth/`. The history linked below shows which | GPL-2.0, as the calculator's repository says |
| **Gematrinator** ([gematrinator.com](https://gematrinator.com)) | Thanked in the calculator's credits. Older versions of them spoke of its "original code". We looked and found no trace of any: its name is not in the 2023 scripts, in Alektryon's version or in Hyperdope's README. It may only be a thank-you. | none known | not confirmed |

All 17 scripts have been in our calculator since its first public copy of 19 September
2023. Two of them, `encoding-ciphers.js` and `num-prop.js`, are the same today. The
other 15 were changed between then and December 2026. The other files in `public/calc/` and
`public/auth/` came later and are, as far as we know, by Cyphers News and contributors,
apart from the texts named below. The
[history of the public calculator](https://github.com/Cyphers-News/gematro-hyperdope/commits/master)
shows who changed what, and when. More accounts than those named here are in it.

### The tables that match Alektryon's

The calculator lists 183 cyphers. We compared their values with Alektryon's version and
with our 2023 copy. 36 are the same as Alektryon's and were not in the 2023 copy.

- **12 came from Alektryon directly**, uploaded on 23 September 2023 to the public
  calculator's repository, which was under GPL-2.0 by then: Standard Alternative,
  R Standard Alternative, Alphanumeric Primes, Alphanumeric Squares, Alphanumeric Trigonal,
  Elizabethan 360, Elevenfold Qabalah, Toavotea Key, Cabala Simplex, Roman Numerals, Synx
  (called Alphanumeric 1260 then) and Archaic Alphanumeric (then Elizabethan
  Alphanumeric).
- **1 came with a change by Hyperdope** on 6 October 2023: Prime Qabalah.
- **21 came in August 2026 or later**: Archaic Standard, Archaic R Standard, Pentagonal,
  Hexagonal, Heptagonal, Octagonal, Nonagonal, Decagonal, Glagolitic Numerals,
  English Qabalah 31, Mars Kamea Gematria, Divisors of 5184, Divisors of 1296, and the eight
  under Cryptography: Illuminati Novice Wheel, Franz Bardon, Rydumy, Alfabeto Carbonaro,
  Cryptographic AQ, Heximal AQ, English Trigon and AQ Astrology.
- **2 are open**: QWERTY and Numeric QWERTY were here before August 2026. We did not trace
  who had them first. The calculator's credits thank Alektryon and Xenocosmography for the
  list of Alphanumeric Qabbala and QWERTY cyphers.

Alektryon's guide says that Alektryon devised all of its Alphanumeric ones apart from
Alphanumeric Qabbala.

Of the 181 cypher write-ups in `quick-guide.js`, at least half of the text of 45 is
the same, word for word, as in Alektryon's guide. The same goes for four of the short
introductions to a category: Archaic, Illuminati, Latin and Thelemic. They came from Alektryon.

Many cyphers are older than any of these calculators (Hebrew, Greek and Latin letter
values, for example). Nobody here claims those as their own.

### Tables gathered from the web

54 tables were added on 2 August 2026. They were gathered from another public page about gematria,
and nobody at Cyphers News claims them as their own. Nine of them are in Alektryon's version too, and
two Arabic ones were in our 2023 copy. The other 43 are in neither:

- **Alchemology**: English, Pythagorean, Chaldean, Prime, Classical Latin, ϕ 1.61, π 3.144, Hebrew,
  Ancient Greek, Modern Greek, Greek Proton and Russian.
- **Roots and constants**: ϕ 1.61, π 3.144, π 3.141, e 2.71, the roots of 2, 3, 5, 6, 7, 8 and 10,
  Hebrew ϕ 1.61, Ancient Greek √3 and Modern Greek √3.
- **Others**: Classical Latin, Carolingian Minuscule, Progression, Ophiuchus, Fibonacci Reduced,
  Binary, ASCII Lowercase, ASCII Uppercase, Pyramid, Sun & Moon, Composite, Aphrodite, Aphrodite
  Reduced, Scrabble, Hebrew Atbash, Hebrew Prime and Modern Greek Reduced.

We found no licence for them. The page they came from says "All Rights Reserved", so we can't give
them to you under the GPL. If they are yours, please tell us how you want to be named, or that they
should go.

### Based Atlanteanism

Two cyphers, Based Atlanteanism and Based Atlanteanism Denovated: Standard less Alphanumeric Qabbala,
and the same divided by 9. The same sum is worked out at
[basedatlantis.neocities.org](https://basedatlantis.neocities.org/), by @patallax, which the calculator
links to. Which came first we did not trace.

### Where the terms do not fit together

We would rather say this than hide it. We are not lawyers, and this is not legal advice.
Hyperdope opened the calculator's repository in September 2023 with the text of GPL-2.0, and
then added the calculator to it. We found no licence from the original author for those 2023
files, and Hyperdope writes that the first licence can no longer be checked. The author put
AGPL-3.0 on GEMATRO itself on 12 August 2024, and Alektryon's version, made from that one,
has it too. The Free Software Foundation, which wrote both
licences, says that AGPL-3.0 and GPL-2.0 do not go together. Then, in October 2026, the
original author closed GEMATRO, withdrew its code, and said that versions made from it are
not authorised. Alektryon answers that rights already given cannot be taken back. We can't
settle that. The author of GEMATRO has no part in Cyphers News and does not stand behind it.
What we can do is this: we give **our own** work under GPL-2.0, and we can't give you rights in
other people's work that we don't have ourselves. If you need to be sure, ask the people who made it
(not all of them are named here), or leave the calculator out.

## The phrase list

`public/db.txt`, about 96,000 phrases. It began with the list in the 2023 calculator, and
about four in five of today's phrases were in it. Cyphers News has cleaned it and added to
it since. Hyperdope writes that Hyperdope's own list was partly restored from what visitors had
searched for, so some phrases here may have begun that way. We found no separate terms for
the list. Hateful lines (slurs, hatred of a group, calls to violence, attacks on named people)
and lines that give away private people (names, addresses, dates) are taken out of this copy,
as far as we found them. What is left is what people have typed
into calculators over the years: a phrase that stands here is not what we think. If you find
one that should go, please tell us. If it is about you, you can do that in private, through
Contact Us on [cyphers.news](https://cyphers.news).

## Texts from the CCRU

The 45 Lemur entries (names, titles and routes) and the notes on the ten zones come from
*CCRU: Writings 1997-2003* by the Cybernetic Culture Research Unit. We took them from
copies made by readers, and the zone notes from Anders J. Aamodt's *Unleashing the
Numogram*. They stand in `public/calc/numogram.js` and `src/lib/numogram/model.ts`. **They
belong to their authors and are not under the GPL.** We have no written permission for them.
The drawing and the code of the Numogram are by Cyphers News and contributors.

## Films

- **The list the search looks in** (`src/content/movies/films.json`, 21,998 films): facts
  from [Wikidata](https://www.wikidata.org), CC0.
- **The notes** (`src/content/movies/stock.json`, 136 films with 522 notes): written for this
  site, as far as we know. Each one names and links its source. The sources belong to their
  own publishers.
- **The covers are not in this repository**, only their addresses at Wikimedia. 117 of the 136
  are in the English Wikipedia's own folder, which also holds pictures that are not free, such
  as film posters. Those belong to the film companies. Look at each picture's page before you
  use it anywhere.
- **Text the shop reads from Wikipedia** while it runs is CC BY-SA 4.0 and is credited on the page.
- **Trailers** play from YouTube and belong to their owners.

## Data

| What | Files | From | Terms |
| --- | --- | --- | --- |
| Towns and time zones | `public/places/cities.txt` | [GeoNames](https://www.geonames.org), cities5000, rearranged | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Emoji names and groups | `src/lib/community/emoji.json` | Unicode emoji-test 18.0, © Unicode, Inc. | Unicode License v3, in [`public/emoji-license.txt`](public/emoji-license.txt) |
| Chiron's orbit | `src/lib/astro/chiron-orbit.ts` | NASA/JPL Horizons | Credited as its source |
| The way the calculator works out where the planets stand | `public/calc/astrology.js` | Paul Schlyter's published method, as its first lines say | Credited as its source |

News headlines, music and film charts, the On this day pictures and, where it is switched on,
the GIFs of the KLIPY search are fetched while the site runs. They are not in this repository and belong to their publishers.

## Fonts

| Font | Files | Terms |
| --- | --- | --- |
| Montserrat (© 2011 The Montserrat Project Authors) | `public/font/montserrat-*.woff2`, and fetched when the site is built | [SIL Open Font License 1.1](licenses/OFL-1.1.txt) |
| Roboto Mono (© 2015 The Roboto Mono Project Authors) | `public/font/roboto-mono-400.woff2`, and fetched when the site is built | SIL Open Font License 1.1 today. The file here dates from 2023 or before, when it was given out under [Apache-2.0](licenses/Apache-2.0.txt) (Alektryon's README says so). |
| Bebas Neue (© 2019 The Bebas Neue Project Authors) | fetched when the site is built, not in this repository | SIL Open Font License 1.1 |

## Code from other projects

| What | Where | Terms |
| --- | --- | --- |
| jQuery 3.7.1 | `public/lib/jquery.min.js` | [MIT](licenses/MIT.txt) |
| html2canvas | `public/lib/html2canvas.min.js` (1.0.0-alpha.11) and from npm | [MIT](licenses/MIT.txt) |
| supabase-js, `@supabase/ssr` | npm | MIT |
| Next.js, React, astronomy-engine | npm | MIT |
| `@swc/helpers` and `web-vitals`, small parts of Next.js | npm | Apache-2.0 |
| sharp | npm, on the server only | Apache-2.0 |

The full list is in `pnpm-lock.yaml`. The Free Software Foundation says that Apache-2.0 does
not go together with GPL version 2 either. The two small parts come with Next.js.

## Drawn for this site

- **The moving reactions** (`public/reactions/`): thirty, drawn by the scripts in
  `scripts/reactions/`.
- **The clouds over the film shop** (`public/movies/`): painted by `scripts/movies/clouds.ts`.
  No photograph is in them.
- **The emblems of societies** (`src/components/almanac/Emblems.tsx`, `SmallEmblems.tsx`): simple
  drawings of well-known signs. They are not any group's own artwork, and no group stands behind
  this site.

## Left out of this copy

- **The Almanac's text** and **the tarot pictures**: not given away with the code. A small sample
  (the numbers 33, 67 and 100) and plain drawn cards stand in for them.
- **The words the tarot pictures were made with.** The pictures came from an image generator.
- **`matrix-font.woff2`**: its own licence forbids copying.
- **Files that nothing uses**: a second copy of supabase-js, and six old pictures of the 2023
  calculator (`preview.png` and the round `calc-logo` ones).
- **The tools and rules that build the Almanac**, the real limits of the picture checker and the
  newest rules of the chat filter.

## The name and the logos

The licence covers the code. It does not give you the name Cyphers News, the logos or the site's
icons (`public/cyphers-logo.png`, `public/icon.png`, `public/apple-touch-icon.png`,
`src/app/favicon.ico`, and the `app-icon`, `cyphers-` and `favicon` pictures in
`public/res/`). If you run your own copy for other people, please give it a name and a logo
of its own, and keep the credits. `public/res/cyphers-glitch.png` was made with an image
generator, and says so inside the file.

The Discord sign on the log-in button (`src/components/DiscordMark.tsx`) is Discord's trademark.

## Something wrong here?

If your work is here and is not named, is named wrongly, or should not be here, please open an
issue and we will look at it. If you would rather not write it in public, use Contact Us on
[cyphers.news](https://cyphers.news).
