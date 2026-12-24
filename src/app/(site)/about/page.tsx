import type { Metadata } from "next";
import Link from "next/link";
import { NOTICE_URL, ORIGINAL_URL, SOURCE_URL } from "@/lib/membership";
import { Panel } from "@/components/ui";

export const metadata: Metadata = { title: "About" };

const COPYRIGHT_YEAR = 2026;

export default function AboutPage() {
  return (
    <div className="flex flex-col gap-[14px] max-w-[760px]">
      <div>
        <p className="microcap m-0 mb-[0.6em]">Cyphers</p>
        <h1 className="text-display font-semibold text-ink-1 m-0 leading-[1.1]">About</h1>
      </div>
      <Panel>
        <ul className="m-0 p-0 list-none flex flex-col gap-[0.5em] text-small">
          <li className="text-ink-1">
            © {COPYRIGHT_YEAR} Cyphers News <span className="text-ink-3">· made by Net Void</span>
          </li>
          <li>
            <a href="https://ciphers.news">ciphers.news</a> <span className="text-ink-3">· the older calculator, based on GEMATRO (2021)</span>
          </li>
          <li>
            <a href={SOURCE_URL}>This site’s source</a> <span className="text-ink-3">· its own code is GPL v2, free software</span>
          </li>
          <li>
            <a href={NOTICE_URL}>Who made what</a> <span className="text-ink-3">· some parts are other people’s work, on other terms</span>
          </li>
          <li>
            <a href={ORIGINAL_URL}>The older calculator’s source</a> <span className="text-ink-3">· public too, terms: see Who made what</span>
          </li>
          <li>
            <Link href="/privacy">Privacy</Link>
          </li>
        </ul>
      </Panel>
    </div>
  );
}
