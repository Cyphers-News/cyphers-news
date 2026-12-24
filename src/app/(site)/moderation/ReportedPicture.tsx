"use client";

import { useState } from "react";
import { miniBtn } from "@/components/form-styles";
import { gifFile, splitGif } from "@/lib/community/gifs";
import { ANOTHER_VERSION } from "./snapshot";

/** The video on a reported update, through a link made for the admin looking. One reported as involving a minor waits for a press. */
export function ReportedVideo({ src, minor = false }: { src: string | null; minor?: boolean }) {
  const [show, setShow] = useState(!minor);
  const [stuck, setStuck] = useState(false);
  // every refresh of the page makes a new link: keep the first, or a video being watched starts again
  const [first] = useState(src);
  const link = first ?? src;
  return (
    <div className="relative rounded-tile border border-line-soft overflow-hidden bg-page-base min-h-[120px] grid place-items-center">
      {!link ? (
        <span className="text-tiny text-ink-4">Video not available</span>
      ) : show ? (
        <video controls playsInline preload="none" src={link} onError={() => setStuck(true)} onLoadedMetadata={() => setStuck(false)} aria-label="The reported video" className="block w-full max-h-[320px] bg-black" />
      ) : (
        <button type="button" onClick={() => setShow(true)} className={miniBtn}>
          Reported as involving a minor. Show anyway
        </button>
      )}
      {stuck && (
        <p role="alert" className="m-0 p-2 text-tiny text-danger-text">
          The video did not play. Reload the page, or open it in another browser.
        </p>
      )}
    </div>
  );
}

/** The picture on a reported comment or message. One reported as involving a minor waits for a press, as in the picture queue. */
export function ReportedPicture({ src, minor = false }: { src: string | null; minor?: boolean }) {
  const [show, setShow] = useState(!minor);
  const [gone, setGone] = useState(false);
  return (
    <div className="relative rounded-tile border border-line-soft overflow-hidden bg-page-base min-h-[120px] grid place-items-center">
      {!src || gone ? (
        <span className="text-tiny text-ink-4">Picture not available</span>
      ) : show ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="The reported picture" referrerPolicy="no-referrer" onError={() => setGone(true)} className="max-h-[260px] w-auto max-w-full" />
      ) : (
        <button type="button" onClick={() => setShow(true)} className={miniBtn}>
          Reported as involving a minor. Show anyway
        </button>
      )}
    </div>
  );
}

/** The words reported, as they were kept: every version of them, each with the GIF it ended in, which in the words alone is only a row of signs. Under a comment on a film the database has written which film. */
export function ReportedWords({ words, minor = false }: { words: string; minor?: boolean }) {
  const versions = words.split(ANOTHER_VERSION).map((version) => {
    const film = /\n\[film\] .*$/.exec(version)?.[0] ?? "";
    const said = splitGif(version.slice(0, version.length - film.length));
    return { words: (said.words + film).trim(), gif: said.gif };
  });
  const said = versions.map((v) => v.words).filter(Boolean).join(ANOTHER_VERSION);
  const gifs = new Set(versions.flatMap((v) => (v.gif ? [gifFile(v.gif)] : [])));
  return (
    <>
      {said && <p className="m-0 whitespace-pre-wrap break-words border border-line-soft bg-menu-2 p-2 text-ink-1">{said}</p>}
      {[...gifs].map((src) => (
        <ReportedPicture key={src} src={src} minor={minor} />
      ))}
    </>
  );
}
