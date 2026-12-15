import {
  addDays,
  type DeliveryRequest,
  madeDaysFor,
  madeOn,
  recordKeys,
  REQUEST_KIND,
  storedDeliveriesSchema,
} from '@credo/shared';
import type { TenantStorage } from './records';
import { type Asking, change, readWhole, type WholeList } from './whole';

/** The delivery requests made on one day, kept whole (`whole.ts`): the day they were made, not the day they are
 * for. A delivery is found from its id alone, which says that day. */
export const deliveriesOf = (day: string): WholeList<DeliveryRequest> => ({
  name: 'deliveries of a day',
  kind: REQUEST_KIND,
  key: (tenantId) => recordKeys.tenant(tenantId).deliveries(day),
  schema: storedDeliveriesSchema,
});

/** A request by its id with its version, or none: the id says the day it was made, which is its list. */
export async function findRequest(storage: TenantStorage, id: string) {
  const day = madeOn(id);
  // An id that says no day (a link a record kept wrongly) names no request.
  if (day === null) return undefined;
  const { records } = await readWhole(storage, deliveriesOf(day));
  return records.find(({ record }) => record.id === id);
}

/** The newest day a delivery may have been made on, as the server reads it: its own date and one day (a
 * device's date is a day off for a few hours, `mustBeToday`). */
export const latestMadeDay = (now: number) => addDays(new Date(now).toISOString().slice(0, 10), 1);

/** How many lists' versions one call to the store asks, and how many lists are read side by side. */
const VERSIONS_AT_A_TIME = 64;
const READ_TOGETHER = 8;

/** Every delivery request for a delivery day, read now: the deliveries are filed by the day they were made,
 * so those for this day are in the lists of `madeDaysFor` (`today` being the latest made-day,
 * `latestMadeDay`). The versions of the lists are asked 64 at a time, and only the lists that exist and
 * that this process does not hold at that version are read, 8 side by side (`readWhole`). */
export async function deliveriesFor(storage: TenantStorage, day: string, today: string) {
  const lists = madeDaysFor(day, today).map(deliveriesOf);
  const tags: string[] = [];
  for (let at = 0; at < lists.length; at += VERSIONS_AT_A_TIME) {
    const names = lists
      .slice(at, at + VERSIONS_AT_A_TIME)
      .map((list) => list.key(storage.tenantId));
    tags.push(...(await storage.tags(names)));
  }
  const there = lists.flatMap((list, n) => (tags[n] === '' ? [] : [{ list, tag: tags[n] }]));
  const requests: DeliveryRequest[] = [];
  for (let at = 0; at < there.length; at += READ_TOGETHER) {
    const read = await Promise.all(
      there.slice(at, at + READ_TOGETHER).map(({ list, tag }) => readWhole(storage, list, tag)),
    );
    requests.push(...read.flatMap(({ records }) => records.map(({ record }) => record)));
  }
  return requests.filter((one) => one.day === day);
}

/** The requests of a driver the page showed as waiting, cancelled, one write a made-day's list; only what
 * the page showed (`named`) is cancelled, never a request sent after it looked, and each only if it still
 * waits for this day and driver when its list is written, so what another act settled meanwhile stays as
 * that act left it. Every write is waited for, so that what landed is known whatever another write did:
 * gives the requests this call cancelled and, where a write failed, its failure, which the caller throws
 * after it has told the log what landed. A made-day with no waiting request named is never visited. */
export async function cancelWaiting(
  asking: Asking,
  day: string,
  driverId: string,
  named: readonly string[],
) {
  const madeDays = [...new Set(named.map((id) => madeOn(id) as string))];
  const settled = await Promise.allSettled(
    madeDays.map(async (madeDay) =>
      (
        await change(asking, deliveriesOf(madeDay), ({ records }) => ({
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
  const cancelled = settled.flatMap((one) => (one.status === 'fulfilled' ? one.value : []));
  const failed = settled.find((one) => one.status === 'rejected');
  return { cancelled, failure: failed ? { reason: failed.reason as unknown } : null };
}

/** A waiting request as a cancel leaves it, whoever cancels it: the office, its order's own cancel or the
 * close of its driver's day. Its order is freed after it (`freeOrders`, `orders.ts`). */
export const cancelledRequest = (request: DeliveryRequest): DeliveryRequest => ({
  ...request,
  state: 'cancelled',
});
