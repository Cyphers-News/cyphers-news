import type { UploadKind } from "./sanitize";

/** The picture is waiting for a moderator: not an error, but nothing to show yet. */
export class PictureHeld extends Error {}

/**
 * Send a picture to the server's upload route, which checks, cleans and
 * moderates it before storing it. Resolves to its public address and
 * storage path; rejects with a message fit to show the member.
 */
export async function uploadPicture(kind: UploadKind, file: Blob): Promise<{ url: string; path: string }> {
  const form = new FormData();
  form.set("kind", kind);
  form.set("file", file, "picture");
  let res: Response;
  try {
    res = await fetch("/api/upload/image", { method: "POST", body: form, credentials: "same-origin" });
  } catch {
    throw new Error("The picture could not be sent. Check your connection and try again.");
  }
  const body = (await res.json().catch(() => ({}))) as { url?: string; path?: string; error?: string; held?: string };
  if (res.status === 202 && body.held) throw new PictureHeld(body.held);
  if (!res.ok || !body.url || !body.path) throw new Error(body.error || "The picture could not be saved.");
  return { url: body.url, path: body.path };
}
