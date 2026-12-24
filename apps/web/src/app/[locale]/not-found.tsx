import { RouteHeader } from '@/components/route-header';
import { NotFoundView } from '@/components/status-views';
import { titledMetadata } from '@/lib/page-metadata';

// "indexable" only means that no `robots` tag is set here: Next adds `noindex` to a 404 itself.
export const generateMetadata = titledMetadata('notFound', { indexable: true });

export default function NotFound() {
  return (
    <>
      <RouteHeader kind="notFound" />
      <main id="content" tabIndex={-1} className="flex-1 outline-none">
        <NotFoundView />
      </main>
    </>
  );
}
