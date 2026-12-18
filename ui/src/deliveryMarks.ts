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
