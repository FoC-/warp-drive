/**
 * Shadertoy-style iMouse state. Pure logic, independent of the DOM.
 *
 * Semantics (matching shadertoy.com):
 *  - xy: current pointer position while the button is held (last position afterwards)
 *  - z:  x of the click position; positive while the button is down, negated on release
 *  - w:  y of the click position; kept positive while held and negated on release
 *        (simplification: real Shadertoy only keeps w positive on the click frame)
 * Coordinates are in canvas pixels with the origin at the bottom-left.
 */

/** @returns {{ x: number, y: number, z: number, w: number }} */
export function createMouseState() {
  return { x: 0, y: 0, z: 0, w: 0 };
}

/** Button pressed at (x, y). */
export function mouseDown(state, x, y) {
  state.x = x;
  state.y = y;
  state.z = Math.abs(x) || 1e-6; // keep sign test (>0) valid even at x == 0
  state.w = Math.abs(y) || 1e-6;
}

/** Pointer moved; only tracked while the button is held. */
export function mouseMove(state, x, y) {
  if (state.z > 0) {
    state.x = x;
    state.y = y;
  }
}

/** Button released: negate click position to signal "not held". */
export function mouseUp(state) {
  state.z = -Math.abs(state.z);
  state.w = -Math.abs(state.w);
}

/**
 * Convert CSS-pixel pointer coordinates to canvas pixel coordinates (y up).
 * @param {number} clientX
 * @param {number} clientY
 * @param {{ left: number, top: number, width: number, height: number }} rect Element bounding rect (CSS px)
 * @param {{ width: number, height: number }} canvasSize Drawing-buffer size (device px)
 * @returns {{ x: number, y: number }}
 */
export function toCanvasCoords(clientX, clientY, rect, canvasSize) {
  const sx = rect.width ? canvasSize.width / rect.width : 1;
  const sy = rect.height ? canvasSize.height / rect.height : 1;
  return {
    x: (clientX - rect.left) * sx,
    y: canvasSize.height - (clientY - rect.top) * sy,
  };
}
