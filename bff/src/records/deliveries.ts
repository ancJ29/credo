import {
  addDays,
  type DeliveryRequest,
  madeDaysFor,
  madeOn,
  noteIdsOf,
  type Order,
  recordKeys,
  REQUEST_KIND,
  serverDay,
  storedDeliveriesSchema,
} from '@credo/shared';
import { closedDayOf } from './closed-days';
import type { TenantStorage } from './records';
import { readThere, readWhole, type Whole, type WholeList } from './whole';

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

/** An order's delivery notes read now, what a payment or a give shares the money over: the made-days of their lists, the
 * notes, and the ids a closed day names (read for the delivered ones alone, only they can be closed). An order's links
 * are parsed as filed ids, so each says its day. */
export async function notesOf(storage: TenantStorage, order: Pick<Order, 'delivered' | 'request'>) {
  const ids = noteIdsOf(order);
  const days = [...new Set(ids.map((id) => madeOn(id)!))];
  const lists = await Promise.all(days.map((day) => readWhole(storage, deliveriesOf(day))));
  const notes = lists
    .flatMap(({ records }) => records.map(({ record }) => record))
    .filter((one) => ids.includes(one.id));
  const closed = new Set<string>();
  for (const note of notes.filter((one) => one.state === 'delivered')) {
    const day = await closedDayOf(storage, note.day, note.driver.id);
    if (day?.requests.some(({ id }) => id === note.id)) closed.add(note.id);
  }
  return { days, notes, closed };
}

/** The newest day a delivery may have been made on, as the server reads it: its own date and one day (a
 * device's date is a day off for a few hours, `mustBeToday`). */
export const latestMadeDay = (now: number) => addDays(serverDay(now), 1);

/** Every delivery request for a delivery day, read now: the deliveries are filed by the day they were made,
 * so those for this day are in the lists of `madeDaysFor` (`today` being the latest made-day,
 * `latestMadeDay`), read as `readThere` says. */
export async function deliveriesFor(storage: TenantStorage, day: string, today: string) {
  const requests = await readThere(storage, madeDaysFor(day, today).map(deliveriesOf));
  return requests.filter((one) => one.day === day);
}

/** The driver's waiting requests of a made-day's list that the page named, each only if it still waits for
 * this day and driver, as a close's cancel leaves them, marked as the close's: what another act settled meanwhile
 * stays as that act left it. */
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
    .map((one) => ({ ...cancelledRequest(one), byClose: true as const }));

/** A waiting request as a cancel leaves it, whoever cancels it: the office, its order's own cancel or the
 * close of its driver's day. Its order is freed with it, by the flow's rules and the link dropped. */
export const cancelledRequest = (request: DeliveryRequest, reason?: string): DeliveryRequest => ({
  ...request,
  state: 'cancelled',
  ...(reason === undefined ? {} : { cancelReason: reason }),
});
