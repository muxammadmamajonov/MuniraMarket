import { DICTIONARIES } from '@/i18n';
import type { IconName } from '@/components/icon';
import { addressKind, type AddressKind } from './address';

const NAMES = Object.values(DICTIONARIES).map((dictionary) => dictionary.addresses);

const ICONS: Record<AddressKind, IconName> = { home: 'home', work: 'work', other: 'pin' };

/** Whether an address is called "Home" or "Work", in whichever language it was saved. */
export function kindOfLabel(label: string | null): AddressKind {
  return addressKind(label, NAMES);
}

export function addressIcon(label: string | null): IconName {
  return ICONS[kindOfLabel(label)];
}
