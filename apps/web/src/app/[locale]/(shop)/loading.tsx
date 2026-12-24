import { PageSkeleton } from '@/components/page-skeleton';

/**
 * Covers only this route group. A loading boundary sends "200 OK" with its skeleton before the
 * page runs, so product, category and unknown URLs, which may be a 404, live outside the group
 * and show the same skeleton through `lib/page-body.tsx`.
 */
export default function Loading() {
  return <PageSkeleton />;
}
