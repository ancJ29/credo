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
  const named = own.map((order) => ({ order, noteId: trackedNoteId(order, today) }));
  // a link's id says the day its note was made
  const noteDays = [...new Set(named.flatMap(({ noteId }) => (noteId ? [madeOn(noteId)!] : [])))];
  const notes = new Map<string | null, DeliveryRequest>(
    (await readThere(storage, noteDays.map(deliveriesOf))).map((note) => [note.id, note]),
  );
  const orders = named.flatMap(
    ({ order, noteId }) => trackedOrder(order, notes.get(noteId), today) ?? [],
  );
  return trackedReplySchema.parse({ customer: customer.name, orders: trackedNewestFirst(orders) });
}
