/**
 * The maths behind the sound blocks. Pure functions on plain numbers: no microphone, no Web Audio, so it is
 * all unit-testable with fake data. The shader reads the result as `iAudio` (vec4): x = loudness, y = bass,
 * z = middle, w = treble, each 0..1.
 */

/** Frequency bands in Hz. @type {Record<"bass" | "mid" | "treble", [number, number]>} */
export const BANDS = { bass: [20, 250], mid: [250, 2000], treble: [2000, 8000] };

/**
 * How much each band is boosted before it is capped at 1: speech and music carry much less energy in the
 * high bands, so without this the treble block would almost never move.
 */
export const BAND_GAIN = { bass: 1.0, mid: 1.3, treble: 1.8 };

/** How quickly values rise (attack) and fall (release), as time constants in seconds. */
export const SMOOTHING = { attack: 0.04, release: 0.3 };

/** @typedef {{ level: number, bass: number, mid: number, treble: number }} Bands */

export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : Number.isFinite(x) ? x : 0);

/**
 * Which FFT bins cover a frequency range.
 * @param {number} sampleRate samples per second
 * @param {number} fftSize analyser window size (it has `fftSize / 2` bins)
 * @param {[number, number]} range Hz
 * @returns {[number, number]} first and last bin (inclusive), at least one bin wide
 */
export function binRange(sampleRate, fftSize, [lo, hi]) {
  const binHz = sampleRate / fftSize;
  const first = Math.max(0, Math.floor(lo / binHz));
  const last = Math.min(fftSize / 2 - 1, Math.max(first, Math.ceil(hi / binHz)));
  return [first, last];
}

/**
 * Average of a bin range, in 0..1.
 * @param {ArrayLike<number>} data analyser byte data (0..255)
 * @param {[number, number]} range first and last bin, inclusive
 */
export function averageBins(data, [first, last]) {
  let sum = 0;
  let count = 0;
  for (let i = first; i <= last && i < data.length; i++) {
    sum += data[i];
    count++;
  }
  return count ? sum / count / 255 : 0;
}

/**
 * Turn one frame of analyser data into bass / middle / treble / overall loudness.
 * @param {ArrayLike<number>} data frequency data as bytes (0..255), like `getByteFrequencyData` returns
 * @param {{ sampleRate: number, fftSize: number }} format
 * @returns {Bands} each 0..1
 */
export function bandLevels(data, { sampleRate, fftSize }) {
  const band = (name) => clamp01(averageBins(data, binRange(sampleRate, fftSize, BANDS[name])) * BAND_GAIN[name]);
  const bass = band("bass");
  const mid = band("mid");
  const treble = band("treble");
  return { level: clamp01(bass * 0.5 + mid * 0.35 + treble * 0.15), bass, mid, treble };
}

/**
 * Move `prev` toward `next`: quickly up, slowly down (so a drum hit snaps in and then fades).
 * @param {number} prev
 * @param {number} next
 * @param {number} dt seconds since the last call
 * @param {{ attack: number, release: number }} [tau]
 */
export function smooth(prev, next, dt, { attack, release } = SMOOTHING) {
  if (!(dt > 0)) return prev;
  const tau = next > prev ? attack : release;
  return prev + (next - prev) * (1 - Math.exp(-dt / tau));
}

/** @param {Bands} prev @param {Bands} next @param {number} dt @returns {Bands} */
export function smoothBands(prev, next, dt) {
  return {
    level: smooth(prev.level, next.level, dt),
    bass: smooth(prev.bass, next.bass, dt),
    mid: smooth(prev.mid, next.mid, dt),
    treble: smooth(prev.treble, next.treble, dt),
  };
}

/** The order of the `iAudio` channels. */
export const AUDIO_CHANNELS = ["level", "bass", "mid", "treble"];

/** @param {Bands} bands @returns {[number, number, number, number]} for `uniform4f` */
export const toVec4 = (bands) => /** @type {[number, number, number, number]} */ (AUDIO_CHANNELS.map((c) => bands[c]));

/**
 * A pretend song for when the microphone is off: a kick every half second (bass), a snare on every
 * second beat (middle) and a hi-hat between the kicks (treble). Same maths in the exported page.
 * @param {number} t seconds
 * @returns {Bands} each 0..1
 */
export function demoBeat(t) {
  const frac = (x) => x - Math.floor(x);
  const kick = Math.exp(-frac(t * 2) * 7);
  const snare = Math.exp(-frac(t + 0.5) * 6);
  const hat = Math.exp(-frac(t * 4 + 0.5) * 12);
  const bass = clamp01(0.08 + 0.92 * kick);
  const mid = clamp01(0.12 + 0.5 * snare + 0.12 * Math.sin(t * 1.7));
  const treble = clamp01(0.06 + 0.7 * hat);
  return { level: clamp01(bass * 0.5 + mid * 0.35 + treble * 0.15), bass, mid, treble };
}
