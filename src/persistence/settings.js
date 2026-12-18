import { QUALITY_STEPS } from "../renderer/quality.js";

export const QUALITY_KEY = "warp-drive:quality:v1";

/**
 * Small user preferences kept in localStorage (or any Storage-like). Never throws.
 * @param {Pick<Storage, "getItem" | "setItem">} [storage]
 */
export function createSettings(storage = globalThis.localStorage) {
  return {
    /** @returns {number} saved render scale, or 1 */
    loadQuality() {
      try {
        const value = Number(storage.getItem(QUALITY_KEY));
        return QUALITY_STEPS.includes(value) ? value : 1;
      } catch {
        return 1;
      }
    },
    /** @param {number} scale */
    saveQuality(scale) {
      try {
        storage.setItem(QUALITY_KEY, String(scale));
      } catch {
        // ignore (private mode, quota)
      }
    },
  };
}
