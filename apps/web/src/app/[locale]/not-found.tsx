import { RouteHeader } from '@/components/route-header';
import { NotFoundView } from '@/components/status-views';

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
