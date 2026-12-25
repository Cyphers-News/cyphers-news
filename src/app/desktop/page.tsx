import type { Metadata } from "next";
import Image from "next/image";
import { bebas, montserrat, robotoMono } from "../fonts";
import { FeaturePreview } from "./FeaturePreview";
import { Downloads } from "./Downloads";
import { Setup } from "./Setup";
import s from "./desktop.module.css";

export const metadata: Metadata = { title: "Desktop", description: "Install Cyphers on your Mac or Windows desktop." };

// Capture the one-use browser event even if installation becomes available before hydration.
const capture = `window.addEventListener('beforeinstallprompt',function(e){
  e.preventDefault();delete window.cyphersInstalled;window.cyphersInstall=e;window.dispatchEvent(new Event('cyphers:install'));
});window.addEventListener('appinstalled',function(){
  delete window.cyphersInstall;window.cyphersInstalled=true;window.dispatchEvent(new Event('cyphers:install'));
});`;

export default function Desktop() {
  const preview = process.env.NODE_ENV === "development" && process.env.DESKTOP_LOCAL_PREVIEW === "1";
  const links = {
    mac: preview ? "/desktop/preview/mac" : process.env.DESKTOP_MAC_RELEASE === "0.1.7" ? "/downloads/0.1.7/Cyphers-Desktop-Mac.dmg" : null,
    windows: preview ? "/desktop/preview/windows" : process.env.DESKTOP_WINDOWS_RELEASE === "0.1.7" ? "/downloads/0.1.7/Cyphers-Desktop-Windows-x64-Setup.exe" : null,
  };
  const native = Boolean(links.mac || links.windows);
  return (
    <main className={`${s.page} ${bebas.variable} ${montserrat.variable} ${robotoMono.variable}`}>
      <script dangerouslySetInnerHTML={{ __html: capture }} />
      <header>
        <Image src="/cyphers-logo.png" width={132} height={63} alt="Cyphers" unoptimized />
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- boot the standalone calculator with a full page load */}
        <a href="/">Open calculator ↗</a>
      </header>
      <section>
        <div>
          <small>{native ? "Desktop beta · v0.1.7" : "Browser app · Mac & Windows"}</small>
          <h1>Cyphers<br /><em>Desktop</em></h1>
          {native ? <>
          <p>Keep the calculator open and jump straight to the Log, Sync or the Index with a keyboard shortcut.</p>
          <Downloads links={links} preview={preview} />
          <details className={s.browser}><summary>Install the browser version instead</summary><Setup /></details>
          </> : <>
            <p>Open Cyphers in its own window. Decode phrases, look numbers up in the Index and join other members in the Log and Sync.</p>
            <div className={s.browser}><Setup /></div>
            <div className={s.spec}>Native Mac and Windows installers are in private testing.</div>
          </>}
        </div>
        <FeaturePreview />
      </section>
      <footer>{native ? "Shortcuts · Hold ⌘ on Mac or Ctrl on Windows" : "Cyphers · Desktop web app"} <span>Internet connection required</span></footer>
    </main>
  );
}
