/**
 * Where every card stands in each arrangement: the leaning wall, the pile, the row and the stack.
 * World units: the viewport is 10 units high at z = 0. A card is 4 × 3 before scaling.
 */
import { Euler, Quaternion, Vector3 } from 'three';
import { clamp, lerp, smooth, wrap } from './math';

export const CARD_W = 4;
export const CARD_H = 3;

export interface Pose {
  p: Vector3;
  q: Quaternion;
  s: number;
}
export const pose = (): Pose => ({ p: new Vector3(), q: new Quaternion(), s: 1 });

const e = new Euler();
const set = (
  o: Pose,
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  rz: number,
  s: number,
) => {
  o.p.set(x, y, z);
  o.q.setFromEuler(e.set(rx, ry, rz));
  o.s = s;
  return o;
};

/** Size of the front card and where it sits; depends only on the shape of the window. */
export interface Frame {
  aspect: number;
  /** Front card scale. */
  s: number;
  /** Centre of the front card. */
  y: number;
  /** Phones and other upright windows. */
  tall: boolean;
}

export function frame(aspect: number): Frame {
  const tall = aspect < 0.85;
  const width = 10 * aspect;
  const s = Math.min(4.75 / CARD_H, (width * (tall ? 0.86 : 0.6)) / CARD_W);
  return { aspect, s, y: tall ? 1.05 : 0.42, tall };
}

/* ---------------------------------------------------------------- wall */

export const COLS = 9;
export const ROWS = 7;
const PX = CARD_W + 0.42;
const PY = CARD_H + 0.42;
const WALL_Q = new Quaternion()
  .setFromAxisAngle(new Vector3(1, 0, 0), -0.72)
  .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 0.36));

/** Which project a tile shows: neighbours always differ. */
export const tileWork = (col: number, row: number, count: number) => (col * 4 + row) % count;

export function wallPose(o: Pose, f: Frame, col: number, row: number, time: number): Pose {
  const s = f.tall ? 0.66 : 0.92;
  const dir = col % 2 ? 1 : -1;
  const span = ROWS * PY;
  const x = (col - (COLS - 1) / 2) * PX;
  const y = wrap((row + (col % 2) * 0.5) * PY + time * 0.16 * dir, span) - span / 2;
  o.p.set(x * s, y * s, 0).applyQuaternion(WALL_Q);
  o.p.x += f.tall ? 0 : 1.1;
  o.p.y += f.tall ? 1.6 : 0.9;
  o.p.z -= 1.5;
  o.q.copy(WALL_Q);
  o.s = s;
  return o;
}

/* ---------------------------------------------------------------- pile, row, stack */

const jitter = (i: number, k: number) => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return (v - Math.floor(v)) * 2 - 1;
};

export function pilePose(o: Pose, f: Frame, i: number): Pose {
  return set(
    o,
    jitter(i, 1) * 0.35,
    f.y + jitter(i, 2) * 0.22,
    -i * 0.13,
    -0.12,
    0,
    jitter(i, 3) * 0.2,
    f.s * 0.86,
  );
}

/** Side by side: the front card large, its neighbours smaller and standing on the same line. */
export function rowPose(o: Pose, f: Frame, d: number): Pose {
  const a = Math.abs(d);
  const near = smooth(a);
  const side = f.tall ? 0.8 : 0.72;
  const s = f.s * lerp(1, side, near);
  const gap = f.tall ? 0.28 : 0.42;
  const step1 = (CARD_W * f.s) / 2 + gap + (CARD_W * f.s * side) / 2;
  const stepN = CARD_W * f.s * side + gap;
  const x = Math.sign(d) * (a <= 1 ? step1 * a : step1 + (a - 1) * stepN);
  const y = f.y - ((f.s - s) * CARD_H) / 2;
  // Between two projects both cards swing, like pages of a stiff book.
  const swing = Math.sin(Math.PI * clamp(a)) * 0.55;
  return set(o, x, y, -near * 0.5 - swing * 0.9, 0, -Math.sign(d) * (near * 0.2 + swing), 0, s);
}

/** A deck: the next cards wait behind, the ones already seen are thrown towards you. */
export function stackPose(o: Pose, f: Frame, d: number, i: number): Pose {
  if (d >= 0) {
    const k = Math.min(d, 6);
    const lean = smooth(k);
    return set(
      o,
      jitter(i, 5) * 0.12 * lean,
      f.y - 0.25 + k * (f.tall ? 0.3 : 0.36),
      -k * 0.85,
      -0.05 * lean,
      0,
      jitter(i, 4) * 0.035 * lean,
      f.s * 0.94 * (d > 5 ? clamp(6 - d) : 1),
    );
  }
  const t = clamp(-d);
  return set(
    o,
    jitter(i, 6) * 2.2 * t,
    f.y - 0.25 - 9.5 * t * t - 0.6 * t,
    4.2 * t,
    -0.95 * t,
    0,
    jitter(i, 7) * 0.5 * t,
    f.s * 0.94,
  );
}

export function mix(o: Pose, a: Pose, b: Pose, t: number): Pose {
  o.p.lerpVectors(a.p, b.p, t);
  o.q.slerpQuaternions(a.q, b.q, t);
  o.s = lerp(a.s, b.s, t);
  return o;
}
