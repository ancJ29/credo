import { z } from 'zod';
import { filedIdSchema, idSchema } from './ids';
import {
  daySchema,
  deliveryDocSchema,
  type DeliveryRequest,
  driverSchema,
  numberOrder,
  documentNumberSchema,
  type Order,
  PAYMENTS_MAX,
  type Payment,
  toCollectOf,
  TOTAL_MAX,
  withPayment,
} from './orders';
import { type RecordKind, schemaVersionSchema, storedRecordOf } from './schema-forms';
import { nameSchema } from './records';
import { codeSchema } from './staff';
import { storedOf } from './stored';
import { copyReplyOf, recordDocOf, storedListOf } from './wire';

/** The forms a driver's closed day has had (`schema-forms.ts`, `kinds.ts`). */
export const CLOSED_DAY_KIND: RecordKind = {
  forms: [
    { version: '20261214-1437-6b82', migrate: null },
    // A closed day is a record of its own, under its driver's id (`closedDaysOf`).
    {
      version: '20261215-1105-c4d9',
      migrate: (older) => ({ id: older.id ?? (older.driver as { id?: string } | undefined)?.id }),
    },
    // A day of notes with no total: `toCollect`, `handedIn` and `difference` all three or none.
    { version: '20261220-1700-9c3e', migrate: null },
  ],
};

/** The cash a driver hands in, in whole đồng from 0. */
export const handedInSchema = z.number().int().min(0).max(TOTAL_MAX);

/** The most requests one driver's day names: the most a day's list reads. */
const REQUESTS_MAX = 1000;

/** A delivered request a closed day covers: where to find it, and what it was to collect. */
const closedRequestSchema = z.strictObject({
  id: filedIdSchema('deliveries'),
  number: documentNumberSchema,
  /** None for a note that held no total (its order was not wholly priced). */
  total: z.number().int().min(1).max(TOTAL_MAX).optional(),
  /** What payments left to collect of it when the day closed, as the note held it (`toCollectOf`). */
  collect: z.number().int().min(0).max(TOTAL_MAX).optional(),
});

/** Who closed a day: a person (id, code and name), or the root, which holds no person (no id, no
 * code, its sign-in name). */
export const closerSchema = z.strictObject({
  id: idSchema.nullable(),
  code: codeSchema.nullable(),
  name: nameSchema,
});

/** Why a close is refused for a company that turned reconciling off (`reconcileOn`). */
export const RECONCILE_OFF = 'reconcile-off';

/** A driver's day closed, one a driver a day, final; its `id` is the driver's, the record's place in the
 * day's list of closed days: the delivered requests it covers, what they
 * were to collect, the cash handed in and the difference (handed in minus to collect, below 0 short,
 * above it over). `closedAt` is the BFF's clock when it was closed; no screen shows it. */
export const reconciliationSchema = z
  .strictObject({
    id: idSchema,
    day: daySchema,
    driver: driverSchema,
    requests: z.array(closedRequestSchema).max(REQUESTS_MAX),
    /** The notes the close cancelled, at any of its presses, none where none waited. A day closed before the field has none to read. */
    cancelled: z.array(filedIdSchema('deliveries')).max(REQUESTS_MAX).optional(),
    /** None, with `handedIn` and `difference`, for a day whose delivered notes held no total: none is none, never 0. */
    toCollect: z.number().int().min(0).max(TOTAL_MAX).optional(),
    handedIn: handedInSchema.optional(),
    difference: z.number().int().optional(),
    closedBy: closerSchema,
    closedAt: z.number(),
    schemaVersion: schemaVersionSchema.optional(),
  })
  .refine(
    (day) =>
      (day.toCollect === undefined) === (day.handedIn === undefined) &&
      (day.toCollect === undefined) === (day.difference === undefined),
    { message: 'the sum to collect, the cash and the difference, all or none' },
  );
export type Reconciliation = z.infer<typeof reconciliationSchema>;
/** A closed day as it is read from the store, a copy or an answer: migrated, then read loosely. */
export const closedDaySchema = storedRecordOf(CLOSED_DAY_KIND, reconciliationSchema);

/** A day's deliveries as they are stored, one record a day (`storedListOf`). The copy a browser keeps is
 * the same shape, untouched. */
export const storedDeliveriesSchema = storedOf(storedListOf(deliveryDocSchema));
export type StoredDeliveries = z.infer<typeof storedDeliveriesSchema>;
/** A day's deliveries as a copy holds them: the stored list, and `othersWait` where the person is sent only their own
 * part (`partSent`). Never stored. */
export const deliveriesCopyDataSchema = storedOf(
  storedListOf(deliveryDocSchema).extend({ othersWait: z.boolean().optional() }),
);
export type DeliveriesCopyData = z.infer<typeof deliveriesCopyDataSchema>;
export const deliveriesCopySchema = copyReplyOf(deliveriesCopyDataSchema);
export type DeliveriesCopy = z.infer<typeof deliveriesCopySchema>;

