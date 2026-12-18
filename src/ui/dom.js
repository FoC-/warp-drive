/**
 * Add an event listener and return a function that removes it.
 * @param {EventTarget} target
 * @param {string} type
 * @param {EventListener} handler
 * @returns {() => void}
 */
export function listen(target, type, handler) {
  target.addEventListener(type, handler);
  return () => target.removeEventListener(type, handler);
}
