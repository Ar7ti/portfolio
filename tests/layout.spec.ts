import { expect, test } from '@playwright/test';
import { PAGES, WORKS } from './pages';

// The page must fit every window, and it must work without the 3D stage.
for (const width of [360, 390, 768, 1440]) {
  test(`nothing is wider than the window at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const path of PAGES) {
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      const wide = await page.evaluate(() => {
        const limit = document.documentElement.clientWidth + 1;
        const names = [...document.querySelectorAll('.fit')]
          .filter((el) => {
            const range = document.createRange();
            range.selectNodeContents(el);
            return range.getBoundingClientRect().right > limit;
          })
          .map((el) => el.textContent);
        return { scroll: document.documentElement.scrollWidth > limit, names };
      });
      expect(wide, path).toEqual({ scroll: false, names: [] });
    }
  });
}

test('no page errors and no missing files', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('response', (r) => {
    if (r.status() >= 400 && !r.url().endsWith('/404')) problems.push(`${r.status()} ${r.url()}`);
  });
  for (const path of PAGES) await page.goto(path, { waitUntil: 'load' });
  expect(problems).toEqual([]);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('home: title, picture of the wall and every project with a link', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Everything\s+I’ve built/);
    await expect(page.locator('.still img')).toBeVisible();
    await expect(page.locator('.browse')).toBeHidden();
    await expect(page.locator('.filter')).toBeHidden();
    for (const path of WORKS) await expect(page.locator(`.list a[href="${path}"]`)).toBeVisible();
    const stage = await page.locator('[data-stage]').boundingBox();
    expect(stage?.height).toBeLessThanOrEqual(page.viewportSize()?.height ?? 0);
  });

  test('project page: the cover stands in for the 3D object', async ({ page }) => {
    await page.goto('/work/throw-treats');
    await expect(page.locator('.cover')).toBeVisible();
    await expect(page.locator('[data-viewer] canvas')).toBeHidden();
  });
});

test('without WebGL the list is the page', async ({ page }) => {
  await page.addInitScript(() => {
    Reflect.deleteProperty(window, 'WebGL2RenderingContext');
  });
  await page.goto('/');
  await expect(page.locator('html')).not.toHaveClass(/stage-on/);
  await expect(page.locator('.browse')).toBeHidden();
  await page.getByRole('link', { name: 'See the list' }).click();
  await expect(page.locator('#list')).toBeInViewport();
});

test('the list can be filtered by kind', async ({ page }) => {
  await page.goto('/');
  const rows = page.locator('.rows > li');
  await expect(rows).toHaveCount(WORKS.length);
  await expect(page.locator('.hero .line')).toContainText(`${WORKS.length} projects`);
  await page.getByRole('button', { name: 'Games' }).click();
  await expect(page.getByRole('button', { name: 'Games' })).toHaveAttribute('aria-pressed', 'true');
  await expect(rows.filter({ visible: true })).toHaveCount(5);
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await expect(rows.filter({ visible: true })).toHaveCount(WORKS.length);
});

test('the email can be copied', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  const email = await page.locator('.mail a').textContent();
  await page.getByRole('button', { name: 'Copy' }).click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(email);
});
