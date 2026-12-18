/**
 * Frame clock for requestAnimationFrame timestamps. The first tick after creation/reset
 * returns 0 (there is no previous frame), and the result is never negative.
 */
export function createFrameClock() {
  /** @type {number | null} */
  let last = null;
  return {
    /** @param {number} now rAF timestamp in ms @returns {number} seconds since the previous tick */
    tick(now) {
      const dt = last === null ? 0 : Math.max(0, (now - last) / 1000);
      last = now;
      return dt;
    },
    /** Forget the previous frame (after a pause or a hidden tab). */
    reset() {
      last = null;
    },
  };
}

/**
 * Detects "frames are slow": every frame for `windowMs` took longer than `thresholdMs`.
 * Huge gaps (tab was hidden, debugger) are ignored.
 *
 * @param {{ thresholdMs?: number, windowMs?: number, ignoreAboveMs?: number }} [options]
 */
export function createSlowFrameWatch({ thresholdMs = 35, windowMs = 2000, ignoreAboveMs = 1000 } = {}) {
  /** @type {number | null} */
  let slowSince = null;
  return {
    /**
     * @param {number} frameMs duration of the last frame
     * @param {number} now timestamp in ms
     * @returns {boolean} true once frames have been slow for the whole window (then it re-arms)
     */
    tick(frameMs, now) {
      if (frameMs <= thresholdMs || frameMs > ignoreAboveMs) {
        slowSince = null;
        return false;
      }
      slowSince ??= now;
      if (now - slowSince < windowMs) return false;
      slowSince = null;
      return true;
    },
    reset() {
      slowSince = null;
    },
  };
}

/**
 * Counts consecutive rendered frames of the current program.
 * @param {number} required frames needed to call the program stable
 * @param {() => void} onStable called once per `reset()` when the count is reached
 */
export function createStableCounter(required, onStable) {
  let count = 0;
  let done = false;
  return {
    /** A new program started running. */
    reset() {
      count = 0;
      done = false;
    },
    /** One frame was drawn. */
    tick() {
      if (done) return;
      if (++count >= required) this.markStable();
    },
    /** Declare the program stable right away (e.g. it drew while the loop is paused). */
    markStable() {
      if (done) return;
      done = true;
      onStable();
    },
    get stable() {
      return done;
    },
  };
}
