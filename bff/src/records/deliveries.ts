import {
  type DeliveryRequest,
  recordKeys,
  REQUEST_KIND,
  storedDeliveriesSchema,
} from '@credo/shared';
import type { TenantStorage } from './records';
import { type Asking, change, readWhole, type WholeList } from './whole';

/** One day's delivery requests, kept whole (`whole.ts`). */
export const deliveriesOf = (day: string): WholeList<DeliveryRequest> => ({
  name: 'deliveries of a day',
  kind: REQUEST_KIND,
  key: (tenantId) => recordKeys.tenant(tenantId).deliveries(day),
  schema: storedDeliveriesSchema,
});

/** A request by its day and id with its version, or none. */
export async function findRequest(storage: TenantStorage, day: string, id: string) {
  const { records } = await readWhole(storage, deliveriesOf(day));
  return records.find(({ record }) => record.id === id);
}

/** The lists that may hold deliveries for a delivery day. Today a delivery is filed under its delivery day,
 * so there is one; this is the one place that widens when deliveries are filed by the day they were made.
 * Whatever reads or writes a day's deliveries goes through these two functions and never assumes one list. */
const listsFor = (day: string): WholeList<DeliveryRequest>[] => [deliveriesOf(day)];

/** Every delivery request for a delivery day, read now. */
export async function deliveriesFor(storage: TenantStorage, day: string) {
  const read = await Promise.all(listsFor(day).map((list) => readWhole(storage, list)));
  return read
    .flatMap(({ records }) => records.map(({ record }) => record))
    .filter((one) => one.day === day);
}

/** The requests of a driver the page showed as waiting, cancelled, one write a list; only what the page
 * showed (`named`) is cancelled, never a request sent after it looked, and each only if it still waits for
 * that day and driver when its list is written, so what another act settled meanwhile stays as that act
 * left it. Gives the requests this call cancelled. */
export async function cancelWaiting(
  asking: Asking,
  day: string,
  driverId: string,
  named: readonly string[],
) {
  const cancelled = await Promise.all(
    listsFor(day).map(async (list) =>
      (
        await change(asking, list, ({ records }) => ({
          put: records
            .map(({ record }) => record)
            .filter(
              (one) =>
                named.includes(one.id) &&
                one.state === 'waiting' &&
                one.day === day &&
                one.driver.id === driverId,
            )
            .map(cancelledRequest),
          answer: null,
        }))
      ).put.map(({ record }) => record),
    ),
  );
  return cancelled.flat();
}

/** A waiting request as a cancel leaves it, whoever cancels it: the office, its order's own cancel or the
 * close of its driver's day. Its order is freed after it (`freeOrders`, `orders.ts`). */
export const cancelledRequest = (request: DeliveryRequest): DeliveryRequest => ({
  ...request,
  state: 'cancelled',
});
