import {
  type DeliveryRequest,
  type Order,
  ORDER_KIND,
  recordKeys,
  storedOrdersSchema,
} from '@credo/shared';
import { part, type WholeList } from './whole';

/** One day's orders, kept whole (`whole.ts`). */
export const ordersOf = (day: string): WholeList<Order> => ({
  name: 'orders of a day',
  kind: ORDER_KIND,
  key: (tenantId) => recordKeys.tenant(tenantId).orders(day),
  schema: storedOrdersSchema,
});

/**
 * The orders of one day that follow delivery requests, as a part of the same write as the requests' own
 * (`changeAll`): only an order that is confirmed and still names one of the requests, as `requests` gives
 * them when the step runs (the requests' parts come before it), is put as `next` leaves it. One that moved
 * on, or is gone, is left as it is.
 */
function followingOrders(
  day: string,
  requests: () => readonly DeliveryRequest[],
  next: (order: Order, request: DeliveryRequest) => Order,
) {
  return part(ordersOf(day), ({ records }) => {
    const named = requests();
    return {
      put: records
        .map(({ record }) => record)
        .filter(
          ({ state, request }) =>
            state === 'confirmed' && named.some(({ id }) => id === request?.id),
        )
        .map((order) =>
          next(
            order,
            named.find(({ id }) => id === order.request?.id)!,
          ),
        ),
      answer: null,
    };
  });
}

/** The days of the orders that name these requests, each once. */
export const orderDaysOf = (requests: readonly DeliveryRequest[]) => [
  ...new Set(requests.map(({ order }) => order.day)),
];

/** The orders of cancelled requests freed to send again, in the write that cancels them. */
export const freeOrders = (day: string, requests: () => readonly DeliveryRequest[]) =>
  followingOrders(day, requests, (order) => ({ ...order, request: null }));

/** The orders of delivered requests fulfilled, their link's day written for the last time as the
 * delivery's own (the memo no longer changes), in the write that delivers them. */
export const fulfilOrders = (day: string, requests: () => readonly DeliveryRequest[]) =>
  followingOrders(day, requests, (order, request) => ({
    ...order,
    state: 'fulfilled',
    request: order.request && { ...order.request, day: request.day },
  }));
