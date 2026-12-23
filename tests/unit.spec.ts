/** The pure logic, without a browser: where cards stand, how scroll maps to projects, copy helpers. */
import { expect, test } from '@playwright/test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { formatDate } from '../src/lib/dates';
import fit from '../src/lib/fit.json' with { type: 'json' };
import { plain, rich } from '../src/lib/rich';
import { indexAt, makeTrack, ring, scrollFor, settle, wrap } from '../src/scripts/stage/math';
import { COLS, frame, pose, ROWS, rowPose, stackPose, tileWork } from '../src/scripts/stage/poses';

const dir = 'src/content/works';
const works = readdirSync(dir).map((f) => ({
  slug: f.replace('.yaml', ''),
  ...(parse(readFileSync(`${dir}/${f}`, 'utf8')) as {
    order: number;
    title: string;
    object: { src: string };
  }),
}));

test.describe('scroll track', () => {
  test('every project has its own scroll position and comes back from it', () => {
    for (const height of [568, 844, 900, 1440]) {
      const t = makeTrack(height, 11);
      for (let i = 0; i < 11; i++) expect(indexAt(t, scrollFor(t, i), 11)).toBeCloseTo(i, 6);
      expect(t.gather).toBeLessThan(t.start);
      expect(t.length).toBeGreaterThan(scrollFor(t, 10));
    }
  });

  test('settle rests on whole numbers and never runs backwards', () => {
    for (const i of [0, 3, 10]) expect(settle(i)).toBe(i);
    let before = -Infinity;
    for (let x = 0; x <= 3; x += 0.01) {
      const y = settle(x);
      expect(y).toBeGreaterThanOrEqual(before - 1e-9);
      before = y;
    }
  });

  test('the row is a ring: the last project stands left of the first', () => {
    expect(ring(10 - 0, 11)).toBe(-1);
    expect(ring(0 - 10, 11)).toBe(1);
    expect(ring(3 - 3, 11)).toBe(0);
    expect(wrap(-1, 11)).toBe(10);
  });
});

test.describe('arrangements', () => {
  test('neighbours on the wall show different projects, and every project is on it', () => {
    const n = works.length;
    const seen = new Set<number>();
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < ROWS; r++) {
        seen.add(tileWork(c, r, n));
        expect(tileWork(c, r, n)).not.toBe(tileWork(c, r + 1, n));
        expect(tileWork(c, r, n)).not.toBe(tileWork(c + 1, r, n));
      }
    }
    expect(seen.size).toBe(n);
  });

  test('the front card fits the window in every shape', () => {
    for (const [w, h] of [
      [360, 740],
      [390, 844],
      [768, 1024],
      [1440, 900],
      [2560, 1270],
      [3440, 1300],
    ] as const) {
      const f = frame(w, h);
      const px = (rowPose(pose(), f, 0).s * f.k * 4 * h) / 10;
      expect(px).toBeLessThan(w);
      expect(px).toBeLessThan(600);
    }
  });

  test('in the row neighbours stand apart; in the stack the next card is behind', () => {
    const f = frame(1440, 900);
    const [a, b] = [rowPose(pose(), f, 0), rowPose(pose(), f, 1)];
    expect(b.p.x - a.p.x).toBeGreaterThan(2 * (a.s + b.s));
    expect(stackPose(pose(), f, 1, 1).p.z).toBeLessThan(stackPose(pose(), f, 0, 0).p.z);
  });
});

test.describe('projects', () => {
  test('orders are 1…n without gaps', () => {
    expect(works.map((w) => w.order).sort((a, b) => a - b)).toEqual(works.map((_, i) => i + 1));
  });

  for (const w of works) {
    test(`${w.slug}: cover, 3D object, sharing image and fitted name exist`, () => {
      for (const file of [
        `covers/${w.slug}-sm.webp`,
        `covers/${w.slug}-lg.webp`,
        `objects/${w.object.src}.glb`,
        `og/${w.slug}.jpg`,
      ]) {
        expect(existsSync(`public/media/${file}`), file).toBe(true);
      }
      expect(Object.keys(fit), 'run npm run fit').toContain(w.title);
    });
  }
});

test.describe('copy helpers', () => {
  const day = new Date('2026-11-19T00:00:00Z');

  test('one date format everywhere', () => {
    expect(formatDate(day)).toBe('19 Nov 2026');
  });

  test('only **bold** becomes markup; everything else is escaped', () => {
    expect(rich('**Won** <script>&"')).toBe('<b>Won</b> &lt;script&gt;&amp;&quot;');
    expect(plain('a **b** c')).toBe('a b c');
  });
});
