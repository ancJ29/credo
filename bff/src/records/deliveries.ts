import {
  addDays,
  type DeliveryRequest,
  madeDaysFor,
  madeOn,
  recordKeys,
  REQUEST_KIND,
  serverDay,
  storedDeliveriesSchema,
} from '@credo/shared';
import type { TenantStorage } from './records';
import { READ_TOGETHER, readWhole, type Whole, type WholeList } from './whole';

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
export const latestMadeDay = (now: number) => addDays(serverDay(now), 1);

/** Every delivery request for a delivery day, read now: the deliveries are filed by the day they were made,
 * so those for this day are in the lists of `madeDaysFor` (`today` being the latest made-day,
 * `latestMadeDay`). The versions of the lists are asked together (the store's client asks them as many at
 * a time as the store takes), and only the lists that exist and that this process does not hold at that
 * version are read, {@link READ_TOGETHER} side by side (`readWhole`). */
export async function deliveriesFor(storage: TenantStorage, day: string, today: string) {
  const lists = madeDaysFor(day, today).map(deliveriesOf);
  const tags = await storage.tags(lists.map((list) => list.key(storage.tenantId)));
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

/** The driver's waiting requests of a made-day's list that the page named, each only if it still waits for
 * this day and driver, as a cancel leaves them: what another act settled meanwhile stays as that act left it. */
export const waitingToCancel = (
  { records }: Whole<DeliveryRequest>,
  day: string,
  driverId: string,
  named: readonly string[],
) =>
  records
    .map(({ record }) => record)
    .filter(
      (one) =>
        named.includes(one.id) &&
        one.state === 'waiting' &&
        one.day === day &&
        one.driver.id === driverId,
    )
    .map((one) => cancelledRequest(one));

/** A waiting request as a cancel leaves it, whoever cancels it: the office, its order's own cancel or the
 * close of its driver's day. Its order is freed with it, by the flow's rules and the link dropped. */
export const cancelledRequest = (request: DeliveryRequest, reason?: string): DeliveryRequest => ({
  ...request,
  state: 'cancelled',
  ...(reason === undefined ? {} : { cancelReason: reason }),
});
