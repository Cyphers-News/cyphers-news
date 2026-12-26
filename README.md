# Cyphers News

The code behind [cyphers.news](https://cyphers.news), a free website made and run
by **Net Void**. It has a gematria calculator with a large phrase list, news, tarot,
astrology, numerology, a social feed called Sync, chats, and a film shop drawn
in 3D.

It is free to use, and the site's own code is free software (GPL-2.0). It grew out
of an older calculator, which still runs at [ciphers.news](https://ciphers.news) and
which other people made and helped with: [NOTICE.md](NOTICE.md) says more.

## What is in this copy, and what is not

This is the code the site is built from, with a few things taken out:

| Left out | Why | What you get instead |
| --- | --- | --- |
| The text of the Almanac (the Index pages, 390 numbers) | Most of it is for members of the site. It is not given away with the code. | A small sample written for this copy (the numbers 33, 67 and 100), so the pages work |
| The tarot card pictures, and the page and words they were made with | They are not given away with the code. | Plain drawn cards with the same file names and sizes |
| One font (`matrix-font.woff2`) | Its own licence forbids copying it. | Nothing. The page uses its other fonts. |
| The rules and tools that build the Almanac | They work from a private file. | Nothing |
| The real limits of the picture checker | They would help people get round it. | Example values. Every site should set its own. |
| The newest rules of the chat filter | The same. | The older half's rules, in a table of the database (`mod_rules`). Every site should add its own. |
| Lines of the phrase list that are hateful or give away private people | They should not be passed on. | The rest of the list |
| The addresses and keys of the live site | A copy must not write to the real members' database. | Placeholders for you to fill in |

There are no members' details and no secret keys in it.

## How this repository is kept

- The daily work happens in a private repository. After a release a tool makes
  this copy again from the new code, so there is no history of small steps here.
- **Issues are welcome**: mistakes, ideas, questions.
- **Pull requests are read**, but they are not merged with the button, because the
  next copy would write over them. A change that fits is put into the private
  repository by hand and shows up here with the next release.
- Found a security hole? Please don't open an issue. See [SECURITY.md](SECURITY.md).

## Run it on your own computer

You need [Node.js](https://nodejs.org) 24, [pnpm](https://pnpm.io) 12 and an
internet connection (the first start fetches the packages and three fonts from
Google Fonts). You need no account and no key.

```bash
pnpm install
pnpm dev
```

Then open <http://localhost:3000>. These need no settings: the calculator, News,
the film shop with the 136 films it opens with, Dates, the Index (with the
sample), the astrology charts, Tarot, the Numogram, Cryptogram, Encrypt and the
Academy.

Logging in, Sync, the chats, the calendar, films that members add, uploads and
everything else that belongs to an account need a database. Without one they are
switched off, the site says so, and nothing is sent anywhere for them.

## Run a full copy of your own

This takes a [Supabase](https://supabase.com) project of your own. On 26 December
2026 all 104 database files ran without an error, in the order below, on an empty test
database on one computer. **Nobody has tried it on a real Supabase project yet.** If a
step stops, please open an issue.

1. **Rights for the server.** The server's secret key needs rights on the tables. Supabase
   used to give them by itself, and may not do so in a new project. Run this first, in the
   SQL editor. It does no harm if they are there already:

   ```sql
   alter default privileges in schema public grant all on tables to service_role;
   alter default privileges in schema public grant all on sequences to service_role;
   alter default privileges in schema public grant execute on functions to service_role;
   ```
2. **The older half of the database.** The site shares its database with the
   public calculator, and the first tables are made in that repository: the 48
   files, `20260802000000` to `20261212000000`, in
   [`supabase/migrations` of gematro-hyperdope](https://github.com/Cyphers-News/gematro-hyperdope/tree/master/supabase/migrations).
   The repository called `ciphersnews` holds only part of them. Run them in the order
   of their names, **with one exception**: `20260802040000_avatars.sql` has to run before
   `20260802030000_submissions_leaderboard.sql`. `supabase db push` goes by the names
   alone and would stop there, so use the SQL editor or `psql`.
   On Windows, fetch that repository with `git clone -c core.autocrlf=false`. Otherwise
   Git changes the line endings, and some checks in the newer half stop.
3. **Your own addresses.** *Before* you run the newer half, search
   `supabase/migrations` here for `YOUR-PROJECT-REF` (your Supabase project's short
   name) and `YOUR-SITE.example` (your site's address), and put in your own
   wherever they stand, also inside the version checks.
   Look through the older half too: it was written for the live site. One of its files,
   `20260806030000_admin.sql`, says `YOUR-ADDRESS` where the first administrator's address
   goes. You can leave that as it is, step 7 does it later. Take the files as they stand
   there now: an older download names one fixed account in that place, and whoever signs
   up with that one would run your copy.
4. **The newer half.** Then run the 56 files in [`supabase/migrations`](supabase/migrations)
   here, in the order of their names. Some of them check that a function is
   the version they expect, and stop without changing anything if it is not. So
   don't skip a file, and change nothing in them but the two placeholders.
5. **Settings.** Copy `.env.example` to `.env.local` and fill it in (see below).
6. **Logging in.** In Supabase, under Authentication:
   - set the Site URL to your site's address, and add `https://YOUR-SITE.example/**` to the
     allowed redirect addresses, and `http://localhost:3000/**` for your own computer. People
     come back to `/auth/callback` with more words after it, so the bare address is not enough;
   - set up a mail sender of your own before other people sign up. The one that comes with
     Supabase is only meant for trying things out;
   - Discord and Google log-in each need to be switched on there with keys of your own.
     Log-in by e-mail needs neither.
7. **The first administrator.** Sign up on your copy. Then run this in the SQL editor, with
   the address you signed up with. After that, administrators can make others.

   ```sql
   do $$
   begin
     perform set_config('app.admin_action', 'on', true);
     update public.profiles set is_admin = true where lower(email) = lower('YOUR-ADDRESS');
   end $$;
   ```

### Settings

`.env.example` explains each one, and a few smaller ones. Accounts need only the
first two. A value that still says `YOUR-` counts as not set.

| Setting | What it does | Without it |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Your database. Both are public by design: the database's own rules decide who may read what. | No accounts |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Cloudflare's check for robots on the log-in forms | No check |
| `NEXT_PUBLIC_SITE_URL` | The address people come back to after logging in | The address they came from |
| `SUPABASE_SECRET_KEY` | **Secret.** Lets the server store pictures and videos, hold some for review, and tidy up. It passes every rule of the database, so treat it like a password. | Uploads are refused and nothing is tidied up |
| `MODERATION_API_KEY` | **Secret.** Checks uploaded pictures (OpenAI) | All picture uploads are refused |
| `CRON_SECRET` | **Secret.** Guards the two nightly clean-ups in `vercel.json` | The clean-ups don't run |
| `DISCORD_REPORTS_WEBHOOK` | **Secret.** Tells a private Discord channel about new reports | No messages |
| `IMAGE_API_KEY` | **Secret.** Draws a picture for a headline that has none (OpenAI or xAI, which charge for it) | The outlet's initials are shown |

One more is not in that file: `NEXT_PUBLIC_KLIPY_KEY` switches on the GIF search of
[KLIPY](https://docs.klipy.com) beside the site's own GIFs. You make the key there, under their
terms. Every visitor's browser gets it, as they mean it to. Without it the picker has the site's
own GIFs alone.

Never put a secret one in a file you commit. The live site runs on Vercel with
the Next.js preset. Other hosts that run Next.js should do, but the nightly
clean-ups must then be called some other way. Put a proxy in front that sets the
`x-real-ip` header itself, as Vercel does. Without one, a visitor can send any address
and get round the limits for each visitor.

## Checks

```bash
pnpm exec next typegen   # once, in a fresh copy: tsc needs what it writes
pnpm exec tsc --noEmit
pnpm lint
node --test 'tests/**/*.test.*'
pnpm build
pnpm start               # shows the built site on http://localhost:3000
```

## Where things are

- `src/app/`: the pages. `page.tsx` is the calculator, `(site)/` holds one folder
  for each other page, `desktop/` the pages of the desktop app, and `api/` the server's
  own addresses.
- `public/calc/` and `public/auth/`: the calculator itself, in plain JavaScript,
  and its log-in, friends and chat parts. `public/theme/` holds its colours and
  `public/db.txt` the phrase list.
- `src/components/`: the pieces the pages are made of, by subject: `news`, `sync`,
  `social`, `chat`, `community`, `tarot`, `astro`, `video-store` and so on.
- `src/lib/`: the thinking behind them. `cyphers/` counts, `astro/` works out the
  sky, `numerology/`, `tarot/` and `reports/` write readings, `year/` colours
  the calendar, `movies/` finds films, `store3d/` draws the shop, `news/` reads the
  headlines, `links/` makes link cards, `uploads/` checks and cleans pictures and
  videos, `supabase/` talks to the database.
- `src/content/`: the films and the Almanac sample.
- `src/proxy.ts`: keeps a log-in fresh from page to page.
- `supabase/migrations/`: the newer half of the database and its rules.
- `scripts/`: small tools. `movies/` makes the film list and paints the clouds,
  `reactions/` draws the moving reactions.
- `tests/`: the tests. They touch neither the network nor a database.

## What the site keeps about people

- **Without an account**, what you save stays in your own browser. Some things
  still pass through the server on the way and are not stored, such as a phrase in
  a calculator link.
- **With an account**, much of it is saved with the account so that it follows you:
  your birth details, planner, journal, the numbers and sightings in My numbers (the
  Diary before), kept dates, the colours and brand names you choose for your calendar,
  saved reports, saved phrases, the phrases you enter in the calculator, its settings,
  presets and custom cyphers, history lists you save, and the birth charts you save
  there (which can be another person's). Birth details are saved as you type them.
- **Always only in the browser**: the other people you compare charts with, the
  brand you are reading, your Akashic notebook, the collections you sort readings and
  reports into, and the settings of the other pages.
- Rules in the database keep other members out of your private things. The data is
  not end-to-end encrypted, so whoever runs a copy could read its database.
- There is no advertising and no tracking code. Some other companies do see some of
  it, for example Supabase, Vercel, Cloudflare and OpenAI (picture checks).

The full list is on the [privacy page](https://cyphers.news/privacy) (its text is in
`src/app/(site)/privacy/page.tsx`). It describes cyphers.news. If you run your own
copy for other people, write your own.

## Licence

The site's own code is under the GNU General Public License, version 2: see
[LICENSE](LICENSE). Some parts are other people's work on other terms, and the name
and logos are not included: see [NOTICE.md](NOTICE.md).
