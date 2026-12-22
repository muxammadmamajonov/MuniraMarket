import { indexXml, sitemapFiles, xmlResponse } from '@/lib/sitemap';
import { siteOrigin } from '@/lib/site';

/** Sitemap index: the one address in robots.txt, pointing at `/sitemaps/sitemap/<id>.xml`. */
export async function GET(): Promise<Response> {
  return xmlResponse(indexXml(siteOrigin(), await sitemapFiles()));
}
