import { owedDayOf, type Order } from '@credo/shared';

/** Whether an order with no delivery note may still be sent on a day, so that its planned day says something: not
 * one cancelled, sent with a carrier or over the counter, or done. One delivered in parts still owes its rest, as its
 * list's row says; with its rest cancelled it is done. */
export const dayAwaited = (order: Order) =>
  order.state !== 'cancelled' && order.state !== 'fulfilled' && order.outside === undefined;

/** The day said for an order's delivery: where the company counts what it owes (`owedLate`), the last one said, which
 * may be that of a note since lost; else the order's own. */
export const saidDay = (order: Order, owed: boolean | undefined) =>
  owed ? owedDayOf(order) : order.deliverOn;

/** The day said (`saidDay`) while a delivery is still awaited, else none. */
export const awaitedDay = (order: Order, owed: boolean | undefined) =>
  dayAwaited(order) ? saidDay(order, owed) : undefined;
