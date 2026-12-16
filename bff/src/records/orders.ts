import {
  type DeliveryRequest,
  type Order,
  ORDER_KIND,
  recordKeys,
  storedOrdersSchema,
} from '@credo/shared';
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
