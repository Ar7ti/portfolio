import { expect, test } from '@playwright/test';
import { Vector3 } from 'three';
import {
  CARD_D,
  CARD_H,
  CARD_W,
  cardPose,
  COLS,
  delayOf,
  frame,
  pose,
  ROWS,
  tileWork,
  type Moment,
  type Pose,
} from '../src/scripts/stage/poses';

// Cards are solid plates. Whatever the scroll does, no two of them may cut through each other.
const COUNT = 10;

/** How deep two boxes sit in each other (separating axis test); 0 when they are apart. */
function depth(a: Pose, b: Pose): number {
  if (a.s < 0.02 || b.s < 0.02) return 0;
  const axes = (o: Pose) =>
    [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)].map((v) =>
      v.applyQuaternion(o.q),
    );
  const half = (o: Pose) => [(CARD_W / 2) * o.s, (CARD_H / 2) * o.s, (CARD_D / 2) * o.s];
  const [aa, ba, ah, bh] = [axes(a), axes(b), half(a), half(b)];
  const between = b.p.clone().sub(a.p);
  const crosses = aa.flatMap((u) => ba.map((v) => u.clone().cross(v)));
  let least = Infinity;
  for (const axis of [...aa, ...ba, ...crosses]) {
    if (axis.lengthSq() < 1e-6) continue;
    axis.normalize();
    const reach = (ax: Vector3[], h: number[]) =>
      ax.reduce((sum, v, i) => sum + Math.abs(v.dot(axis)) * (h[i] ?? 0), 0);
    const overlap = reach(aa, ah) + reach(ba, bh) - Math.abs(between.dot(axis));
    if (overlap <= 0) return 0;
    least = Math.min(least, overlap);
  }
  return least;
}

for (const [width, height] of [
  [2560, 1270],
  [1440, 900],
  [390, 844],
] as const) {
  test(`cards never cut through each other at ${width}×${height}`, () => {
    const f = frame(width, height);
    const kept = Array.from({ length: COUNT }, (_, i) => {
      let best = { col: 0, row: 0, d: Infinity };
      for (let col = 0; col < COLS; col++) {
        for (let row = 0; row < ROWS; row++) {
          const d = Math.hypot(col - (COLS - 1) / 2, row - (ROWS - 1) / 2);
          if (tileWork(col, row, COUNT) === i && d < best.d) best = { col, row, d };
        }
      }
      return best;
    });
    const steps = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);
    const moments: [string, Moment][] = [];
    const at = { time: 0, gather: 1, spread: 1, stack: 0, shown: 0, count: COUNT };
    for (const time of [0, 7, 40]) {
      for (const t of steps(40))
        moments.push(['gather, row', { ...at, time, gather: t, spread: 0 }]);
    }
    for (const stack of [0, 1]) {
      const mode = stack ? 'stack' : 'row';
      for (const t of steps(40)) {
        moments.push([`gather, ${mode}`, { ...at, stack, gather: t, spread: 0 }]);
        moments.push([`spread to ${mode}`, { ...at, stack, spread: t }]);
        moments.push([`leaf ${mode}`, { ...at, stack, shown: 3 + t }]);
        // The scroll can be quick: the pile still settles while the row already opens.
        moments.push([`quick ${mode}`, { ...at, stack, gather: 0.9 + 0.1 * t, spread: t * 0.5 }]);
      }
    }
    for (const shown of [0, 4, 9]) {
      for (const t of steps(40)) moments.push([`switch at ${shown}`, { ...at, shown, stack: t }]);
    }
    const worst: Record<string, number> = {};
    for (const [name, m] of moments) {
      const poses = kept.map((t, i) =>
        cardPose(pose(), f, m, t.col, t.row, delayOf(f, t.col, t.row), i),
      );
      poses.forEach((a, i) => {
        for (const b of poses.slice(i + 1)) {
          const deep = depth(a, b);
          if (deep > (worst[name] ?? 0)) worst[name] = Number(deep.toFixed(3));
        }
      });
    }
    expect(worst).toEqual({});
  });
}
