import { siteOrigin } from '@/lib/site';
import { generateSitemaps } from '../sitemaps/sitemap';

/** Sitemap index: the one address in robots.txt, pointing at the files of `../sitemaps`. */
export async function GET(): Promise<Response> {
  const origin = siteOrigin();
  const files = (await generateSitemaps()).map(
    ({ id }) => `<sitemap><loc>${origin}/sitemaps/sitemap/${id}.xml</loc></sitemap>`,
  );
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
      `<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${files.join('\n')}\n</sitemapindex>\n`,
    {
      headers: {
        'content-type': 'application/xml',
        'cache-control': 'public, max-age=0, must-revalidate',
      },
    },
  );
}
