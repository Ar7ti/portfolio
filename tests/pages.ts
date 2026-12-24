import { readdirSync, readFileSync } from 'node:fs';
import { parse } from 'yaml';

const dir = 'src/content/works';

/** Every page of the site, for the checks that must hold everywhere. */
export const WORKS = readdirSync(dir)
  .filter((f) => !(parse(readFileSync(`${dir}/${f}`, 'utf8')) as { hidden?: boolean }).hidden)
  .map((f) => `/work/${f.replace('.yaml', '')}`);
export const PAGES = ['/', ...WORKS, '/404'];
