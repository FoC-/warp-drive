/**
 * Create a trailing-edge debounced wrapper around `fn`.
 *
 * @template {(...args: any[]) => void} F
 * @param {F} fn Function to call after `delayMs` of quiet.
 * @param {number} delayMs Quiet period in milliseconds.
 * @returns {F & { cancel: () => void }} Debounced function with a `cancel()` method.
 */
export function debounce(fn, delayMs) {
  let timer = null;
  const debounced = (...args) => {
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      fn(...args);
    }, delayMs);
  };
  debounced.cancel = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  return debounced;
}
