'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useI18n } from '@/i18n/context';
import type { Address } from '@/lib/address/address';
import { initialAppAddress, postToApp, type AppAddressMessage } from '@/lib/address/app-bridge';
import { AddressPicker } from './address-picker';

/** The address picker as a page of its own, for the mobile app's web view (`app-bridge.ts`). */
export function AppAddress() {
  const router = useRouter();
  const { locale } = useI18n();
  // `undefined` until mounted: the address to edit exists only in the app's web view.
  const [initial, setInitial] = useState<Address | null | undefined>(undefined);

  useEffect(() => {
    // Reading the web view's global after mount keeps the server and first client render equal.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setInitial(initialAppAddress());
  }, []);

  const send = (message: AppAddressMessage) => {
    // Opened in an ordinary browser there is nobody to answer: go to the shop.
    if (!postToApp(message)) router.replace(`/${locale}`);
  };

  if (initial === undefined) return null;
  return (
    <AddressPicker
      open
      initial={initial}
      onClose={() => send({ type: 'close' })}
      onSave={(address) => send({ type: 'address', address })}
    />
  );
}