/** A closed day as its day's list keeps it. */
export const closedDocSchema = recordDocOf(closedDaySchema);
/** A delivery day's closed days as they are stored, one record a day, one a driver, apart from the
 * deliveries: the copy a browser keeps is the same shape, untouched. */
export const storedClosedDaysSchema = storedOf(storedListOf(closedDocSchema));
export type StoredClosedDays = z.infer<typeof storedClosedDaysSchema>;
export const closedDaysCopySchema = copyReplyOf(storedClosedDaysSchema);
export type ClosedDaysCopy = z.infer<typeof closedDaysCopySchema>;

/** Closing a driver's day: the requests the page showed (the delivered, and those still waiting) and
 * the cash. A different set from the day as it now is closes nothing. */
export const closeDayRequestSchema = z.strictObject({
  delivered: z.array(filedIdSchema('deliveries')).max(REQUESTS_MAX),
  waiting: z.array(filedIdSchema('deliveries')).max(REQUESTS_MAX),
  /** The cash: given when some delivered note holds a total, left out when none does. */
  handedIn: handedInSchema.optional(),
  /** The sum to collect the page drew beside the cash, compared with the day's and never stored: a payment since moved it.
   * No most of its own: a day that adds up past `TOTAL_MAX` sends that sum, and the server refuses the day with its own reason. */
  shown: z.number().int().min(0).optional(),
});
export type CloseDayRequest = z.infer<typeof closeDayRequestSchema>;

/** One driver's day as a day's requests make it: the delivered, in number order, those still
 * waiting, and the sum to collect (of the delivered notes that hold a total), the one place it is made. A cancelled
 * request is left out. */
export function driverDay(requests: readonly DeliveryRequest[], driverId: string) {
  const mine = requests
    .filter((one) => one.driver.id === driverId)
    .sort((a, b) => numberOrder(a.number, b.number));
  const delivered = mine.filter((one) => one.state === 'delivered');
  const waiting = mine.filter((one) => one.state === 'waiting');
  const toCollect = delivered.reduce((sum, one) => sum + (toCollectOf(one) ?? 0), 0);
  /** Whether some delivered note holds a total: only then is there money to collect and cash to count. */
  const collects = delivered.some((one) => one.total !== undefined);
  return { delivered, waiting, toCollect, collects, tooLarge: toCollect > TOTAL_MAX };
}
type DriverDay = ReturnType<typeof driverDay>;

/** The difference between the cash handed in and what was to be collected. */
export const gapOf = (toCollect: number, handedIn: number) => handedIn - toCollect;

/** The close the page asks for: the requests of the day it shows, and the cash. */
export const closeRequestFor = (day: DriverDay, handedIn?: number): CloseDayRequest => ({
  delivered: day.delivered.map((one) => one.id),
  waiting: day.waiting.map((one) => one.id),
  ...(handedIn === undefined ? {} : { handedIn, shown: day.toCollect }),
});

/** Whether two lists name the same requests, whatever the order. */
export const sameIds = (a: readonly string[], b: readonly string[]) =>
  [...a].sort().join() === [...b].sort().join();

/** The payment a close records for a delivered note: what it had to collect (`toCollectOf`) in cash, on the driver's day, by the closer, from the note. The one place a close's payment is made; `id` is the payment's own. */
export const closePaymentOf = (
  note: Pick<DeliveryRequest, 'id' | 'number' | 'collect'> & { total: number },
  day: string,
  closer: Payment['by'],
  at: number,
  id: string,
): Payment => ({
  id,
  amount: toCollectOf(note)!,
  day,
  method: 'cash',
  by: closer,
  at,
  from: { id: note.id, number: note.number },
});

/** The order with the cash of each of these notes recorded as a payment, the one place a close writes them: a note whose payment the order holds already (cancelled or not) is skipped, so a close pressed again records each once and a payment the office cancelled stays cancelled; an order holding the most payments takes no more, and a note with nothing left to collect records none. The order itself where nothing was added. */
export function withClosePayments(
  order: Order,
  notes: readonly Pick<DeliveryRequest, 'id' | 'number' | 'total' | 'collect'>[],
  day: string,
  closer: Payment['by'],
  at: number,
  newId: () => string,
): Order {
  let next = order;
  for (const note of notes) {
    const held = next.payments ?? [];
    if (note.total === undefined || toCollectOf(note) === 0) continue;
    if (held.some(({ from }) => from?.id === note.id) || held.length >= PAYMENTS_MAX) continue;
    next = withPayment(
      next,
      closePaymentOf({ ...note, total: note.total }, day, closer, at, newId()),
    );
  }
  return next;
}
