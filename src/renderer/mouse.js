/**
 * Shadertoy-style iMouse state. Pure logic, independent of the DOM.
 *
 * Semantics follow shadertoy.com, except that the position also follows the pointer
 * while no button is held (so "move the mouse" toys work without clicking):
 *  - xy: current pointer position (last known position once the pointer has left)
 *  - z:  x of the click position; positive while the button is down, negated on release
 *  - w:  y of the click position; kept positive while held and negated on release
 *        (simplification: real Shadertoy only keeps w positive on the click frame)
 * Coordinates are in canvas pixels with the origin at the bottom-left.
 */

/** @returns {{ x: number, y: number, z: number, w: number }} */
export function createMouseState() {
  return { x: 0, y: 0, z: 0, w: 0, touched: false };
}

/**
 * Until the pointer has been seen, park the mouse in the middle of the canvas
 * (so mouse toys look sensible before anyone touches them).
 */
export function centreUntouched(state, width, height) {
  if (state.touched) return;
  state.x = width / 2;
  state.y = height / 2;
}

/** Button pressed at (x, y). */
export function mouseDown(state, x, y) {
  state.touched = true;
  state.x = x;
  state.y = y;
  state.z = Math.abs(x) || 1e-6; // keep sign test (>0) valid even at x == 0
  state.w = Math.abs(y) || 1e-6;
}

/** Pointer moved (with or without the button held). */
export function mouseMove(state, x, y) {
  state.touched = true;
  state.x = x;
  state.y = y;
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

/**
 * Feeds pointer events into a mouse state, handling multi-touch and cancelled touches:
 * only the primary pointer counts, and only the pointer that pressed can release.
 * @param {ReturnType<typeof createMouseState>} state
 * @returns {{ handle: (type: string, e: { pointerId: number, isPrimary: boolean }, x: number, y: number) => boolean }}
 */
export function createPointerTracker(state) {
  /** @type {number | null} id of the pointer that is holding the button down */
  let pressedBy = null;
  return {
    /**
     * @param {"pointerdown" | "pointermove" | "pointerup" | "pointercancel"} type
     * @param {{ pointerId: number, isPrimary: boolean }} e
     * @param {number} x canvas x
     * @param {number} y canvas y
     * @returns {boolean} true if the state changed (a repaint may be needed)
     */
    handle(type, e, x, y) {
      if (!e.isPrimary) return false;
      switch (type) {
        case "pointerdown":
          pressedBy = e.pointerId;
          mouseDown(state, x, y);
          return true;
        case "pointermove":
          mouseMove(state, x, y);
          return true;
        case "pointerup":
        case "pointercancel":
          // A cancelled or stray release must not re-trigger or flicker the pressed state.
          if (pressedBy !== e.pointerId) return false;
          pressedBy = null;
          mouseUp(state);
          return true;
        default:
          return false;
      }
    },
  };
}
