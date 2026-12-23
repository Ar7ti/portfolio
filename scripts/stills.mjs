// Pictures made from the site itself: the hero's still wall, the sharing images and the PNG favicons.
// Needs a browser with a GPU and the site running (npm run dev). Usage: npm run stills [-- http://localhost:4321]
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { parse } from 'yaml';

const base = process.argv[2] ?? 'http://localhost:4321';
const fit = JSON.parse(readFileSync('src/lib/fit.json', 'utf8'));
const uri = (file, type) => `data:${type};base64,${readFileSync(file).toString('base64')}`;
const browser = await chromium.launch({
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
});

/** The first screen with the wall standing still. */
async function wall(viewport, hide, deviceScaleFactor = 1) {
  const page = await browser.newPage({ viewport, deviceScaleFactor, reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    document.addEventListener(
      'DOMContentLoaded',
      () => (document.documentElement.style.scrollbarGutter = 'auto'),
    );
  });
  await page.goto(base, { waitUntil: 'load' });
  await page.waitForSelector('[data-stage][data-ready]', { timeout: 30_000 });
  await page.addStyleTag({
    content: `${hide}, astro-dev-toolbar { visibility: hidden !important }`,
  });
  await page.waitForTimeout(2500);
  const png = await page.screenshot();
  await page.close();
  return png;
}

const stills = async () => {
  const rest = '.hero, .hero *, .clear, .top, .top *';
  await sharp(await wall({ width: 1600, height: 1000 }, rest))
    .webp({ quality: 72 })
    .toFile('public/media/wall.webp');
  await sharp(await wall({ width: 2560, height: 1280 }, rest))
    .webp({ quality: 66 })
    .toFile('public/media/wall-wide.webp');
  await sharp(await wall({ width: 390, height: 844 }, rest, 2))
    .webp({ quality: 68 })
    .toFile('public/media/wall-tall.webp');
  await sharp(await wall({ width: 1200, height: 630 }, '.top nav, .top nav *, .go, .go *'))
    .jpeg({ quality: 86 })
    .toFile('public/og.jpg');
};

/** A project's sharing image: its name over its cover, in its colour. */
const cards = async () => {
  mkdirSync('public/media/og', { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  const font = uri('public/fonts/anybody.woff2', 'font/woff2');
  for (const file of readdirSync('src/content/works')) {
    const slug = file.replace('.yaml', '');
    const { title, room } = parse(readFileSync(`src/content/works/${file}`, 'utf8'));
    const [r, g, b] = [1, 3, 5].map((i) => (parseInt(room.slice(i, i + 2), 16) / 255) ** 2.2);
    const dark = 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.179;
    const f = fit[title];
    await page.setContent(`<style>
      @font-face { font-family: A; src: url(${font}); font-stretch: 50% 150%; font-weight: 800 }
      body { margin: 0; overflow: hidden; background: ${room}; color: ${dark ? '#fff' : '#14161a'} }
      p { position: absolute; inset: 24px auto auto 40px; margin: 0; white-space: nowrap;
        font: 800 ${f.size * 11.2}px/1 A; font-stretch: ${f.wdth}%; letter-spacing: ${f.gap}em }
      img { position: absolute; top: 172px; left: 250px; width: 700px; border-radius: 20px; box-shadow: 0 24px 60px rgb(0 0 0 / .3) }
      </style><p>${title}</p><img src="${uri(`public/media/covers/${slug}-lg.webp`, 'image/webp')}">`);
    await page.evaluate(() => Promise.all([document.fonts.ready, document.images[0].decode()]));
    await page.screenshot({ path: `public/media/og/${slug}.jpg`, type: 'jpeg', quality: 84 });
  }
};

const icons = async () => {
  const svg = readFileSync('public/favicon.svg');
  await sharp(svg, { density: 300 }).resize(32).png().toFile('public/favicon-32.png');
  await sharp(svg, { density: 600 }).resize(180).png().toFile('public/apple-touch-icon.png');
};

await Promise.all([stills(), cards(), icons()]);
await browser.close();
