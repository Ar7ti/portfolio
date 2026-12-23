import { expect, test, type Page } from '@playwright/test';

// The 3D stage: scroll, ruler, keys, dragging, turning over, taking the object out.
// CI draws it in software, so these tests ask for little: reduced motion and a small window.
test.use({ viewport: { width: 800, height: 600 }, contextOptions: { reducedMotion: 'reduce' } });
test.setTimeout(90_000);
const slow = { timeout: 25_000 };

const current = (page: Page) => page.locator('[data-panel][data-on] .title');

async function browse(page: Page) {
  await page.goto('/');
  await page.getByRole('link', { name: 'Look through them' }).click();
  await expect(page.locator('[data-stage][data-ready]')).toBeAttached(slow);
  await expect(page.locator('[data-browse]')).not.toHaveAttribute('inert', '', slow);
}

test('scroll and ruler lead from project to project', async ({ page }) => {
  await browse(page);
  await expect(current(page)).toHaveText('Shill or Chill', slow);
  await page.evaluate(() =>
    scrollBy({ top: Math.max(380, innerHeight * 0.62), behavior: 'instant' }),
  );
  await expect(current(page)).toHaveText('Throw Treats, Tame Pets!', slow);

  const ruler = page.getByRole('slider', { name: 'Project' });
  await ruler.focus();
  await page.keyboard.press('ArrowRight');
  await expect(current(page)).toHaveText('Arvaa vuosi', slow);
  await expect(ruler).toHaveAttribute('aria-valuetext', 'Arvaa vuosi');
  await page.keyboard.press('End');
  await expect(current(page)).toHaveText('jegosin.fi', slow);
});

test('dragging the space beside the card moves the row', async ({ page }) => {
  await browse(page);
  await page.mouse.move(770, 300);
  await page.mouse.down();
  await page.mouse.move(400, 300, { steps: 6 });
  await page.mouse.up();
  await expect(current(page)).toHaveText('Throw Treats, Tame Pets!', slow);
});

test('object, lines, stack and turning over', async ({ page }) => {
  await browse(page);
  const panel = page.locator('[data-panel][data-on]');
  const pin = page.locator('[data-pin]');

  await panel.locator('[data-act="object"]').click();
  await expect(pin).toHaveAttribute('data-object', '');
  await expect(panel.locator('.note')).toContainText('Megaphone');
  await page.getByRole('button', { name: 'Lines' }).click();
  await expect(page.getByRole('button', { name: 'Lines' })).toHaveAttribute('aria-pressed', 'true');
  await panel.getByRole('button', { name: 'Back to the card' }).click();
  await expect(pin).not.toHaveAttribute('data-object', '');

  await page.getByRole('button', { name: 'Stack' }).click();
  await expect(page.getByRole('button', { name: 'Stack' })).toHaveAttribute('aria-pressed', 'true');
  await panel.getByRole('button', { name: 'Turn over' }).click();
  await panel.getByRole('link', { name: 'Open project' }).click();
  await expect(page).toHaveURL(/\/work\/shill-or-chill$/, slow);
});

test('project page: the object loads and turns with the arrow keys', async ({ page }) => {
  await page.goto('/work/guardio');
  await expect(page.locator('[data-viewer][data-ready]')).toBeAttached(slow);
  const canvas = page.locator('[data-viewer] canvas');
  await page.waitForTimeout(800);
  const before = await canvas.screenshot();
  await canvas.focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(800);
  expect(before.equals(await canvas.screenshot())).toBe(false);
});
