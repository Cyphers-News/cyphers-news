import type { Metadata, Viewport } from "next";
import { CalcBoot } from "@/components/calculator/CalcBoot";
import { CALC_BODY } from "@/components/calculator/markup";
import { CalcTopBar, SpineArrow } from "@/components/CalcTopBar";
import { Spine } from "@/components/nav/Spine";
import { SocialPanel } from "@/components/SocialPanel";
import { CalcShareBridge } from "@/components/share/CalcShareBridge";
import { bebas, montserrat, robotoMono } from "./fonts";
import "./calc-topbar.css";

export const metadata: Metadata = {
  title: { absolute: "Cyphers" },
  description: "The Cyphers gematria calculator: every cypher, the phrase database, matches, charts and exports.",
};

/* the original page lays itself out at 520px and lets the phone scale it to fit: width alone, no initial scale (Next would add one) */
export const viewport: Viewport = { width: 520, initialScale: undefined };

/* the calculator's own stylesheets, then the few rules the platform adds; same order as its index.html */
const STYLESHEETS = ["/calc/styles.css", "/auth/auth.css", "/calc/master-decoder.css", "/calc/platform.css"];

/**
 * The homepage is the Cyphers calculator, whole: its markup is rendered here
 * as it stands, its scripts are loaded by CalcBoot in their original order,
 * and its menu row keeps the calculator's own tabs. The site's top bar waits
 * above the top edge and comes down, pushing the page down, when the pointer
 * rests there (CalcTopBar). An arrow beside the calculator's corner icons
 * (SpineArrow) pops the site's menu, the Spine, out from the left.
 */
export default function Home() {
  return (
    <>
      {STYLESHEETS.map((href) => (
        <link key={href} rel="stylesheet" href={href} precedence="calculator" />
      ))}
      <CalcTopBar className={`${montserrat.variable} ${robotoMono.variable}`} />
      <SpineArrow />
      <Spine variant="drawer" className={`${montserrat.variable} ${robotoMono.variable}`} />
      <SocialPanel fullLoads />
      <CalcShareBridge className={`${bebas.variable} ${montserrat.variable} ${robotoMono.variable}`} />
      <div id="calcRoot" dangerouslySetInnerHTML={{ __html: CALC_BODY }} />
      <CalcBoot />
    </>
  );
}
