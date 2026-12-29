import { useLocalSearchParams } from 'expo-router';

import { AddressEditorScreen } from '@/screens/address-editor';

/** `new` adds an address. */
export default function AddressRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <AddressEditorScreen id={id === 'new' ? null : id} />;
}
