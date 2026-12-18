import { isSitemapFile, sitemapEntries, urlsetXml, xmlResponse } from '@/lib/sitemap';

/** One sitemap file, `/sitemaps/sitemap/<id>.xml`, built from the Core API per request. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ file: string }> },
): Promise<Response> {
  const id = (await params).file.replace(/\.xml$/, '');
  if (!isSitemapFile(id)) return new Response('Not found', { status: 404 });
  const entries = await sitemapEntries(id);
  if (id !== 'pages' && entries.length === 0) return new Response('Not found', { status: 404 });
  return xmlResponse(urlsetXml(entries));
}
