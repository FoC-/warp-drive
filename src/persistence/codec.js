/**
 * Compact, URL-safe encoding of a workspace state: JSON -> deflate (CompressionStream)
 * -> base64url. Decoding is defensive: size limits apply before and after
 * decompression, so a corrupt or hostile link cannot hang or crash the page.
 */

/** Longest encoded string we will try to decode. */
export const MAX_ENCODED_LENGTH = 200_000;
/** Largest decompressed JSON we accept (bytes). */
export const MAX_DECODED_BYTES = 2_000_000;

const toBase64Url = (bytes) => {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

const fromBase64Url = (text) => {
  const padded = text.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
};

/** Run bytes through a (de)compression stream, optionally capping the output size. */
async function pipe(bytes, stream, maxBytes = Infinity) {
  const writer = stream.writable.getWriter();
  writer.write(bytes).catch(() => {});
  writer.close().catch(() => {});
  const reader = stream.readable.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > maxBytes) {
      reader.cancel().catch(() => {});
      throw new Error("Decoded data is too large");
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

/**
 * @param {object} state Serializable workspace state
 * @returns {Promise<string>} URL-safe text
 */
export async function encodeState(state) {
  const json = new TextEncoder().encode(JSON.stringify(state));
  return toBase64Url(await pipe(json, new CompressionStream("deflate-raw")));
}

/**
 * @param {string} text Output of `encodeState`
 * @returns {Promise<object>} The state
 * @throws {Error} If the text is too long, corrupt, too large when decompressed, or not JSON
 */
export async function decodeState(text) {
  if (typeof text !== "string" || text.length === 0) throw new Error("Nothing to decode");
  if (text.length > MAX_ENCODED_LENGTH) throw new Error("Shared data is too large");
  let bytes;
  try {
    bytes = fromBase64Url(text);
  } catch {
    throw new Error("Shared data is not valid");
  }
  let json;
  try {
    json = await pipe(bytes, new DecompressionStream("deflate-raw"), MAX_DECODED_BYTES);
  } catch (err) {
    throw new Error(err.message === "Decoded data is too large" ? err.message : "Shared data is corrupt", {
      cause: err,
    });
  }
  try {
    return JSON.parse(new TextDecoder().decode(json));
  } catch {
    throw new Error("Shared data is corrupt");
  }
}
