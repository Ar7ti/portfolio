// Finds the font width (wdth) and size that make each project name and headline line exactly as wide
// as its column, and writes them to src/lib/fit.json. Run after changing a title or the font.
// Usage: npm run fit
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { parse } from 'yaml';

const dir = 'src/content/works';
const titles = readdirSync(dir).map((f) => parse(readFileSync(`${dir}/${f}`, 'utf8')).title);
const { h1 } = parse(readFileSync('src/content/site.yaml', 'utf8')).site.hero;
const font = readFileSync('public/fonts/anybody.woff2').toString('base64');

/** Largest size, as a share of the column width: short names would become too tall. */
const CAP = { name: 0.158, h1: 0.24 };

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent(`<style>@font-face{font-family:A;src:url(data:font/woff2;base64,${font});font-stretch:50% 150%;font-weight:800}
span{font:800 200px A;white-space:nowrap;position:absolute}</style><span></span>`);
await page.evaluate(() => document.fonts.load('800 200px A'));
const fit = await page.evaluate(
  ({ jobs }) => {
    const el = document.querySelector('span');
    // The narrowest letters are nearly solid: they need air between them, wide ones don't.
    const gap = (wdth) => (wdth <= 60 ? 0.016 : -0.02);
    const width = (text, wdth) => {
      el.style.letterSpacing = `${gap(wdth)}em`;
      el.textContent = text;
      el.style.fontStretch = `${wdth}%`;
      return el.getBoundingClientRect().width / 200;
    };
    return Object.fromEntries(
      jobs.map(([text, cap]) => {
        let lo = 50;
        let hi = 150;
        if (width(text, lo) * cap >= 1)
          return [text, { wdth: lo, size: 1 / width(text, lo), gap: gap(lo) }];
        if (width(text, hi) * cap <= 1)
          return [text, { wdth: hi, size: 1 / width(text, hi), gap: gap(hi) }];
        for (let i = 0; i < 24; i++) {
          const mid = (lo + hi) / 2;
          if (width(text, mid) * cap > 1) hi = mid;
          else lo = mid;
        }
        return [text, { wdth: lo, size: cap, gap: gap(lo) }];
      }),
    );
  },
  { jobs: [...titles.map((t) => [t, CAP.name]), ...h1.map((t) => [t, CAP.h1])] },
);
await browser.close();
for (const v of Object.values(fit)) {
  v.wdth = Math.floor(v.wdth * 10) / 10;
  v.size = Math.floor(v.size * 99.6 * 100) / 100; // percent of the column, a hair under
}
writeFileSync('src/lib/fit.json', `${JSON.stringify(fit, null, 2)}\n`);
console.log(fit);
