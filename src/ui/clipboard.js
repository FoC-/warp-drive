/**
 * Copy text to the clipboard; falls back to a hidden textarea + execCommand
 * where the async Clipboard API is unavailable or denied.
 * @param {string} text
 * @returns {Promise<boolean>} true on success
 */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}
