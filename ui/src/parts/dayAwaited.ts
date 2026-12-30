import type { Order } from '@credo/shared';
import { hasParts } from './OrderParts';

/** Whether an order with no delivery note may still be sent on a day, so that its planned day says something: not
 * one sent with a carrier or over the counter, delivered in parts, or done. */
export const dayAwaited = (order: Order) =>
  order.outside === undefined && !hasParts(order) && order.state !== 'fulfilled';
