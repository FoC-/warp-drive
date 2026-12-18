/**
 * Stand-in used when WebGL2 is not available. It has the same surface as `Renderer`, so the editor
 * and the Code panel keep working (blocks still turn into GLSL), but nothing is drawn.
 */
export class NullRenderer {
  /** @param {string} reason why there is no real renderer (shown to the user) */
  constructor(reason) {
    this.reason = reason;
  }
  /** @returns {boolean} false: nothing will be drawn */
  get supported() {
    return false;
  }
  get paused() {
    return true;
  }
  get stable() {
    return true;
  }
  get quality() {
    return 1;
  }
  setQuality() {}
  setAudioSource() {}
  setFragmentSource() {
    return { ok: true };
  }
  setMainImage() {
    return { ok: true };
  }
  /** @returns {Promise<null>} there is no picture to capture */
  captureFrame() {
    return Promise.resolve(null);
  }
  get canvas() {
    return null;
  }
  start() {}
  stop() {}
  pause() {}
  resume() {}
  dispose() {}
}
