/** Small pure helpers shared by the stage and the object viewer. No DOM, no three.js. */
export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
};
export const easeInOut = (t: number) => {
  const x = clamp(t);
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
};
/** Frame-rate independent approach: the same feel at 60 and 144 Hz. */
export const damp = (a: number, b: number, rate: number, dt: number) =>
  lerp(a, b, 1 - Math.exp(-rate * dt));
export const wrap = (v: number, size: number) => ((v % size) + size) % size;

/** Lets the browser breathe between two heavy steps, so starting the 3D never blocks a tap. */
export const breathe = () =>
  new Promise<void>((done) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => done();
    port2.postMessage(0);
  });

/** Signed distance on a ring of `n`: the last item is one step before the first. */
export const ring = (d: number, n: number) => wrap(d + n / 2, n) - n / 2;

/** Rests near whole numbers, moves fast between them: a scroll that settles on a project by itself. */
export function settle(x: number, power = 2.6): number {
  const i = Math.round(x);
  const d = x - i;
  return i + Math.sign(d) * 0.5 * (2 * Math.abs(d)) ** power;
}

export interface Track {
  /** Scroll distance (px) from the wall to the pile. */
  gather: number;
  /** Scroll position where the pile starts to spread, and how long it takes. */
  spreadFrom: number;
  spread: number;
  /** Scroll position of the first project, and the distance between two projects. */
  start: number;
  step: number;
  /** Total scroll distance of the stage. */
  length: number;
}

export function makeTrack(viewport: number, count: number): Track {
  // A big screen doesn't need a longer scroll.
  const base = Math.min(viewport, 900);
  const step = Math.max(380, base * 0.56);
  const start = base * 1.7;
  return {
    gather: base * 1.05,
    spreadFrom: base,
    spread: base * 0.6,
    start,
    step,
    length: start + step * (count - 1) + base * 0.3,
  };
}

export const indexAt = (t: Track, scroll: number, count: number) =>
  clamp((scroll - t.start) / t.step, 0, count - 1);
export const scrollFor = (t: Track, index: number) => t.start + t.step * index;
