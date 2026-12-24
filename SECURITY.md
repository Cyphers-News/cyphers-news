# Reporting a security hole

Thank you for looking. One person runs this site, so a clear report helps a lot.

## How to report

**Please don't open a public issue or pull request for it.** On this repository's
page on GitHub, open the **Security** tab and choose **Report a vulnerability**.
Only the people who run the repository can read what you send there.

Please say:

- what is wrong, and in which page, file or database function;
- how to see it happen, step by step, on a copy of your own;
- what somebody could do with it.

Please leave out other people's personal details, even as proof.

## What this covers

- the code in this repository, as it is in the newest copy (older copies are not
  mended);
- the live site, cyphers.news, which is built from the same code;
- the database rules in `supabase/migrations`.

The older calculator has its own page for this:
[gematro-hyperdope](https://github.com/Cyphers-News/gematro-hyperdope/blob/master/SECURITY.md).
Holes in Supabase, Vercel, Cloudflare, Next.js and other people's software are best
reported to them. Do tell us too if the site uses something in an unsafe way.

## Please test on your own copy

The [README](README.md) says how to run one. Please don't try things out on the live
site or on its members. That means no trying to get into other people's accounts,
messages or pictures, no test posts or test reports, no scanners and no floods of
requests. If you come across somebody's private details by accident, stop there and
tell us.

## What looks like a hole and is not

- The Supabase address and its **publishable** key are sent to every visitor. They
  open nothing by themselves: the rules in the database decide. The **secret** key is
  another thing, and should never be in this repository. If you find one, please
  report it privately.
- The database rules can be read by anybody. They are meant to hold even so.
- The limits of the picture checker in this copy are examples, not the live ones.

## What you can expect

- An answer as soon as one person can manage. The aim is a few days.
- An honest word on whether it will be mended, and when it has been.
- Thanks by name if you would like that.
- There is no reward in money.

Please give us a fair chance to mend it before you write about it in public.
