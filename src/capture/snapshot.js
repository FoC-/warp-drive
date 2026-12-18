import { downloadBlob, timestampName } from "./download.js";

/**
 * Save the current picture as a PNG file. The picture has the size of the drawing buffer (so a lower
 * Quality setting gives a smaller photo).
 *
 * @param {{ captureFrame: () => Promise<Blob | null> }} renderer
 * @param {{ download?: (blob: Blob, filename: string) => void, now?: () => Date }} [options]
 * @returns {Promise<{ ok: true, filename: string } | { ok: false, error: string }>} never throws
 */
export async function takePhoto(renderer, { download = downloadBlob, now = () => new Date() } = {}) {
  let blob;
  try {
    blob = await renderer.captureFrame();
  } catch (err) {
    console.warn("Photo failed:", err);
    blob = null;
  }
  if (!blob || blob.size === 0) {
    return { ok: false, error: "The photo didn't work: there is no picture to save yet." };
  }
  const filename = timestampName("png", now());
  try {
    download(blob, filename);
  } catch (err) {
    console.warn("Download failed:", err);
    return { ok: false, error: "Your browser wouldn't save the photo." };
  }
  return { ok: true, filename };
}
