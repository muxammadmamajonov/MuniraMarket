import { headers } from 'next/headers';
import { Suspense, type ReactNode } from 'react';
import { PageSkeleton } from '@/components/page-skeleton';

type RenderBody = () => Promise<ReactNode>;

async function Deferred({ render }: { render: RenderBody }) {
  return render();
}

/**
 * The body of a page that may turn out not to exist.
 *
 * - A page load (a visitor's first page, a crawler) waits for `render`, so a `notFound()` or
 *   `redirect()` in it still decides the HTTP status.
 * - A tap on a link inside the shop shows the skeleton at once and streams the body in: the
 *   status of that background request reaches nobody.
 *
 * `Sec-Fetch-Dest` tells the two apart; a client that does not send it counts as a page load.
 * Both ways give the same component tree, so refreshing the page keeps the state inside it.
 */
export async function pageBody(render: RenderBody): Promise<ReactNode> {
  const inApp = (await headers()).get('sec-fetch-dest') === 'empty';
  return (
    <Suspense fallback={<PageSkeleton />}>
      {inApp ? <Deferred render={render} /> : await render()}
    </Suspense>
  );
}
