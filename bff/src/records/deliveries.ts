import {
  type DeliveryRequest,
  orderSchema,
  recordKeys,
  storedDeliveriesSchema,
} from '@credo/shared';
import { parsed, type TenantStorage } from './records';
import { readWhole, type Whole, type WholeList } from './whole';

/** One day's delivery requests and the drivers' days closed on it, kept whole (`whole.ts`). */
export const deliveriesOf = (day: string): WholeList<DeliveryRequest> => ({
  name: 'deliveries of a day',
  key: (tenantId) => recordKeys.tenant(tenantId).deliveries(day),
  schema: storedDeliveriesSchema,
});

/** A request by its day and id with its version, or none. */
export async function findRequest(storage: TenantStorage, day: string, id: string) {
  const { records } = await readWhole(storage, deliveriesOf(day));
  return records.find(({ record }) => record.id === id);
}

/** A driver's day as it was closed, in that day's list, or none while it is open. */
export const closedDay = ({ closed = [] }: Whole<DeliveryRequest>, driverId: string) =>
  closed.find(({ record }) => record.driver.id === driverId)?.record;

/** A waiting request as a cancel leaves it, whoever cancels it: the office, its order's own cancel or the
 * close of its driver's day. Its order is freed after it ({@link freeOrder}). */
export const cancelledRequest = (request: DeliveryRequest): DeliveryRequest => ({
  ...request,
  state: 'cancelled',
});

/** The order of a cancelled request freed to send again, the second write of every act that cancels one
 * and leaves its order. An order that names another request, is gone, or moved meanwhile is left as it
 * is: one that names a cancelled request reads as having none. */
export async function freeOrder(storage: TenantStorage, { id, order }: DeliveryRequest) {
  const key = recordKeys.tenant(storage.tenantId).order(order.day, order.id);
  const found = await storage.getRecord(key);
  if (!found) return;
  const named = parsed(orderSchema, 'an order', found);
  if (named.request?.id !== id) return;
  await storage.putRecord(key, { ...named, request: null }, found.tag);
}
