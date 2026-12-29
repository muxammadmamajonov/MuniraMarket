import type { OrderDetail, OrderStatus } from '@muniramarket/contracts';

/** The way an order normally goes. */
const DELIVERY_PATH: readonly OrderStatus[] = [
  'NEW',
  'CONFIRMED',
  'PICKING',
  'READY_FOR_DELIVERY',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
];

export interface TimelineStep {
  status: OrderStatus;
  at: string | null;
  state: 'done' | 'current' | 'upcoming' | 'cancelled';
}

/**
 * A live order shows the whole path (done, current, still ahead); a cancelled one only what really
 * happened, ending in the cancellation.
 */
export function timelineSteps(
  order: Pick<OrderDetail, 'status' | 'history' | 'created_at'>,
): TimelineStep[] {
  const history =
    order.history.length > 0 ? order.history : [{ status: order.status, at: order.created_at }];
  if (order.status === 'CANCELLED') {
    return history.map(({ status, at }) => ({
      status,
      at,
      state: status === 'CANCELLED' ? 'cancelled' : 'done',
    }));
  }
  const current = DELIVERY_PATH.indexOf(order.status);
  return DELIVERY_PATH.map((status, index) => ({
    status,
    at: history.findLast((entry) => entry.status === status)?.at ?? null,
    state: index < current ? 'done' : index === current ? 'current' : 'upcoming',
  }));
}

/** Tashkent time (UTC+5, no daylight saving): `01.11.2026 02:30`. Empty for a bad timestamp. */
export function formatDateTime(iso: string): string {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return '';
  const [date = '', clock = ''] = new Date(time + 5 * 60 * 60 * 1000).toISOString().split('T');
  return `${date.split('-').reverse().join('.')} ${clock.slice(0, 5)}`;
}
