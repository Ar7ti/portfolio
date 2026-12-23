/**
 * Where every card stands in each arrangement: the leaning wall, the pile, the row and the stack.
 * World units: the viewport is 10 units high at z = 0. A card is 4 × 3 before scaling.
 */
import { Euler, Quaternion, Vector3 } from 'three';
import { clamp, easeInOut, lerp, ring, smooth, wrap } from './math';

export const CARD_W = 4;
export const CARD_H = 3;
/** Thickness of a card. */
export const CARD_D = 0.085;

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

/** Tallest window the layout grows with: on a big screen the group stays this tall, in the middle. */
export const GROUP_H = 960;

/** Sizes that depend only on the window. Row, pile and stack are laid out in units of the group. */
export interface Frame {
  aspect: number;
  /** Size of the group next to the window: 1 on a laptop, less on a big screen. */
  k: number;
  /** Front card scale, in group units. */
  s: number;
  /** Centre of the front card, in group units. */
  y: number;
  /** Card scale on the wall. */
  wall: number;
  /** Phones and other upright windows. */
  tall: boolean;
}

export function frame(width: number, height: number): Frame {
  const aspect = width / height;
  const tall = aspect < 0.85;
  const k = Math.min(1, GROUP_H / height);
  const s = Math.min(4.5 / CARD_H, (((10 * aspect) / k) * (tall ? 0.86 : 0.6)) / CARD_W);
  // About 330 px wide on any computer screen.
  const wall = tall ? 0.66 : clamp(330 / ((height / 10) * CARD_W), 0.5, 0.92);
  return { aspect, k, s, y: tall ? 1.25 : 0.42, wall, tall };
}

/** What is on screen right now; the scroll decides all of it. */
export interface Moment {
  time: number;
  /** 0 wall, 1 pile. */
  gather: number;
  /** 0 pile, 1 row or stack. */
  spread: number;
  /** 0 row, 1 stack. */
  stack: number;
  /** The project in front (between two while leafing). */
  shown: number;
  count: number;
}

/* ---------------------------------------------------------------- wall and pile */

export const COLS = 15;
export const ROWS = 11;
const PX = CARD_W + 0.42;
const PY = CARD_H + 0.42;
const TILT = -0.72;
const TURN = 0.36;
const PILE_TILT = -0.12;
const LAYER = 0.15;
const Z = new Vector3(0, 0, 1);
const X = new Vector3(1, 0, 0);

/** Which project a tile shows: neighbours always differ. */
export const tileWork = (col: number, row: number, count: number) => (col * 4 + row) % count;

const jitter = (i: number, k: number) => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return (v - Math.floor(v)) * 2 - 1;
};

/** Place in the pile: the cards that will stand next to the front one lie right under it. */
const under = (m: Moment, i: number) => {
  if (m.stack > 0.5) return Math.max(i - m.shown, 0);
  const d = ring(i - m.shown, m.count);
  return d > 0 ? Math.max(2 * d - 1, d) : -2 * d;
};

/** When a tile sets off: the wall gathers from left to right. */
export function delayOf(f: Frame, col: number, row: number): number {
  const x = (col - (COLS - 1) / 2) * PX * f.wall;
  const y = (row - (ROWS - 1) / 2) * PY * f.wall;
  return clamp((x * Math.cos(TURN) - y * Math.sin(TURN) + 14) / 28) * 0.3;
}

const tiltQ = new Quaternion();
const turnQ = new Quaternion();

/**
 * From the wall to the pile. The whole deck tilts as one, so all cards stay parallel, and each card
 * keeps a layer of its own: they slide over each other and never cut through.
 * `i` is the project of a card that stays, or -1 for a copy, which sinks behind all the others.
 */
