/**
 * Small helpers for saving things the user made (photos, videos, pages, projects) as files.
 */

const pad = (n, width = 2) => String(n).padStart(width, "0");

/**
 * File name like `warp-drive-20260518-142301.png` (local time).
 * @param {string} extension without the dot, e.g. "png"
 * @param {Date} [date]
 * @param {string} [prefix]
 * @returns {string}
 */
export function timestampName(extension, date = new Date(), prefix = "warp-drive") {
  const day = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
  const time = `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
  return `${prefix}-${day}-${time}.${extension}`;
}

/**
 * Turn a project name into something safe to use as a file name (no slashes, no dots at the start).
 * @param {string} name
 * @param {string} [fallback]
 * @returns {string}
 */
export function safeFileName(name, fallback = "warp-drive") {
  const cleaned = String(name)
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
  return cleaned || fallback;
}

/**
 * Offer a blob as a download by clicking a temporary link. The object URL is released a little later
 * (some browsers start the download asynchronously).
 * @param {Blob} blob
 * @param {string} filename
 * @param {{ document?: Document, url?: Pick<typeof URL, "createObjectURL" | "revokeObjectURL">, revokeAfterMs?: number }} [options]
 */
export function downloadBlob(
  blob,
  filename,
  { document: doc = globalThis.document, url = URL, revokeAfterMs = 4000 } = {}
) {
  const href = url.createObjectURL(blob);
  const link = doc.createElement("a");
  link.href = href;
  link.download = filename;
  link.hidden = true;
  doc.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => url.revokeObjectURL(href), revokeAfterMs);
}
