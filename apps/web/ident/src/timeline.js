// Timing shared by the picture and the sound, so every tick lands on the frame that causes it.
// Seconds throughout. The beats follow design-spec section 9.2.

export const DURATION = 7.8;
export const FPS = 30;
export const FRAMES = Math.round(DURATION * FPS);
export const WIDTH = 1920;
export const HEIGHT = 1080;
export const SAMPLE_RATE = 48000;

/** 0.0 to 0.8: the stage, and one fine cyan line (the common axis) switches on. */
export const SIGNAL = 0.12;

/** 0.8 to 2.6: seven rails arrive one after another, each with a small edge signal. */
export const ARRIVAL_FIRST = 1.3;
export const ARRIVAL_GAP = 0.2;
export const ARRIVAL_TRAVEL = 0.5;
/** Which plate of the stack (0 = bottom) arrives first, second and so on: centre outwards. */
export const ARRIVAL_ORDER = [3, 2, 4, 1, 5, 0, 6];
export const arrivalTime = (k) => ARRIVAL_FIRST + ARRIVAL_GAP * k;
/** The arrival slot of a stack plate. */
export const arrivalSlot = (plate) => ARRIVAL_ORDER.indexOf(plate);

/** 2.6 to 4.8: the rails register on the axis, bottom first, and a cyan trace climbs through them. */
export const REGISTER_START = 2.6;
export const REGISTER_STAGGER = 0.08;
export const REGISTER_LENGTH = 1.4;
export const TRACE_START = 3.95;
export const TRACE_END = 4.55;
/** When the climbing trace passes plate `plate` (0 = bottom, 6 = top). */
export const tracePass = (plate) => TRACE_START + ((TRACE_END - TRACE_START) * plate) / 6;

/** 4.8 to 6.2: one mechanical detent, and the active edge turns from cyan to lavender. */
export const DETENT = 4.95;
export const SHIFT_START = 4.95;
export const SHIFT_END = 5.55;

/** 6.2 to 7.8: the wordmark resolves and holds. */
export const WORDMARK = 6.2;
export const WORDMARK_IN = 0.75;

export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const span = (t, a, b) => clamp01((t - a) / (b - a));
export const smooth = (x) => {
  const v = clamp01(x);
  return v * v * (3 - 2 * v);
};
export const smoother = (x) => {
  const v = clamp01(x);
  return v * v * v * (v * (v * 6 - 15) + 10);
};
export const quartOut = (x) => 1 - Math.pow(1 - clamp01(x), 4);
export const expoOut = (x) => {
  const v = clamp01(x);
  return v === 1 ? 1 : 1 - Math.pow(2, -10 * v);
};
