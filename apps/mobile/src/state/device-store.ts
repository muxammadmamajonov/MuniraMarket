import AsyncStorage from '@react-native-async-storage/async-storage';

import { parseDelivery, type LastDelivery } from '@/lib/delivery';
import type { AttemptStore } from '@/lib/order-attempt';

const ATTEMPT_KEY = 'mm.orderAttempt';
const DELIVERY_KEY = 'mm.delivery';

export const attemptStore: AttemptStore = {
  read: () => AsyncStorage.getItem(ATTEMPT_KEY),
  write: (value) => AsyncStorage.setItem(ATTEMPT_KEY, value),
  remove: () => AsyncStorage.removeItem(ATTEMPT_KEY),
};

export async function readDelivery(owner: string): Promise<LastDelivery | null> {
  return parseDelivery(await AsyncStorage.getItem(DELIVERY_KEY).catch(() => null), owner);
}

export function saveDelivery(delivery: LastDelivery): void {
  AsyncStorage.setItem(DELIVERY_KEY, JSON.stringify(delivery)).catch(() => {});
}

/** Signing out leaves no address or phone number of the customer on the phone. */
export async function forgetCustomer(): Promise<void> {
  await AsyncStorage.multiRemove([ATTEMPT_KEY, DELIVERY_KEY]).catch(() => {});
}
