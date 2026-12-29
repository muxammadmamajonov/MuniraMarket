import type { SavedAddress } from '@muniramarket/contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { savedToAddress, type Address } from '@/lib/address';
import { GUEST, replaceChosen, type LastDelivery } from '@/lib/delivery';
import { readDelivery, saveDelivery } from '@/state/device-store';
import { useSession } from '@/state/session';

/** The account's saved addresses, the default one first. Nobody signed in: none. */
export function useSavedAddresses() {
  const { user, client } = useSession();
  return useQuery({
    queryKey: ['addresses', user?.id],
    queryFn: () => client.addresses(),
    enabled: user !== null,
    staleTime: 30_000,
  });
}

/** The address a new order starts with: chosen earlier on this phone, else the default saved one. */
export function useDeliveryAddress() {
  const { user, status } = useSession();
  const queries = useQueryClient();
  const saved: SavedAddress[] | undefined = useSavedAddresses().data;
  const owner = user?.id ?? GUEST;
  const queryKey = ['delivery', owner];
  const last = useQuery({
    queryKey,
    queryFn: () => readDelivery(owner),
    enabled: status !== 'loading',
    staleTime: Infinity,
  });
  const main = saved?.find((entry) => entry.is_default) ?? saved?.[0];
  const choose = async (address: Address) => {
    const before = await readDelivery(owner);
    const next: LastDelivery = {
      recipientName: '',
      recipientPhone: '',
      ...before,
      owner,
      address,
    };
    saveDelivery(next);
    queries.setQueryData(queryKey, next);
  };
  /** A saved address was changed, or deleted (`next` null): an order must not go to the old one. */
  const replace = async (old: Address, next: Address | null) => {
    const before = await readDelivery(owner);
    const after = replaceChosen(before, old, next);
    if (after === null || after === before) return;
    saveDelivery(after);
    queries.setQueryData(queryKey, after);
  };
  return {
    ready: status !== 'loading' && !last.isPending,
    address: last.data?.address ?? (main ? savedToAddress(main) : null),
    saved: saved ?? [],
    choose,
    replace,
  };
}