export function gatherPose(
  o: Pose,
  f: Frame,
  m: Moment,
  col: number,
  row: number,
  delay: number,
  i: number,
): Pose {
  const g = easeInOut(m.gather);
  const own = easeInOut(clamp(m.gather * 1.35 - delay));
  const dir = col % 2 ? 1 : -1;
  const span = ROWS * PY;
  const wx = (col - (COLS - 1) / 2) * PX * f.wall;
  const wy = (wrap((row + (col % 2) * 0.5) * PY + m.time * 0.16 * dir, span) - span / 2) * f.wall;
  let x = wx * Math.cos(TURN) - wy * Math.sin(TURN);
  let y = wx * Math.sin(TURN) + wy * Math.cos(TURN);
  let turn = TURN;
  let z: number;
  o.s = f.wall;
  if (i < 0) {
    z = -own * 15;
    o.s *= 1 - own;
  } else {
    x = lerp(x, jitter(i, 1) * 0.35 * f.k, own);
    y = lerp(y, jitter(i, 2) * 0.22 * f.k, own);
    turn = lerp(TURN, jitter(i, 3) * 0.16, own);
    o.s = lerp(f.wall, f.s * 0.86 * f.k, own);
    const layer =
      LAYER * smooth(m.gather * 10) +
      0.12 * Math.sin(Math.PI * g) +
      0.16 * Math.sin(Math.PI * easeInOut(m.spread));
    // The top of the pile ends at the depth of the front card.
    z = (m.count - under(m, i)) * layer * f.k - m.count * layer * f.k * g;
  }
  tiltQ.setFromAxisAngle(X, lerp(TILT, PILE_TILT, g));
  o.q.copy(tiltQ).multiply(turnQ.setFromAxisAngle(Z, turn));
  o.p.set(x, y, z).applyQuaternion(tiltQ);
  o.p.x += lerp(f.tall ? 0 : 1.1, 0, g);
  o.p.y += lerp(f.tall ? 1.6 : 0.9, f.y * f.k, g);
  o.p.z += lerp(-1.5, 0, g);
  return o;
}

/* ---------------------------------------------------------------- row and stack */

/** Side by side: the front card large, its neighbours smaller and standing on the same line. */
export function rowPose(o: Pose, f: Frame, d: number): Pose {
  const a = Math.abs(d);
  const near = smooth(a);
  const side = f.tall ? 0.8 : 0.72;
  // Two neighbours on each side are enough; the rest wait out of sight.
  const s = f.s * lerp(1, side, near) * (1 - 0.22 * smooth(a - 1)) * (1 - smooth((a - 2) * 1.4));
  const gap = f.tall ? 0.28 : 0.42;
  const step1 = (CARD_W * f.s) / 2 + gap + (CARD_W * f.s * side) / 2;
  const stepN = CARD_W * f.s * side * 0.9 + gap;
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
    // Below the window by now: it is put away.
    t < 1 ? f.s * 0.94 : 0,
  );
}

export function mix(o: Pose, a: Pose, b: Pose, t: number): Pose {
  o.p.lerpVectors(a.p, b.p, t);
  o.q.slerpQuaternions(a.q, b.q, t);
  o.s = lerp(a.s, b.s, t);
  return o;
}

const row = pose();
const stack = pose();

/** A project's card at any moment: wall, pile, row or stack, and everything between. */
export function cardPose(
  o: Pose,
  f: Frame,
  m: Moment,
  col: number,
  line: number,
  delay: number,
  i: number,
): Pose {
  gatherPose(o, f, m, col, line, delay, i);
  if (m.spread <= 0) return o;
  rowPose(row, f, ring(i - m.shown, m.count));
  stackPose(stack, f, i - m.shown, i);
  // A card that has no place in the stack shrinks where it stands instead of flying through others.
  if (stack.s === 0 && m.spread > 0.98) {
    stack.p.copy(row.p);
    stack.q.copy(row.q);
  }
  mix(row, row, stack, smooth(m.stack));
  row.p.multiplyScalar(f.k);
  row.s *= f.k;
  const out = easeInOut(m.spread);
  o.p.lerp(row.p, out);
  o.s = lerp(o.s, row.s, out);
  // First the cards slide apart, then they turn towards you.
  o.q.slerp(row.q, smooth(out * 2 - 1));
  return o;
}
