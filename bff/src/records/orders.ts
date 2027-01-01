import {
  asksByMessage,
  type DeliveryRequest,
  isUnnamed,
  NO_LINES_REFUSED,
  type Order,
  ORDER_KIND,
  ordersByMessage,
  recordKeys,
  type saveOrderRequestSchema,
  storedOrdersSchema,
  UNNAMED_REFUSED,
  walksInUnnamed,
} from '@credo/shared';
import type { z } from 'zod';
import { HttpError } from '../errors';
import { readTicked } from './config';
import type { TenantStorage } from './records';
import type { WholeList } from './whole';

/** One day's orders, kept whole (`whole.ts`). */
export const ordersOf = (day: string): WholeList<Order> => ({
  name: 'orders of a day',
  kind: ORDER_KIND,
  key: (tenantId) => recordKeys.tenant(tenantId).orders(day),
  schema: storedOrdersSchema,
});

/** The days of the orders that name these requests, each once. */
export const orderDaysOf = (requests: readonly DeliveryRequest[]) => [
  ...new Set(requests.map(({ order }) => order.day)),
];

/** A walk-in buyer with no name is a 400 while the company has not turned that on, but for a draft that is so
 * already. No settings are read for a save that names its buyer. */
export async function mustTakeUnnamed(
  storage: TenantStorage,
  body: Pick<z.infer<typeof saveOrderRequestSchema>, 'walkIn'>,
  held?: Order,
) {
  if (!body.walkIn?.unnamed || (held && isUnnamed(held.customer))) return;
  if (!(await readTicked(storage, walksInUnnamed))) {
    throw new HttpError(400, 'Bad request', { details: UNNAMED_REFUSED });
  }
}

/** A save that asks for an order with no products, or sends the customer's message, is a 400 while the company has not
 * turned that on: but what the order `held` already holds is saved again or less of it, and a message may always be
 * taken off. No settings are read for a save that asks neither. */
export async function mustTakeMessage(
  storage: TenantStorage,
  body: Pick<z.infer<typeof saveOrderRequestSchema>, 'noLines' | 'message'>,
  held?: Order,
) {
  if (!asksByMessage(body, held)) return;
  if (!(await readTicked(storage, ordersByMessage))) {
    throw new HttpError(400, 'Bad request', { details: NO_LINES_REFUSED });
  }
}
