import type { APIRoute } from 'astro';
import { works } from '../lib/works';

/** The home page and every project page. The 404 page stays out. */
export const GET: APIRoute = async ({ site }) => {
  const paths = ['/', ...(await works()).map((w) => w.href)];
  const urls = paths.map((p) => `  <url><loc>${new URL(p, site).href}</loc></url>`).join('\n');
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
    { headers: { 'content-type': 'application/xml; charset=utf-8' } },
  );
};
