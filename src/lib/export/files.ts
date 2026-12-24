/* Saving and sharing a file made in the browser. */

/** A file name from words: lower case, hyphens, nothing a file system minds. */
export function fileSlug(words: string[], max = 80): string {
  const s = words
    .join(" ")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return (s.length > max ? s.slice(0, max).replace(/-[^-]*$/, "") : s) || "cyphers";
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Whether this device can hand a file of this type to its share sheet (phones, mostly). */
export function canShareFile(name: string, type: string): boolean {
  try {
    return typeof navigator !== "undefined" && typeof navigator.canShare === "function" && navigator.canShare({ files: [new File([], name, { type })] });
  } catch {
    return false;
  }
}

/** Opens the share sheet with the file; false when the person closed it or the device refused. */
export async function shareBlob(blob: Blob, name: string, title: string): Promise<boolean> {
  try {
    await navigator.share({ files: [new File([blob], name, { type: blob.type })], title });
    return true;
  } catch {
    return false;
  }
}

export function sizeLabel(bytes: number): string {
  return bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`;
}
