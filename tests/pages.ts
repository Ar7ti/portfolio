import { readdirSync } from 'node:fs';

/** Every page of the site, for the checks that must hold everywhere. */
export const WORKS = readdirSync('src/content/works').map((f) => `/work/${f.replace('.yaml', '')}`);
export const PAGES = ['/', ...WORKS, '/404'];
