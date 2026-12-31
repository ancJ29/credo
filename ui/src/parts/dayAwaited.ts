import { owedDayOf, type Order } from '@credo/shared';
import { hasParts } from './OrderParts';

/** Whether an order with no delivery note may still be sent on a day, so that its planned day says something: not
 * one cancelled, sent with a carrier or over the counter, delivered in parts, or done. */
export const dayAwaited = (order: Order) =>
  order.state !== 'cancelled' &&
  order.state !== 'fulfilled' &&
  order.outside === undefined &&
  !hasParts(order);

/** The day said for an order's delivery: where the company counts what it owes (`owedLate`), the last one said, which
 * may be that of a note since lost; else the order's own. */
export const saidDay = (order: Order, owed: boolean | undefined) =>
  owed ? owedDayOf(order) : order.deliverOn;

/** The day said (`saidDay`) while a delivery is still awaited, else none. */
export const awaitedDay = (order: Order, owed: boolean | undefined) =>
  dayAwaited(order) ? saidDay(order, owed) : undefined;
