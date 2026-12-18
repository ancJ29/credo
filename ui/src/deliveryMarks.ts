import { madeOn } from '@credo/shared';

/** What the marks read of a delivery: its id (which says the day it was made), the day it is for and, where it is known, its state (an order's link to its delivery has none: the order's own state says it waits). */
type Delivery = { id: string; day: string; state?: string };

/** Whether the delivery still waits: no state given is the link of a confirmed order, which waits. */
const waiting = ({ state }: Delivery) => state === undefined || state === 'waiting';

/** "Trễ": a waiting delivery whose day is before today. Worked out, never stored. */
export const isLate = (delivery: Delivery | null, today: string) =>
  delivery !== null && waiting(delivery) && delivery.day < today;

/** "Gấp": a waiting delivery whose day is the day it was given (`madeOn` of its id), the partner's own rule: the same day is an urgent one. Worked out, never stored. */
export const isUrgent = (delivery: Delivery | null) =>
  delivery !== null && waiting(delivery) && delivery.day === madeOn(delivery.id);

/** The days an order's goods may be held with no delivery before it says so: the partner's own number. */
const HELD_DAYS = 3;

/** "Giữ N ngày": a confirmed order whose goods are set aside and which has no delivery, confirmed `HELD_DAYS` or more days before `today`: how many days, else none. Worked out, never stored. */
export function heldDays(
  order: { state: string; request: unknown; goods?: string; confirmedOn?: string },
  today: string,
): number | null {
  if (order.state !== 'confirmed' || order.request !== null) return null;
  if (order.goods !== 'held' || order.confirmedOn === undefined) return null;
  const days = Math.round((Date.parse(today) - Date.parse(order.confirmedOn)) / 86_400_000);
  return days >= HELD_DAYS ? days : null;
}
