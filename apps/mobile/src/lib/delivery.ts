import { parseAddress, sameAddress, type Address } from './address';

/** What was used for the last order on this phone, so the next one needs no typing. */
export interface LastDelivery {
  /** User id: another account on this phone starts empty. */
  owner: string;
  address: Address | null;
  recipientName: string;
  /** The nine digits after +998. */
  recipientPhone: string;
}

/** Chosen before signing in; the first account that signs in on this phone takes it over. */
export const GUEST = 'guest';

/** `delivery` with `next` in place of `old`; the same object when it goes somewhere else. */
export function replaceChosen(
  delivery: LastDelivery | null,
  old: Address,
  next: Address | null,
): LastDelivery | null {
  if (delivery === null || delivery.address === null) return delivery;
  return sameAddress(delivery.address, old) ? { ...delivery, address: next } : delivery;
}

export function parseDelivery(raw: string | null, owner: string): LastDelivery | null {
  if (raw === null) return null;
  try {
    const value = JSON.parse(raw) as Partial<LastDelivery> | null;
    if (value === null || (value.owner !== owner && value.owner !== GUEST)) return null;
    const text = (part: unknown) => (typeof part === 'string' ? part : '');
    return {
      owner,
      address: parseAddress(value.address),
      recipientName: text(value.recipientName),
      recipientPhone: text(value.recipientPhone),
    };
  } catch {
    return null;
  }
}
