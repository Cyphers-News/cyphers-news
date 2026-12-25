import { Suspense, type ReactNode } from "react";
import { Atmosphere } from "@/components/Atmosphere";
import { CodeRain } from "@/components/CodeRain";
import { MemberRuntime } from "@/components/community/MemberRuntime";
import { PhoneTabs } from "@/components/nav/PhoneTabs";
import { NotSetUp } from "@/components/NotSetUp";
import { Spine } from "@/components/nav/Spine";
import { SocialPanel } from "@/components/SocialPanel";
import { TopBar } from "@/components/TopBar";
import { TopBarAccount } from "@/components/TopBarAccount";
import { bebas, montserrat, robotoMono } from "../fonts";
import "../globals.css";

/** Every page but the calculator: the light under the rain, the rain, the Spine down the left (the five tabs on a phone), the bar along the top, the page. */
export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <div className={`${bebas.variable} ${montserrat.variable} ${robotoMono.variable} site min-h-dvh flex flex-col`}>
      <Atmosphere />
      <CodeRain />
      <MemberRuntime />
      {/* the chrome: left out when the page is open in the panel over the calculator (html.inPanel, globals.css) */}
      <div data-site-chrome className="contents">
        <Spine variant="rail" />
        <PhoneTabs />
        <SocialPanel />
        <TopBar
          account={
            <Suspense fallback={<span className="inline-block w-12 h-12" aria-hidden="true" />}>
              <TopBarAccount />
            </Suspense>
          }
        />
      </div>
      {/* on a phone nothing that swings in from the side may make the page wider than the screen */}
      <main className="flex-1 min-w-0 max-desk:overflow-x-clip px-3 pt-4 pb-6 desk:px-8 desk:pt-6">
        <NotSetUp />
        {children}
      </main>
    </div>
  );
}
