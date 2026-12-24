"use client";

import { useCallback, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { photoLinks, photosFor, type MessagePhoto } from "@/lib/uploads/chat-photos";
import s from "./message.module.css";

/** The photos on a conversation's messages, by message id, and the links they were first shown with. `takesPhotos` is false on a database from before them. */
export function usePhotos(where: "messages" | "lodge") {
  const [photos, setPhotos] = useState<Record<string, MessagePhoto>>({});
  const [links, setLinks] = useState<Record<string, string>>({});
  const [takesPhotos, setTakes] = useState(true);
  const known = useRef<Set<string> | null>(null);

  /**
   * Look up the messages not seen before. Resolves once their photos' shapes
   * are known, so a page can hold a new message until its photo's place is
   * kept for it; the links follow. A look-up that failed is made again with
   * the next page of messages, and the words "📷 Photo" stand in until then.
   */
  const load = useCallback(
    async (ids: string[]) => {
      const seen = known.current;
      const fresh = seen ? ids.filter((id) => !seen.has(id)) : ids;
      if (seen && !fresh.length) return;
      const found = await photosFor(where, fresh).catch(() => undefined);
      if (found === undefined) return;
      known.current = new Set([...(known.current ?? []), ...fresh]);
      setTakes(found !== null);
      if (!found) return;
      const paths = Object.values(found).map((p) => p.path);
      if (!paths.length) return;
      setPhotos((had) => ({ ...had, ...found }));
      void photoLinks(paths)
        .catch(() => ({}))
        .then((got) => setLinks((had) => ({ ...had, ...Object.fromEntries(paths.map((p) => [p, ""])), ...got })));
    },
    [where],
  );

  return { photos, links, takesPhotos, loadPhotos: load };
}

/** The largest a photo stands in a conversation, and the least there is to press. */
const WIDE = 320, HIGH = 380, LEAST = 96;

/** Its own shape at a size that suits a conversation: a very long or very tall one is cut in the message and whole when pressed. */
function place({ width, height }: MessagePhoto): CSSProperties {
  const shape = width && height ? Math.max(0.5, Math.min(width / height, 2.6)) : 4 / 3;
  return { width: Math.round(Math.max(LEAST, Math.min(WIDE, HIGH * shape, width ?? WIDE))), aspectRatio: shape };
}

/**
 * A photo in a message, pressed to see it large. `link` is undefined while it
 * is being asked for and "" when there was none to be had. A link lasts an
 * hour, so a picture that does not load asks for a new one, once by itself
 * and then when pressed.
 */
export function ChatPhoto({ photo, link, name }: { photo: MessagePhoto; link: string | undefined; name: string }) {
  const [renewed, setRenewed] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [asking, setAsking] = useState(false);
  const [large, setLarge] = useState(false);
  const url = renewed ?? link;
  const lost = !asking && (url === "" || tries > 1);
  const alt = `Photo from ${name}`;

  const again = async () => {
    setAsking(true);
    const got = await photoLinks([photo.path], true).catch(() => ({}) as Record<string, string>);
    setRenewed(got[photo.path] ?? "");
    setAsking(false);
  };
  const failed = () => {
    setTries((n) => n + 1);
    if (tries < 1) void again();
  };

  if (lost)
    return (
      <button
        type="button"
        className={`${s.photo} ${s.lost}`}
        style={place(photo)}
        onClick={() => {
          setTries(1);
          void again();
        }}
      >
        The photo did not load. Press to try again.
      </button>
    );
  return (
    <>
      <button type="button" className={s.photo} style={place(photo)} aria-label={`${alt}. See it large`} disabled={!url} onClick={() => setLarge(true)}>
        {/* eslint-disable-next-line @next/next/no-img-element -- a private photo: its link works for an hour, so there is nothing for the image optimiser to keep */}
        {url && !asking && <img src={url} alt={alt} loading="lazy" decoding="async" onLoad={() => setTries(0)} onError={failed} />}
      </button>
      {large && url && <Large photo={photo} url={url} alt={alt} onError={failed} onClose={() => setLarge(false)} />}
    </>
  );
}

function Large({ photo, url, alt, onError, onClose }: { photo: MessagePhoto; url: string; alt: string; onError: () => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  // closed before it leaves the page, so the focus goes back to the photo that was pressed
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className={s.large}
      aria-label={alt}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (!(e.target instanceof HTMLImageElement)) onClose();
      }}
    >
      <figure>
        <figcaption>
          <span>{alt}</span>
          <button type="button" className={s.close} aria-label="Close" onClick={onClose}>
            ×
          </button>
        </figcaption>
        {/* eslint-disable-next-line @next/next/no-img-element -- see ChatPhoto */}
        <img src={url} alt={alt} width={photo.width ?? undefined} height={photo.height ?? undefined} style={{ width: "auto", height: "auto" }} onError={onError} />
      </figure>
    </dialog>
  );
}
