import {
  type DeliveryRequest,
  type MovedOrder,
  type Order,
  ORDER_KIND,
  recordKeys,
  storedOrdersSchema,
} from '@credo/shared';
import { type Asking, change, type WholeList } from './whole';

/** One day's orders, kept whole (`whole.ts`). */
export const ordersOf = (day: string): WholeList<Order> => ({
  name: 'orders of a day',
  kind: ORDER_KIND,
  key: (tenantId) => recordKeys.tenant(tenantId).orders(day),
  schema: storedOrdersSchema,
});

/** An act whose second write may fail and not fail it, which its log then says. */
type Following = Asking & { log: { warn: Asking['log']['info'] } };

/**
 * The second write of an act on delivery requests: their orders as `next` leaves them, in one write an
 * order day, and how each day's first was saved. Only an order that is confirmed and still names its
 * request is written: one that moved on, or is gone, is left as it is.
 *
 * The act stands already in the requests' own day, and an order reads as its request stands
 * (`asShown`), so a day that could not be written (it moved at each of the three tries, or the store
 * failed) does not fail the act: it is left, and logged.
 */
async function writeOrders(
  asking: Following,
  requests: readonly DeliveryRequest[],
  next: (order: Order, request: DeliveryRequest) => Order,
): Promise<(MovedOrder | null)[]> {
  const named = new Set(requests.map(({ id }) => id));
  const days = [...new Set(requests.map(({ order }) => order.day))];
  return await Promise.all(
    days.map(async (day) => {
      try {
        const { put, copy } = await change(asking, ordersOf(day), ({ records }) => ({
          put: records
            .map(({ record }) => record)
            .filter(({ state, request }) => state === 'confirmed' && named.has(request?.id ?? ''))
            .map((order) =>
              next(
                order,
                requests.find(({ id }) => id === order.request?.id)!,
              ),
            ),
          answer: null,
        }));
        return put.length > 0 ? { ...put[0], copy } : null;
      } catch (error) {
        asking.log.warn({ err: error }, 'orders were not written after their delivery requests');
        return null;
      }
    }),
  );
}

/** The orders of cancelled requests freed to send again. */
export const freeOrders = (asking: Following, requests: readonly DeliveryRequest[]) =>
  writeOrders(asking, requests, (order) => ({ ...order, request: null }));

/** The order of a delivered request fulfilled, its link's day written for the last time as the delivery's own
 * (the memo no longer changes). */
export const fulfilOrder = (asking: Following, request: DeliveryRequest) =>
  writeOrders(asking, [request], (order) => ({
    ...order,
    state: 'fulfilled',
    request: order.request && { ...order.request, day: request.day },
  }));
