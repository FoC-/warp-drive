/**
 * Small status strip showing compile state and short messages.
 * @param {HTMLElement} element
 * @returns {{ setOk: (message?: string) => void, setError: (message: string) => void, setInfo: (message: string) => void }}
 */
export function createStatusBar(element) {
  const set = (state, text) => {
    element.dataset.state = state;
    element.textContent = text;
  };
  return {
    setOk: (message = "Shader compiled OK") => set("ok", message),
    setError: (message) => set("error", message),
    /** Neutral message (e.g. "Link copied"). */
    setInfo: (message) => set("info", message),
  };
}
