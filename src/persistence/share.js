import { decodeState, encodeState } from "./codec.js";
import { isWorkspaceState } from "./validate.js";

const PREFIX = "#s=";

/**
 * @param {string} baseUrl Page URL without hash (e.g. `location.origin + location.pathname`)
 * @param {object} state
 * @returns {Promise<string>} Shareable URL carrying the workspace in the hash
 */
export async function buildShareUrl(baseUrl, state) {
  return `${baseUrl}${PREFIX}${await encodeState(state)}`;
}

/**
 * Read a shared workspace from a URL hash.
 * @param {string} hash `location.hash`
 * @returns {Promise<null | { ok: true, state: object } | { ok: false, error: string }>}
 *   null when the hash is not a share link.
 */
export async function readShareHash(hash) {
  if (!hash.startsWith(PREFIX)) return null;
  try {
    const state = await decodeState(hash.slice(PREFIX.length));
    return isWorkspaceState(state)
      ? { ok: true, state }
      : { ok: false, error: "Shared link does not contain a workspace" };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}
