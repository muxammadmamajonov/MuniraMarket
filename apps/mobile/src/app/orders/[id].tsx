import { useLocalSearchParams } from 'expo-router';

import { OrderScreen } from '@/screens/order';

export default function OrderRoute() {
  const { id, placed } = useLocalSearchParams<{ id: string; placed?: string }>();
  return <OrderScreen id={id} placed={placed === 'new' || placed === 'found' ? placed : null} />;
}
