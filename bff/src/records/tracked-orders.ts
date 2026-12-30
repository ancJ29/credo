import {
  addDays,
  type Customer,
  customerIdOf,
  type DeliveryRequest,
  MADE_DAYS,
  madeOn,
  trackedNewestFirst,
  trackedNoteId,
  trackedOrder,
  type TrackedReply,
  trackedReplySchema,
  vietnamDay,
} from '@credo/shared';
import { deliveriesOf, latestMadeDay } from './deliveries';
import { ordersOf } from './orders';
import type { TenantStorage } from './records';
import { readThere } from './whole';

/** What a customer is sent: their own unfinished orders of those made in the last `MADE_DAYS` days, each read with
 * its delivery note where one says where it stands. Built through `trackedOrder` and its strict schema, never an
 * order with fields taken away. */
export async function trackedOrdersOf(
  storage: TenantStorage,
  customer: Pick<Customer, 'id' | 'name'>,
  now: number,
): Promise<TrackedReply> {
  const newest = latestMadeDay(now);
  const made = Array.from({ length: MADE_DAYS }, (_, back) => addDays(newest, -back));
  const own = (await readThere(storage, made.map(ordersOf))).filter(
    (order) => customerIdOf(order.customer) === customer.id,
  );
  const today = vietnamDay(now);
  const named = own.flatMap((order) => trackedNoteId(order, today) ?? []);
  const noteDays = [...new Set(named.flatMap((id) => madeOn(id) ?? []))];
  const notes = new Map<string, DeliveryRequest>(
    (await readThere(storage, noteDays.map(deliveriesOf))).map((note) => [note.id, note]),
  );
  const orders = own.flatMap(
    (order) => trackedOrder(order, notes.get(trackedNoteId(order, today) ?? ''), today) ?? [],
  );
  return trackedReplySchema.parse({ customer: customer.name, orders: trackedNewestFirst(orders) });
}
