import { parseAddress, type Address } from './address';

/** What was used for the last order on this phone, so the next one needs no typing. */
export interface LastDelivery {
  /** User id: another account on this phone starts empty. */
  owner: string;
  address: Address | null;
  recipientName: string;
  /** The nine digits after +998. */
  recipientPhone: string;
}

export function parseDelivery(raw: string | null, owner: string): LastDelivery | null {
  if (raw === null) return null;
  try {
    const value = JSON.parse(raw) as Partial<LastDelivery> | null;
    if (value?.owner !== owner) return null;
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
