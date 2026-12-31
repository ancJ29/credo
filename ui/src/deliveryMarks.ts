import { holdsGoods, type Order } from '@credo/shared';

/** What the marks read of a delivery: its id (which says the day it was made), the day it is for and, where it is known, its state (an order's link to its delivery has none: the order's own state says it waits). */
type Delivery = { id: string; day: string; state?: string };

/** Whether the delivery still waits: no state given is the link of a confirmed order, which waits. */
const waiting = ({ state }: Pick<Delivery, 'state'>) => state === undefined || state === 'waiting';

/** "Quá hạn": a waiting delivery whose day is before today. Worked out, never stored. */
export const isLate = (delivery: Delivery | null, today: string) =>
  delivery !== null && waiting(delivery) && delivery.day < today;

/** "Gấp": a waiting delivery whose order a person marked urgent (its copy of the order holds the flag). A flag, never a rule on dates. */
export const isUrgent = (
  delivery: (Pick<Delivery, 'state'> & { order: { urgent?: true } }) | null,
) => delivery !== null && waiting(delivery) && delivery.order.urgent === true;

/** The days an order's goods may be held with no delivery before it says so: the partner's own number. */
const HELD_DAYS = 3;

/** "Giữ N ngày": a confirmed order whose goods are set aside and which has no delivery, confirmed `HELD_DAYS` or more days before `today`: how many days, else none. Worked out, never stored. */
export function heldDays(
  order: {
    state: string;
    request: unknown;
    goods?: Order['goods'];
    lines: Order['lines'];
    confirmedOn?: string;
    outside?: unknown;
  },
  today: string,
): number | null {
  if (order.state !== 'confirmed' || order.request !== null || order.outside !== undefined) {
    return null;
  }
  if (order.goods !== 'held' || !holdsGoods(order) || order.confirmedOn === undefined) return null;
  const days = Math.round((Date.parse(today) - Date.parse(order.confirmedOn)) / 86_400_000);
  return days >= HELD_DAYS ? days : null;
}
