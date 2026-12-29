import { AppAddress } from '@/components/app-address';
import { RouteHeader } from '@/components/route-header';

/** The map the mobile app shows in a web view, so every client picks an address the same way. */
export const metadata = { robots: { index: false, follow: false } };

export default function AppAddressPage() {
  return (
    <>
      <RouteHeader />
      <main id="content" tabIndex={-1} className="flex-1 outline-none">
        <AppAddress />
      </main>
    </>
  );
}
