import { z } from 'zod';
import { sameValue } from './equal';
import { extraInputSchema, extraSchema } from './extra';
import { type CustomField, dayIsValid, type Numbering } from './fields';
import { flowKeySchema } from './flow-config';
import { DAY_MS, filedIdSchema, idSchema } from './ids';
import {
  type Customer,
  CUSTOMER_KIND,
  customerSchema,
  mapUrlIsValid,
  priceSchema,
  type Product,
  unitSchema,
} from './lists';
import { phoneIsValid } from './phone';
import {
  ADDRESS_MAX,
  bothOrNeither,
  type Point,
  POINT_RULE,
  pointFields,
  pointOf,
  pointSchema,
} from './point';
import { can, layersOf, resolvePermissions } from './permissions';
import { type RecordKind, schemaVersionSchema, storedRecordOf } from './schema-forms';
import { storedOf } from './stored';
import { nameSchema } from './records';
import { QUANTITY_MAX } from './numberText';
import {
  cellsAddUp,
  cellsLess,
  cellsWithin,
  type PickCell,
  pickCellsSchema,
  type Picks,
  picksOf,
  picksSchema,
  sameCells,
} from './picks';
import { quantitySchema, thousandthsOf, wholeThousandths } from './quantity';
import { byCode, codeSchema, type Employee, type StaffSetup } from './staff';
import { copyMovedSchema, copyReplyOf, recordDocOf, storedListOf, tagSchema } from './wire';

/** A day as an order and a request name it: a real `YYYY-MM-DD`, the office's own calendar day,
 * never an instant. */
export const daySchema = z.string().refine(dayIsValid, 'a real day');

/** The day `count` days after (or before, when negative) `day`. */
export const addDays = (day: string, count: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + count * DAY_MS).toISOString().slice(0, 10);

/** The day a time falls on, as the server reads it: its own calendar date, never a device's. */
export const serverDay = (now: number) => new Date(now).toISOString().slice(0, 10);

/** The days the orders' page reads at a time, and the latest days every device asks about: a week. */
export const ORDER_LIST_DAYS = 7;
/** The most lines an order holds, and the largest its total is. */
export const LINES_MAX = 50;
export const TOTAL_MAX = 10 ** 15;

/** How an order's and a request's code is made when the company has set none: `DH-261218-001`, `GH-261218-001`.
 * The prefix holds its own hyphen, as the staff's `NV-` does. */
export const ORDER_NUMBERING: Numbering = { prefix: 'DH-', digits: 3 };
export const REQUEST_NUMBERING: Numbering = { prefix: 'GH-', digits: 3 };

/** A day as a code writes it: `YYYY-MM-DD` as `yymmdd`. */
const yymmdd = (day: string) => day.slice(2, 4) + day.slice(5, 7) + day.slice(8, 10);

/** The code of the `count`th record of a day: the prefix, the day as `yymmdd`, a hyphen and the count, padded to
 * the digits and longer when it outgrows them. */
export const dayCode = ({ prefix, digits }: Numbering, day: string, count: number) =>
  `${prefix}${yymmdd(day)}-${String(count).padStart(digits, '0')}`;

const NEW_CODE = /(\d{6})-(\d{1,9})$/;
const OLD_CODE = /^(?:DH|GH)-(\d{5,})$/;

/** The number of a code of the new shape made on `day`, else 0: read from the right, so a prefix with
 * digits or hyphens never confuses it. */
export const dayNumberIn = (code: string, day: string) => {
  const found = NEW_CODE.exec(code);
  return found && found[1] === yymmdd(day) ? Number(found[2]) : 0;
};

const NAMED_CODE = /(\d{6})-\d{0,9}$/;
const NAMED_DAY = /(?:^|\D)(\d{6})$/;

/** The day a typed code names, else none: one word that ends as a code of the new shape does (`DH-261029-001`,
 * `261029-003`, `261029-`) or in the six figures of its day (`DH-261029`, `261029`), read from the right and only a real
 * day, in this century. A name, a phone, an old code or two words name none. */
export const codeDayOf = (typed: string) => {
  const text = typed.trim();
  if (/\s/.test(text)) return undefined;
  const six = (NAMED_CODE.exec(text) ?? NAMED_DAY.exec(text))?.[1];
  if (!six) return undefined;
  const day = `20${six.slice(0, 2)}-${six.slice(2, 4)}-${six.slice(4)}`;
  return dayIsValid(day) ? day : undefined;
};

/** The next number of a kind on a day in the day's list: past the list's kept count and past the
 * highest number its records hold, so a list written without its count never gives one twice. */
export const nextDayNumber = (
  list: {
    numbering?: Record<string, number> | undefined;
    records: { record: { number: string } }[];
  },
  kind: string,
  day: string,
) =>
  Math.max(
    list.numbering?.[kind] ?? 0,
    ...list.records.map(({ record }) => dayNumberIn(record.number, day)),
  ) + 1;

/** The order of two codes, of either shape: an old code before any new one, then the day, then the number
 * as a number, then the text. */
export const numberOrder = (a: string, b: string) => {
  const read = (code: string): [number, string, number] => {
    const found = NEW_CODE.exec(code);
    if (found) return [1, found[1], Number(found[2])];
    const old = OLD_CODE.exec(code);
    return [0, '', old ? Number(old[1]) : 0];
  };
  const [aKind, aDay, aNumber] = read(a);
  const [bKind, bDay, bNumber] = read(b);
  return aKind - bKind || aDay.localeCompare(bDay) || aNumber - bNumber || a.localeCompare(b);
};

/** An order's or a request's code, of the new shape or the old (`DH-00042`, kept as made). */
export const documentNumberSchema = z
  .string()
  .regex(/^(?:[A-Z0-9-]{0,10}\d{6}-\d{1,9}|(?:DH|GH)-\d{5,})$/);

/** A person the office may name as a driver, as an order and a request keep them. */
export const driverSchema = z.strictObject({ id: idSchema, code: codeSchema, name: nameSchema });
export type Driver = z.infer<typeof driverSchema>;

/** The people the office may name as a driver, in code order: not left, and allowed to deliver by their
 * layers; the company's owner, its first person, always. Where a department of the company holds the right
 * in its own layer, a person with no department is none of them, the owner without one too: the company has
 * said who delivers by department. Where none holds it, nothing of that applies. The app works them out
 * from the staff's copy, and the server asks the same before it writes one on an order. */
export const driversOf = (
  setup: Pick<StaffSetup, 'base' | 'departments' | 'positions'>,
  people: readonly Employee[],
): Driver[] => {
  const byDepartment = setup.departments.some(
    ({ permissions }) => permissions['deliveries.canDeliver'] === true,
  );
  return people
    .filter(
      (person) =>
        !person.archived &&
        !(byDepartment && !person.department) &&
        can(
          {
            root: person.owner === true,
            permissions: resolvePermissions(
              layersOf(setup, {
                departmentId: person.department?.id,
                positionId: person.position?.id,
                own: person.permissions,
              }),
            ),
          },
          'deliveries.canDeliver',
        ),
    )
    .map(({ id, code, name }) => ({ id, code, name }))
    .sort(byCode);
};

/** The amount of a line in whole đồng: the whole part of the quantity times the price, plus the
 * thousandths' share of the price rounded half up, never under 1. The two are counted apart so that
 * no large sum passes what a number holds exactly. */
export function amountOf(price: number, quantity: number): number {
  const thousandths = thousandthsOf(quantity);
  const whole = Math.floor(thousandths / 1000);
  const rest = thousandths - whole * 1000;
  return Math.max(1, whole * price + Math.floor((price * rest + 500) / 1000));
}

/** The forms an order and a delivery request have had (`schema-forms.ts`, `kinds.ts`). Each holds its
 * customer as at the order, migrated by the customer's own version. A line holds the product's values with
 * no version of its own, so a change of a product's `code`, `name`, `unit` or `price` is a form of these
 * two as well as of the product's. */
export const ORDER_KIND: RecordKind = {
  forms: [
    { version: '20261215-1328-5e7b', migrate: null },
    // A walk-in buyer: a second shape of `customer`, which holds no customer's form, so a later customer
    // form's migration gives nothing to a copy marked `walkIn`.
    { version: '20261219-1612-d4a9', migrate: null },
    // A price optional: a line's `price` and `amount` both or neither, the total held where every line holds one.
    { version: '20261220-1630-3b7d', migrate: null },
    // A line may say how its quantity is made up (`picks`): a page of before would save the order without them.
    { version: '20261228-0004-3165', migrate: null },
    // No line at all, and the customer's `message`: a page of before would save the order without the message.
    { version: '20261230-0904-2f2c', migrate: null },
    // Who made an order whose message names a photo (`madeBy`): a page of before would save the order without it.
    { version: '20261230-1027-5bec', migrate: null },
    // The link says where what is left goes (`after`): a page of before would save the order without it.
    { version: '20261231-1733-94bf', migrate: null },
    // A walk-in buyer with no name is marked (`unnamed`): a page of before would save the order without the mark.
    { version: '20270101-1458-f06e', migrate: null },
    // The goods counted (`count`) and what the customer went without (`givenUp`): a page of before would give more
    // than is there.
    { version: '20270102-1008-c04a', migrate: null },
  ],
  holds: { customer: CUSTOMER_KIND },
};
export const REQUEST_KIND: RecordKind = {
  forms: [
    { version: '20261215-1552-a7e1', migrate: null },
    { version: '20261219-1612-e6b3', migrate: null },
    { version: '20261220-1630-8e2a', migrate: null },
    { version: '20261228-0004-f426', migrate: null },
    { version: '20261230-0904-6239', migrate: null },
    // The mark says what changed (`corrected.what`): a page of before would save the note without it.
    { version: '20261230-1045-df44', migrate: null },
    // A walk-in buyer with no name is marked (`unnamed`).
    { version: '20270101-1458-1d2b', migrate: null },
  ],
  holds: { customer: CUSTOMER_KIND },
};

/** A line as saved: the product as it was at the save, the quantity, and the amount. A product with no price
 * makes a line with neither: none is none, never 0. */
export const orderLineSchema = z
  .strictObject({
    productId: idSchema,
    code: codeSchema,
    name: nameSchema,
    unit: unitSchema,
    price: priceSchema.optional(),
    quantity: quantitySchema,
    amount: z.number().int().min(1).max(TOTAL_MAX).optional(),
    /** How the quantity is made up, where it was picked by the product's own fields; none for any other line. */
    picks: picksSchema.optional(),
  })
  .refine((line) => (line.price === undefined) === (line.amount === undefined), {
    path: ['amount'],
    error: 'a price and its amount, both or neither',
  })
  .refine((line) => cellsAddUp(line.picks?.cells, line.quantity), {
    path: ['picks'],
    error: 'cells that add up to the quantity',
  });
export type OrderLine = z.infer<typeof orderLineSchema>;

/** The total of lines: their amounts added where every line holds one, else none; none too where there is no line. */
export function totalOf(lines: readonly OrderLine[]): number | undefined {
  if (lines.length === 0) return undefined;
  let total = 0;
  for (const line of lines) {
    if (line.amount === undefined) return undefined;
    total += line.amount;
  }
  return total;
}

/** Whether a total is held exactly when every line is priced: what an order and a delivery are stored as. */
const totalMatchesLines = (one: { lines: readonly OrderLine[]; total?: number | undefined }) =>
  (one.total === undefined) === (totalOf(one.lines) === undefined);
const TOTAL_RULE = { path: ['total'], error: 'a total exactly when every line is priced' };

/** A line with another quantity and, where it holds a price, another amount; a line with none keeps none. A picked
 * line takes the `cells` of that quantity, and keeps its own where the quantity stays; its picks go where neither adds
 * up: never cells that do not. */
const requantified = (
  line: OrderLine,
  quantity: number,
  amount: number | undefined,
  cells?: PickCell[],
): OrderLine => {
  const { amount: _was, picks, ...rest } = line;
  const made = cells ?? (quantity === line.quantity ? picks?.cells : undefined);
  return {
    ...rest,
    quantity,
    ...(amount === undefined ? {} : { amount }),
    ...(picks && made && cellsAddUp(made, quantity)
      ? { picks: { fields: picks.fields, cells: made } }
      : {}),
  };
};

export const ORDER_STATES = ['draft', 'confirmed', 'fulfilled', 'cancelled'] as const;
export const orderStateSchema = z.enum(ORDER_STATES);
export type OrderState = z.infer<typeof orderStateSchema>;

/** One product and how much of it, as a part of an order's goods names it. */
const goodsPartSchema = z.strictObject({ productId: z.string(), quantity: z.number() });

/** The live request an order names (waiting or delivered): where to find it, and who carries it. */
export const requestLinkSchema = z.strictObject({
  id: filedIdSchema('deliveries'),
  number: documentNumberSchema,
  day: daySchema,
  driver: driverSchema,
  /** The status the order stood at when it was given, which it goes back to when only a part of it is delivered; none is the stage's own. */
  from: flowKeySchema.optional(),
  /** Where the company says what is left goes once a part is delivered, as it said at the give; in place of `from` then. */
  after: flowKeySchema.optional(),
  /** The part this delivery carries, where it is less than the whole rest: the lines of the order set at the order's own word while the rest is held at the word of `from`; none is the whole rest. */
  part: z.array(goodsPartSchema).max(LINES_MAX).optional(),
  /** Set where the give took the order to the company's given step: a note cancelled then takes it back to `from`; none is a give that left the order's step as it was. */
  landed: z.literal(true).optional(),
});
export type RequestLink = z.infer<typeof requestLinkSchema>;

/** The most parts an order is delivered in. */
export const PARTS_MAX = 20;

/** A part of an order delivered: the delivery it went in, and its lines as that delivery carried them. */
export const deliveredPartSchema = z.strictObject({
  id: filedIdSchema('deliveries'),
  number: documentNumberSchema,
  day: daySchema,
  lines: z.array(orderLineSchema).min(1).max(LINES_MAX),
});
export type DeliveredPart = z.infer<typeof deliveredPartSchema>;

/** The most returns a fulfilled order keeps. */
export const RETURNS_MAX = 20;

/** A quantity of goods a customer brought back, from 0 (nothing of it is good), whole in thousandths. */
const goodQuantitySchema = z
  .number()
  .min(0)
  .max(QUANTITY_MAX)
  .refine(wholeThousandths, 'at most three figures after the comma');

/** A line of a customer's return: the product, how much came back and how much of that is still good. */
export const returnLineSchema = z
  .strictObject({ productId: idSchema, quantity: quantitySchema, good: goodQuantitySchema })
  .refine(
    (line) => thousandthsOf(line.good) <= thousandthsOf(line.quantity),
    'no more good than returned',
  );
export type ReturnLine = z.infer<typeof returnLineSchema>;

/** A return a customer made of a fulfilled order, kept on it: its page's id (none on one stored before it had one), when,
 * by whom it was recorded and its lines. */
export const orderReturnSchema = z.strictObject({
  id: idSchema.optional(),
  at: z.number(),
  by: z.strictObject({ id: idSchema.nullable(), code: codeSchema.nullable(), name: nameSchema }),
  lines: z.array(returnLineSchema).min(1).max(LINES_MAX),
});
export type OrderReturn = z.infer<typeof orderReturnSchema>;

/** The most payments an order keeps: the closes of its parts and those recorded by hand. */
export const PAYMENTS_MAX = 40;

/** How a payment was made. */
export const PAYMENT_METHODS = ['cash', 'transfer'] as const;
export const paymentMethodSchema = z.enum(PAYMENT_METHODS);
export type PaymentMethod = z.infer<typeof paymentMethodSchema>;

/** The most characters of why something was cancelled. */
export const CANCEL_REASON_MAX = 200;

/** The person who recorded or cancelled a payment, as a record names a person (the root holds no id and no code). */
const paymentPersonSchema = z.strictObject({
  id: idSchema.nullable(),
  code: codeSchema.nullable(),
  name: nameSchema,
});

/** A sum taken against an order: its amount, the day it was taken, how, who recorded it (and when, on the server's
 * clock), a note, the delivery whose close recorded it where a driver's day did, and when and by whom it was cancelled
 * (a payment is never taken out, only cancelled, so the order keeps what was said). Its `id` is made by the page at the
 * first press, so a press again is the same payment. */
export const paymentSchema = z.strictObject({
  id: idSchema,
  amount: z.number().int().min(1).max(TOTAL_MAX),
  day: daySchema,
  method: paymentMethodSchema,
  by: paymentPersonSchema,
  at: z.number(),
  note: z.string().trim().min(1).max(500).optional(),
  from: z
    .strictObject({ id: filedIdSchema('deliveries'), number: documentNumberSchema })
    .optional(),
  cancelled: z
    .strictObject({
      at: z.number(),
      by: paymentPersonSchema,
      reason: z.string().trim().min(1).max(CANCEL_REASON_MAX).optional(),
    })
    .optional(),
});
export type Payment = z.infer<typeof paymentSchema>;

/** The most memos an order keeps. */
export const MEMOS_MAX = 50;

/** A memo staff left on an order: its id is the page's, so a press again is the same memo, its writer and when
 * (on the server's clock). It stands beside the order's record, never inside it (`order-memos.ts`). */
export const orderMemoSchema = z.strictObject({
  id: idSchema,
  at: z.number(),
  by: paymentPersonSchema,
  text: z.string().trim().min(1).max(500),
});
export type OrderMemo = z.infer<typeof orderMemoSchema>;

/** Why an order or a delivery was cancelled, as the person gave it in their own words. */
export const cancelReasonSchema = z.string().trim().min(1).max(CANCEL_REASON_MAX);

/** That an order was put right (its lines, its note) or its delivery moved to another day while it waited, for the
 * person who acts next to read and press "understood": when, and by whom (a name, as the history keeps it). */
export const correctedSchema = z.strictObject({ at: z.number(), by: z.string().min(1).max(200) });
export type Corrected = z.infer<typeof correctedSchema>;

/** A delivery note's mark, which says besides when each thing its driver reads last changed: its day, or its goods.
 * A mark stored before holds no `what`, and is not shown. */
export const noteCorrectedSchema = correctedSchema.extend({
  what: z.strictObject({ day: z.number().optional(), goods: z.number().optional() }).optional(),
});

/** The most characters of the customer's own words an order forwards, and the most pictures of them. */
export const MESSAGE_MAX = 4000;
export const MESSAGE_PHOTOS_MAX = 10;
const messageTextSchema = z.string().trim().min(1).max(MESSAGE_MAX);

/** What the customer sent, forwarded whole to whoever prepares the order: their words with the line breaks kept, the
 * ids of their pictures, or both. */
export const messageSchema = z
  .strictObject({
    text: messageTextSchema.optional(),
    photos: z
      .array(idSchema)
      .min(1)
      .max(MESSAGE_PHOTOS_MAX)
      .refine((ids) => new Set(ids).size === ids.length, 'a photo once')
      .optional(),
  })
  .refine((one) => one.text !== undefined || one.photos !== undefined, 'a text or a photo');
export type OrderMessage = z.infer<typeof messageSchema>;

/** A record with its message set, replaced or, for `null`, taken off; `undefined` leaves the one it holds. */
export function messagedAs<T extends { message?: OrderMessage }>(
  held: T,
  message: OrderMessage | null | undefined,
): T {
  if (message === undefined) return held;
  const { message: _was, ...rest } = held;
  return (message === null ? rest : { ...rest, message }) as T;
}

/** The office's line for the warehouse and the driver ("call before delivering"), trimmed and never empty. */
export const NOTE_MAX = 500;
export const noteSchema = z.string().trim().min(1).max(NOTE_MAX);

/** A record with its note set, replaced or, for `''`, taken off; `undefined` leaves the one it holds. */
export function notedAs<T extends { note?: string }>(held: T, note: string | undefined): T {
  if (note === undefined) return held;
  const { note: _was, ...rest } = held;
  return (note === '' ? rest : { ...rest, note }) as T;
}

/** A delivery with its driver's memo set or, for `''`, taken off; the delivery itself where it says that already. */
export function driverNotedAs<T extends { driverNote?: string }>(held: T, memo: string): T {
  if ((held.driverNote ?? '') === memo) return held;
  const { driverNote: _was, ...rest } = held;
  return (memo === '' ? rest : { ...rest, driverNote: memo }) as T;
}

/** A delivery with the point of its address set; the delivery itself where it holds that point already. */
export function pointedAs<T extends { customer: OrderCustomer }>(held: T, point: Point): T {
  const now = pointOf(held.customer.extra);
  if (now?.lat === point.lat && now.lng === point.lng) return held;
  return {
    ...held,
    customer: { ...held.customer, extra: { ...held.customer.extra, ...point } },
  };
}

/** A record as the log may hold it: without the driver's memo and without the text of the customer's message, whose
 * words are in no log; the ids of its pictures stay. */
export function withoutDriverNote(record: unknown): unknown {
  if (typeof record !== 'object' || record === null) return record;
  if (!('driverNote' in record) && !('message' in record)) return record;
  const { driverNote: _memo, message, ...rest } = record as Record<string, unknown>;
  const { text: _words, ...kept } = (message ?? {}) as Record<string, unknown>;
  return Object.keys(kept).length === 0 ? rest : { ...rest, message: kept };
}

/** What a refusal marks when an order's own date is outside what `orderableOn` allows. */
export const ORDER_DATE_REFUSED = 'order-date';

/** What a refusal marks when an order's planned delivery day is outside what `plannableOn` allows. */
export const DELIVER_DATE_REFUSED = 'deliver-date';

/** How many days before the day an order is typed in its own date may be. */
export const ORDER_BEHIND_DAYS = 7;

/** How many days after the day an order is typed in its own date may be. */
export const ORDER_AHEAD_DAYS = 1;

/** Whether an order typed in on `madeDay` may be dated `day`: from `ORDER_BEHIND_DAYS` before it to `ORDER_AHEAD_DAYS`
 * after it. The one judge, for the server, the fake and the date box. */
export const orderableOn = (madeDay: string, day: string) =>
  dayIsValid(day) &&
  day <= addDays(madeDay, ORDER_AHEAD_DAYS) &&
  day >= addDays(madeDay, -ORDER_BEHIND_DAYS);

/** Whether an order typed in on `madeDay` and dated `orderDay` may plan its delivery for `day`: from its own date to
 * `SEND_AHEAD_DAYS` after the day it is typed in, so the plan always fits the send (`sendableOn`). */
export const plannableOn = (madeDay: string, orderDay: string, day: string) =>
  dayIsValid(day) && day >= orderDay && day <= addDays(madeDay, SEND_AHEAD_DAYS);

/** The date an order was placed: its own, else the day it was typed in. The one way a screen reads "Ngày đặt". */
export const orderDayOf = (order: Pick<Order, 'day' | 'orderedOn'>) => order.orderedOn ?? order.day;

/** What a delivery keeps of its order: its id, its day, its own date and its urgent flag where held, its number
 * and, where `noted` holds any (`noteFieldsOf`), the values of its own fields the note carries. */
export const requestOrderOf = (
  order: Pick<Order, 'id' | 'day' | 'orderedOn' | 'urgent' | 'number'>,
  noted?: Record<string, unknown>,
): DeliveryRequest['order'] => ({
  id: order.id,
  day: order.day,
  ...(order.orderedOn === undefined ? {} : { orderedOn: order.orderedOn }),
  ...(order.urgent === undefined ? {} : { urgent: order.urgent }),
  number: order.number,
  ...(noted === undefined ? {} : { extra: noted }),
});

/** An order with the dates a save sent set: `orderedOn` stored only where it is not the day typed in. Left out, the
 * stored one stays. */
export function datedAs(
  held: Order,
  body: Pick<SaveOrderRequest, 'orderedOn' | 'deliverOn'>,
): Order {
  let next = held;
  if (body.orderedOn !== undefined) {
    const { orderedOn: _was, ...rest } = next;
    next = body.orderedOn === held.day ? rest : { ...rest, orderedOn: body.orderedOn };
  }
  if (body.deliverOn !== undefined) {
    const { deliverOn: _was, ...rest } = next;
    next = body.deliverOn === '' ? rest : { ...rest, deliverOn: body.deliverOn };
  }
  return next;
}

/** A walk-in buyer ("Khách lẻ") as an order or a delivery keeps them: no record behind it, so no id and no code. The
 * phone, the address and the map link are in `extra` (`phone`, `address`, `mapUrl`), where a customer's copy holds them. */
export const walkInSchema = z.strictObject({
  walkIn: z.literal(true),
  name: nameSchema,
  /** The buyer gave no name: `name` is the one the form wrote from the phone. */
  unnamed: z.literal(true).optional(),
  extra: extraSchema,
  schemaVersion: schemaVersionSchema.optional(),
});
export type WalkIn = z.infer<typeof walkInSchema>;

/** What an order's or a delivery's `customer` holds: a customer's copy, or a walk-in buyer. */
export const orderCustomerSchema = z.union([customerSchema, walkInSchema]);
export type OrderCustomer = z.infer<typeof orderCustomerSchema>;

/** Whether a copy is a walk-in buyer's. */
export const isWalkIn = (customer: OrderCustomer): customer is WalkIn => 'walkIn' in customer;

/** Whether a copy is a walk-in buyer who gave no name. */
export const isUnnamed = (customer: OrderCustomer) =>
  isWalkIn(customer) && customer.unnamed === true;

/** The id of the customer a copy was made from, or null for a walk-in buyer (no record). */
export const customerIdOf = (customer: OrderCustomer): string | null =>
  isWalkIn(customer) ? null : customer.id;

/** The delivery's copy of an order's customer or buyer, with the address, the map link and the point chosen at the send; a place with no link or no point takes the copy's away. The order's own copy is not changed. */
export const withPlace = (
  customer: OrderCustomer,
  place: { address: string; mapUrl?: string | undefined; lat?: number; lng?: number } | undefined,
): OrderCustomer => {
  if (place === undefined) return customer;
  const { mapUrl: _gone, lat: _lat, lng: _lng, ...extra } = customer.extra;
  return {
    ...customer,
    extra: {
      ...extra,
      address: place.address,
      ...(place.mapUrl ? { mapUrl: place.mapUrl } : {}),
      ...pointOf(place),
    },
  };
};

/** A walk-in buyer as a save names them: the name, and the phone, the address, its map link and its point when typed (a phone typed is checked). */
export const walkInRequestSchema = z
  .strictObject({
    name: nameSchema,
    /** No name was given: `name` is written from the phone, which is then asked for. Taken only where the company says so (`walksInUnnamed`). */
    unnamed: z.literal(true).optional(),
    phone: z.string().refine(phoneIsValid, 'a phone').optional(),
    address: z.string().trim().max(ADDRESS_MAX).optional(),
    mapUrl: z.string().refine(mapUrlIsValid, 'a Google Maps link').optional(),
    ...pointFields,
  })
  .refine(bothOrNeither, POINT_RULE)
  .refine((buyer) => !buyer.unnamed || buyer.phone !== undefined, {
    path: ['phone'],
    error: 'a phone for a buyer with no name',
  });
export type WalkInRequest = z.infer<typeof walkInRequestSchema>;

/** The copy an order keeps of a walk-in buyer: the one function for the server and the fake. */
export function walkInCopyOf(request: WalkInRequest): WalkIn {
  const extra: Record<string, unknown> = {};
  if (request.phone) extra['phone'] = request.phone;
  if (request.address) extra['address'] = request.address;
  if (request.address && request.mapUrl) extra['mapUrl'] = request.mapUrl;
  if (request.address) Object.assign(extra, pointOf(request));
  return {
    walkIn: true,
    name: request.name,
    ...(request.unnamed ? { unnamed: true as const } : {}),
    extra,
  };
}

/** The longest a carrier's name and its tracking code are. */
export const CARRIER_MAX = 80;
export const CARRIER_CODE_MAX = 60;

/** An order sent with a carrier outside the company: the carrier's name and, where it has one, its tracking code. */
export const carrierOutsideSchema = z.strictObject({
  how: z.literal('carrier'),
  carrier: z.string().trim().min(1).max(CARRIER_MAX),
  code: z.string().trim().min(1).max(CARRIER_CODE_MAX).optional(),
});

/** How an order left with no company delivery ("Giao ngoài"): handed over at the counter, or with a carrier. */
export const outsideSchema = z.discriminatedUnion('how', [
  z.strictObject({ how: z.literal('counter') }),
  carrierOutsideSchema,
]);
export type Outside = z.infer<typeof outsideSchema>;

/** A line as a save or a correction asks it: the product and the quantity, and where it was picked, its cells, which
 * add up to it. The words of the cells are the server's, from the settings. */
const askedLineSchema = z
  .strictObject({
    productId: idSchema,
    quantity: quantitySchema,
    cells: pickCellsSchema.optional(),
  })
  .refine((line) => cellsAddUp(line.cells, line.quantity), {
    path: ['cells'],
    error: 'cells that add up to the quantity',
  });
export type AskedLine = z.infer<typeof askedLineSchema>;

/** The lines a save or a correction asks: each product once. */
const askedLinesSchema = z
  .array(askedLineSchema)
  .max(LINES_MAX)
  .refine(
    (lines) => new Set(lines.map((line) => line.productId)).size === lines.length,
    'a product once',
  );

/** How the customer answered a shortage: given what is there now, waiting for all, or going without the rest. */
export const SHORT_ANSWERS = ['part', 'wait', 'drop'] as const;
export const shortAnswerSchema = z.enum(SHORT_ANSWERS);
export type ShortAnswer = z.infer<typeof shortAnswerSchema>;

/** The goods of an order counted (`goods-count.ts`): when and by whom, what is missing of what was left to deliver
 * (empty: all there; emptied too once the customer went without it) and the customer's answer, none yet. */
export const orderCountSchema = z.strictObject({
  at: z.number(),
  by: z.strictObject({ id: idSchema.nullable(), name: nameSchema }),
  short: askedLinesSchema,
  answer: shortAnswerSchema.optional(),
});
export type OrderCount = z.infer<typeof orderCountSchema>;

/** What the customer went without of one product, and never a price. */
export const givenUpSchema = z.strictObject({
  productId: idSchema,
  code: codeSchema,
  name: nameSchema,
  unit: unitSchema,
  quantity: quantitySchema,
  picks: picksSchema.optional(),
});
export type GivenUp = z.infer<typeof givenUpSchema>;

/** An order: its customer as at the order, the lines and total priced by the app, and its live
 * request (none for a draft, a cancelled order, or a confirmed one whose request was cancelled). A
 * fulfilled order keeps its delivered request. */
export const orderSchema = z
  .strictObject({
    id: filedIdSchema('orders'),
    number: documentNumberSchema,
    day: daySchema,
    state: orderStateSchema,
    /** The company's own status inside the state; none is the state's own. */
    status: flowKeySchema.optional(),
    /** Where the order's goods are when its company keeps stock: set aside or gone; none is nothing done. Written by the flow alone. */
    goods: z.enum(['held', 'out']).optional(),
    /** Where the lines of the order not on their way are while a part is on its way: set aside or gone; none is nothing done. Written by the flow alone. */
    restGoods: z.enum(['held', 'out']).optional(),
    /** The lines that left the warehouse for good, the parts delivered while the company kept stock. Written by the flow alone. */
    goodsOut: z
      .array(z.strictObject({ item: z.string(), quantity: z.number() }))
      .max(LINES_MAX)
      .optional(),
    customer: orderCustomerSchema,
    /** None at all is an order with no products typed, whose `message` says what the customer wants. */
    lines: z.array(orderLineSchema).max(LINES_MAX),
    /** The customer's own words and pictures, as they were forwarded. */
    message: messageSchema.optional(),
    /** Held exactly when every line is priced. */
    total: z.number().int().min(1).max(TOTAL_MAX).optional(),
    request: requestLinkSchema.nullable(),
    /** Why it was cancelled, written by the cancel; none for one cancelled before reasons or by the day's close. */
    cancelReason: cancelReasonSchema.optional(),
    /** The office's note for the warehouse and the driver, copied to the delivery at each give. */
    note: noteSchema.optional(),
    /** The date the customer placed the order, where it is not the day it was typed in (`day`); none is `day`. Read through `orderDayOf`. */
    orderedOn: daySchema.optional(),
    /** That a person marked the order urgent; none is not urgent. Shown while the order is open. Read through `orderOpen`. */
    urgent: z.literal(true).optional(),
    /** How the order left with no company delivery (counter or outside carrier); none for one that did not. Dropped by the reopen. */
    outside: outsideSchema.optional(),
    /** The day the office plans to deliver, chosen on the form while the order is a draft; none is none. The send window opens on it. */
    deliverOn: daySchema.optional(),
    /** The order this one was copied from: its id, with its number kept as a memo; none for an order made new. */
    copiedFrom: z
      .strictObject({ id: filedIdSchema('orders'), number: documentNumberSchema })
      .optional(),
    /** The delivery of a confirmed order that was cancelled, why, and the day it was for (none for one lost before the day was kept): cleared when the order is given again. */
    dropped: z
      .strictObject({
        number: documentNumberSchema,
        reason: cancelReasonSchema.optional(),
        day: daySchema.optional(),
      })
      .optional(),
    /** That the order was corrected while no delivery was live, until its next person has read it. Written by the corrections alone. */
    corrected: correctedSchema.optional(),
    /** The parts of the order delivered, one a delivery; none for an order delivered whole in one, or not yet. Written by the flow alone. */
    delivered: z.array(deliveredPartSchema).max(PARTS_MAX).optional(),
    /** The goods of the order left the warehouse and have not been received back: its delivery or the order itself was cancelled while they were out. They stay out whatever the status says, until "received back" clears this. Written by the flow alone. */
    returning: z.literal(true).optional(),
    /** The goods counted at the company's counting step, until a part is delivered or the goods change. */
    count: orderCountSchema.optional(),
    /** What the customer went without of a shortage, taken off the lines. */
    givenUp: z.array(givenUpSchema).max(LINES_MAX).optional(),
    /** The goods customers brought back after the delivery, oldest first; none for an order that nobody returned. The order stays fulfilled. Written by the return alone. */
    returns: z.array(orderReturnSchema).max(RETURNS_MAX).optional(),
    /** The sums taken against the order, oldest first; none for an order nobody paid. Its state is worked out from them (`paymentStateOf`). Written by the payment routes and the close of a driver's day alone. */
    payments: z.array(paymentSchema).max(PAYMENTS_MAX).optional(),
    /** The order's payment state alone, sent in place of `total` and `payments` to a person who is sent no price (`withheldFrom`); never stored, never written by a request. Read through `paymentStateOf` and `paymentStateShown`. */
    paid: z.enum(['unpaid', 'partial', 'paid']).optional(),
    /** The server's day at the confirm, for the order's goods held with no driver and day (`confirmFirst`); none for one confirmed before. */
    confirmedOn: daySchema.optional(),
    madeAt: z.number(),
    /** The person who made it, written only where the add's message named a photo: they may send its photos while it
     * is a draft. None for any other order, and for the account's owner with no person. */
    madeBy: idSchema.optional(),
    extra: extraSchema,
    schemaVersion: schemaVersionSchema.optional(),
  })
  .refine(totalMatchesLines, TOTAL_RULE);
export type Order = z.infer<typeof orderSchema>;

export const REQUEST_STATES = ['waiting', 'delivered', 'cancelled'] as const;
export const requestStateSchema = z.enum(REQUEST_STATES);
export type RequestState = z.infer<typeof requestStateSchema>;

/** A delivery request: the order it was made from, its customer and lines as at the order, and the
 * total to collect. `deliveredAt` is the BFF's clock when the driver marked it delivered, which every
 * delivered one holds. */
export const deliveryRequestSchema = z
  .strictObject({
    id: filedIdSchema('deliveries'),
    number: documentNumberSchema,
    day: daySchema,
    state: requestStateSchema,
    status: flowKeySchema.optional(),
    driver: driverSchema,
    order: z.strictObject({
      id: filedIdSchema('orders'),
      day: daySchema,
      /** The order's own date where it is not its filing day (`day`), as the order holds it: the move's first day reads it through `orderDayOf`. */
      orderedOn: daySchema.optional(),
      /** The order's urgent flag as it was when the delivery was made, or last set while it waited. */
      urgent: z.literal(true).optional(),
      number: documentNumberSchema,
      /** The values of the order's own fields ticked "on the note" (`noteFieldsOf`), copied as the delivery was
       * made and written again while it waits; none where there is none. */
      extra: extraInputSchema.optional(),
    }),
    customer: orderCustomerSchema,
    lines: z.array(orderLineSchema).max(LINES_MAX),
    /** The order's message, copied at the give only where the order then had no line. */
    message: messageSchema.optional(),
    /** The order's total as it was given: held where every line is priced, and sent without them to a person who collects but sees no price (`withheldFrom`). */
    total: z.number().int().min(1).max(TOTAL_MAX).optional(),
    /** What is left to collect where payments taken by hand lowered it: written only below `total`, absent is `total`. Read through `toCollectOf`, written by `withToCollect`. */
    collect: z.number().int().min(0).max(TOTAL_MAX).optional(),
    madeAt: z.number(),
    deliveredAt: z.number().optional(),
    /** Why it was cancelled: its own cancel's, or its order's. */
    cancelReason: cancelReasonSchema.optional(),
    /** Its own driver could not make it: written by the driver's report alone, none on a delivery cancelled in any other way. */
    failed: z.literal(true).optional(),
    /** Cancelled by the close of its driver's day: written by the close alone, and what the closed day names. */
    byClose: z.literal(true).optional(),
    /** A mark an earlier release wrote, which nothing reads: kept so that a note stored with it is read. */
    first: z.literal(true).optional(),
    /** The order's note as it was when the order was given. */
    note: noteSchema.optional(),
    /** The office's memo for this delivery's driver, its own: a correction of the order never touches it. */
    driverNote: noteSchema.optional(),
    /** Who marked it delivered in its driver's place, where the company lets the office (a null id for the account's owner with no person); none for one its driver delivered. */
    markedBy: z.strictObject({ id: idSchema.nullable(), name: nameSchema }).optional(),
    /** That the order was corrected, or this delivery moved to another day, while it waited: written by `markedNote` alone,
     * and gone where the note is given to another driver. */
    corrected: noteCorrectedSchema.optional(),
    extra: extraSchema,
    schemaVersion: schemaVersionSchema.optional(),
  })
  .refine(
    (one) => one.state !== 'delivered' || one.deliveredAt !== undefined,
    'when it was delivered',
  );
export type DeliveryRequest = z.infer<typeof deliveryRequestSchema>;

/** A customer as an order or a request kept them, with an empty phone or address filled from the
 * customer's record as it is now: a place the copy already holds is never changed, and with no record
 * (the customer deleted since) the copy is returned as it is. The one function for the screen, the fake
 * and the server. */
export function filledFrom<C extends OrderCustomer>(
  copy: C,
  record: Customer | null | undefined,
): C {
  if (!record || isWalkIn(copy)) return copy;
  const extra: Record<string, unknown> = { ...copy.extra };
  for (const place of ['phone', 'address'] as const) {
    const held = copy.extra[place];
    const now = record.extra[place];
    if ((typeof held !== 'string' || held === '') && typeof now === 'string' && now !== '') {
      extra[place] = now;
      // The map link and the point come with the address they fill, never beside another address.
      if (place === 'address') {
        const { mapUrl } = record.extra;
        if (typeof mapUrl === 'string' && mapUrl !== '') extra['mapUrl'] = mapUrl;
        else delete extra['mapUrl'];
        delete extra['lat'];
        delete extra['lng'];
        Object.assign(extra, pointOf(record.extra));
      }
    }
  }
  return { ...copy, extra };
}

/** What of each line of an order is still to deliver: the line with its quantity and amount less what its parts took,
 * a picked line with what is left of each cell; a line delivered whole is not named. Worked in thousandths, so that no
 * figure drifts. */
export function restOf(order: Pick<Order, 'lines' | 'delivered'>): OrderLine[] {
  const none = { thousandths: 0, amount: 0, cells: [] as PickCell[] };
  const taken = new Map<string, typeof none>();
  for (const part of order.delivered ?? []) {
    for (const { productId, quantity, amount, picks } of part.lines) {
      const was = taken.get(productId) ?? none;
      taken.set(productId, {
        thousandths: was.thousandths + thousandthsOf(quantity),
        amount: was.amount + (amount ?? 0),
        cells: [...was.cells, ...(picks?.cells ?? [])],
      });
    }
  }
  return order.lines.flatMap((line) => {
    const took = taken.get(line.productId) ?? none;
    const left = thousandthsOf(line.quantity) - took.thousandths;
    return left > 0
      ? [
          requantified(
            line,
            left / 1000,
            line.amount === undefined ? undefined : line.amount - took.amount,
            line.picks && cellsLess(line.picks.cells, took.cells),
          ),
        ]
      : [];
  });
}

/** A product and a quantity of it, no price. */
export type Quantity = { productId: string; quantity: number };

/** What the parts of an order delivered took of each product, one line a product, in the order's own order. */
export function deliveredOf(order: Pick<Order, 'lines' | 'delivered'>): Quantity[] {
  const taken = new Map<string, number>();
  for (const part of order.delivered ?? []) {
    for (const { productId, quantity } of part.lines) {
      taken.set(productId, (taken.get(productId) ?? 0) + thousandthsOf(quantity));
    }
  }
  return order.lines.flatMap(({ productId }) =>
    taken.has(productId) ? [{ productId, quantity: taken.get(productId)! / 1000 }] : [],
  );
}

/** What is not delivered of an order, told as what is on its way (the part its live delivery carries, within the rest;
 * the whole rest where the delivery carries it, or none is live) and what is held back (the rest less that part). */
export function splitRest(order: Pick<Order, 'lines' | 'delivered' | 'request'>): {
  onTheWay: Quantity[];
  heldBack: Quantity[];
} {
  const rest = restOf(order);
  const part = order.request?.part;
  if (part === undefined) {
    return {
      onTheWay: rest.map(({ productId, quantity }) => ({ productId, quantity })),
      heldBack: [],
    };
  }
  const onTheWay: Quantity[] = [];
  const heldBack: Quantity[] = [];
  for (const { productId, quantity } of rest) {
    const asked = part
      .filter((one) => one.productId === productId)
      .reduce((sum, one) => sum + thousandthsOf(one.quantity), 0);
    const taking = Math.min(asked, thousandthsOf(quantity));
    if (taking > 0) onTheWay.push({ productId, quantity: taking / 1000 });
    if (thousandthsOf(quantity) - taking > 0) {
      heldBack.push({ productId, quantity: (thousandthsOf(quantity) - taking) / 1000 });
    }
  }
  return { onTheWay, heldBack };
}

/** Whether every line of an order is delivered: its parts add up. */
export const isWhole = (order: Pick<Order, 'lines' | 'delivered'>) => restOf(order).length === 0;

/** The lines of a part of an order, priced: the part's own quantities at the line's price (`amountOf`), and the part
 * that ends a line takes the line's amount less what earlier parts took, so that the parts add to the order's total
 * exactly. `asked` left out is the whole rest. A picked line asked less than whole names its cells, which add up to the
 * quantity, each within what is left of it; the whole rest need not. Null where a product is not one of the rest, a
 * quantity passes its line's rest, nothing is asked, the cells are not as said, or a part would leave a line less than
 * an amount of 1. */
export function partOf(
  order: Pick<Order, 'lines' | 'delivered'>,
  asked: readonly AskedLine[] | undefined,
): OrderLine[] | null {
  const rest = restOf(order);
  if (asked === undefined) return rest;
  const lines: OrderLine[] = [];
  for (const { productId, quantity, cells } of asked) {
    const left = rest.find((line) => line.productId === productId);
    if (!left || thousandthsOf(quantity) > thousandthsOf(left.quantity)) return null;
    let carried: PickCell[] | undefined;
    if (cells !== undefined) {
      const found =
        left.picks && cellsAddUp(cells, quantity) ? cellsWithin(left.picks.cells, cells) : null;
      if (!found) return null;
      carried = found;
    }
    if (thousandthsOf(quantity) === thousandthsOf(left.quantity)) {
      lines.push(left);
      continue;
    }
    if (left.picks && !carried) return null;
    if (left.price === undefined || left.amount === undefined) {
      lines.push(requantified(left, quantity, undefined, carried));
      continue;
    }
    const amount = Math.min(amountOf(left.price, quantity), left.amount - 1);
    if (amount < 1) return null;
    lines.push(requantified(left, quantity, amount, carried));
  }
  return lines.length > 0 ? lines : null;
}

/** What a give of these lines adds to the order's link: the part, where it is less than the whole rest (the link of a
 * whole give is as it always was, so a company that gives whole orders keeps no new field). */
export function partOfLink(
  order: Pick<Order, 'lines' | 'delivered'>,
  given: readonly OrderLine[],
): { part?: Quantity[] } {
  const rest = restOf(order);
  const whole =
    given.length === rest.length &&
    rest.every(
      ({ productId, quantity }) =>
        given.find((one) => one.productId === productId)?.quantity === quantity,
    );
  return whole ? {} : { part: given.map(({ productId, quantity }) => ({ productId, quantity })) };
}

/** Whether the goods of an order that is cancelled, or loses its delivery, are out of the warehouse and must come back:
 * the whole of what is left is on its way, at the word `out` (no part is on its way and no lines are held back at a word
 * of their own: a rest held at a `free` word leaves `restGoods` unset and is on the shelf, so the part's own goods
 * come back at once and nothing of the rest is read as out). */
export const goesBack = (
  order: Pick<Order, 'goods' | 'restGoods'> & { request?: Order['request'] },
) => order.goods === 'out' && order.restGoods === undefined && order.request?.part === undefined;

/** An order with the part this delivery carried added to what was delivered; one that holds it already is returned as it is. */
export function withPart<T extends Pick<Order, 'delivered'>>(
  order: T,
  { id, number, day, lines }: Pick<DeliveryRequest, 'id' | 'number' | 'day' | 'lines'>,
): T {
  if (order.delivered?.some((part) => part.id === id)) return order;
  return { ...order, delivered: [...(order.delivered ?? []), { id, number, day, lines }] };
}

/** An order as its delivery being delivered leaves it: the part added and, where the parts do not yet add up, the link
 * dropped and the status back where the order stood at the give. The one function for the engine and for `asShown`. */
export function afterPart(
  order: Order,
  delivery: Pick<DeliveryRequest, 'id' | 'number' | 'day' | 'lines'>,
): Order {
  const next = withPart(order, delivery);
  // an order delivered whole in one delivery keeps the shape it always had; the last of several parts is kept with the rest
  if (isWhole(next)) return order.delivered === undefined ? order : next;
  // what was counted has left: what is left is counted again
  const { status: _status, count: _count, ...rest } = next;
  const at = next.request?.after ?? next.request?.from;
  return {
    ...rest,
    ...(at === undefined || at === 'confirmed' ? {} : { status: at }),
    request: null,
  };
}

/** An order whose rest is cancelled: it keeps what its parts delivered, its amounts and total worked out again, and
 * is done. Offered only to an order with a part delivered. */
export function withoutRest(order: Order, reason?: string): Order {
  const delivered = order.lines.flatMap((line) => {
    const parts = (order.delivered ?? []).flatMap((part) =>
      part.lines.filter((one) => one.productId === line.productId),
    );
    if (parts.length === 0) return [];
    const thousandths = parts.reduce((sum, one) => sum + thousandthsOf(one.quantity), 0);
    const amount = totalOf(parts);
    // the line's cells less what was left of them: exactly those delivered
    const cells =
      line.picks &&
      cellsLess(
        line.picks.cells,
        cellsLess(
          line.picks.cells,
          parts.flatMap((part) => part.picks?.cells ?? []),
        ),
      );
    return [requantified(line, thousandths / 1000, amount, cells)];
  });
  // nothing is left to count, and a count may name a line that goes
  const { status: _status, count: _count, dropped: _dropped, total: _total, ...rest } = order;
  const total = totalOf(delivered);
  return {
    ...rest,
    state: 'fulfilled',
    request: null,
    lines: delivered,
    ...(total === undefined ? {} : { total }),
    ...(reason === undefined ? {} : { cancelReason: reason }),
  };
}

/** An order as everyone is shown it, given the request it names where its day holds it: with that
 * request only while it waits or is delivered, and fulfilled once it is delivered, whether or not the
 * write that fulfils the order was made. An act writes an order and its request one after the other, so
 * this is how an order left between the two reads: the one function for the screen, the fake and the
 * server's own decisions. The link's `day` and `driver` are memos, laid over by the request's own while it is read. */
export function asShown(order: Order, live: DeliveryRequest | undefined): Order {
  if (!order.request) return order;
  // The link's day and driver are memos of the request's own, which a move and a change of driver change in
  // place: the request's are shown.
  const request = live ? { ...order.request, day: live.day, driver: live.driver } : order.request;
  if (live?.state === 'waiting') return { ...order, request };
  if (live?.state === 'delivered') {
    if (order.state !== 'confirmed') return order;
    // a part delivered fulfils the order only where the parts add up
    const after = afterPart(order, live);
    return after.request === null ? after : { ...order, state: 'fulfilled', request };
  }
  return { ...order, request: null };
}

/** The last day said to the customer: its waiting note's; with no note, that of the note it last lost; else the planned
 * one; none where no day was ever said. */
export const owedDayOf = ({
  request,
  dropped,
  deliverOn,
}: Pick<Order, 'request' | 'dropped' | 'deliverOn'>): string | undefined =>
  request?.day ?? dropped?.day ?? deliverOn;

/** An order as its day's list keeps it. */
export const orderDocSchema = recordDocOf(storedRecordOf(ORDER_KIND, orderSchema)).extend({
  memos: z.array(orderMemoSchema).max(MEMOS_MAX).optional(),
});
export type OrderDoc = z.infer<typeof orderDocSchema>;
/** A day's orders as they are stored, one record a day, and as a browser's copy holds them. */
export const storedOrdersSchema = storedOf(storedListOf(orderDocSchema));
export type StoredOrders = z.infer<typeof storedOrdersSchema>;
export const ordersCopySchema = copyReplyOf(storedOrdersSchema);
export type OrdersCopy = z.infer<typeof ordersCopySchema>;
/** A request as its day's list keeps it. */
export const deliveryDocSchema = recordDocOf(storedRecordOf(REQUEST_KIND, deliveryRequestSchema));
export type DeliveryDoc = z.infer<typeof deliveryDocSchema>;

/** What an act answers: the order or the request it is on as its list now keeps it, with the other of
 * the two where the act wrote that one after it or before it, each with how its day's list moved. */
const movedOrderSchema = orderDocSchema.extend({ copy: copyMovedSchema });
export type MovedOrder = z.infer<typeof movedOrderSchema>;
const movedDeliverySchema = deliveryDocSchema.extend({ copy: copyMovedSchema });
export const savedOrderSchema = movedOrderSchema.extend({
  request: movedDeliverySchema.nullable(),
});
export type SavedOrder = z.infer<typeof savedOrderSchema>;
export const savedDeliverySchema = movedDeliverySchema.extend({
  order: movedOrderSchema.nullable(),
});
export type SavedDelivery = z.infer<typeof savedDeliverySchema>;

/** Whether an order holds goods set aside or out: it says so, and it has a product. One with no products has none,
 * though it may be stored with a word. */
export const holdsGoods = (order: Pick<Order, 'goods' | 'lines'>): boolean =>
  order.goods !== undefined && order.lines.length > 0;

/** Whether an order may still be put right: confirmed, its goods neither set aside nor gone, no part delivered, and
 * its live delivery, if it has one, waiting at its stage's own status (nobody has started on it) and carrying the
 * whole order, not a part. `live` is the delivery the order names, as its list holds it; none where it is not read. */
export function correctable(
  order: Pick<
    Order,
    | 'state'
    | 'lines'
    | 'goods'
    | 'restGoods'
    | 'goodsOut'
    | 'returning'
    | 'delivered'
    | 'request'
    | 'outside'
  >,
  live: Pick<DeliveryRequest, 'state' | 'status'> | null | undefined,
): boolean {
  if (order.state !== 'confirmed' || order.outside !== undefined) return false;
  if (holdsGoods(order) || order.restGoods !== undefined || order.returning === true) return false;
  if ((order.goodsOut?.length ?? 0) > 0 || (order.delivered?.length ?? 0) > 0) return false;
  if (order.request === null) return true;
  if (order.request.part !== undefined) return false;
  return live?.state === 'waiting' && live.status === undefined;
}

/** What a refusal marks when a company that asks a walk-in buyer's name is sent one with none. */
export const UNNAMED_REFUSED = 'walk-in-unnamed';

/** What a refusal marks when a company that does not take orders with no products is sent one, or a message. */
export const NO_LINES_REFUSED = 'no-lines';

/** Whether a save asks what only a company that takes orders by message may be asked: an order with no products, or
 * the customer's words or a photo of theirs. What the order `held` already holds is saved again or less of it, and a
 * message may always be taken off. */
export function asksByMessage(
  asked: Pick<SaveOrderRequest, 'noLines' | 'message'>,
  held?: Pick<Order, 'lines' | 'message'>,
): boolean {
  const asksNone = asked.noLines === true && !(held && held.lines.length === 0);
  const asksWords =
    !!asked.message &&
    ((asked.message.text !== undefined && asked.message.text !== held?.message?.text) ||
      (asked.message.photos ?? []).some((id) => !held?.message?.photos?.includes(id)));
  return asksNone || asksWords;
}

/** What a refusal marks when an order naming a photo that has not arrived is confirmed. */
export const PHOTOS_UNSENT = 'photos-unsent';
/** What a refusal marks when an address is asked to send a photo that already arrived: no new address writes over it. */
export const PHOTO_ARRIVED = 'photo-arrived';

/** Whether an empty list of lines is said to be one (`noLines`), and a list with lines is not. */
const saysNoLines = (body: { lines: readonly unknown[]; noLines?: true | undefined }) =>
  (body.lines.length === 0) === (body.noLines === true);
const NO_LINES_RULE = { path: ['lines'], error: 'at least one line, or `noLines` with none' };

/** The goods of an order counted, over the version read: what is missing, none where all is there. */
export const countOrderRequestSchema = z.strictObject({
  version: tagSchema,
  short: askedLinesSchema,
});
export type CountOrderRequest = z.infer<typeof countOrderRequestSchema>;

/** The customer's answer to a shortage, over the version read. */
export const answerShortRequestSchema = z.strictObject({
  version: tagSchema,
  answer: shortAnswerSchema,
});
export type AnswerShortRequest = z.infer<typeof answerShortRequestSchema>;

/** A confirmed order's correction over the version read: its lines by id and quantity, and the note as a save
 * takes it (left out, the stored one stays; `''` removes it). */
export const correctOrderRequestSchema = z
  .strictObject({
    version: tagSchema,
    lines: askedLinesSchema,
    /** Said with no line, and only then: an empty list alone is refused. */
    noLines: z.literal(true).optional(),
    note: z.string().trim().max(NOTE_MAX).optional(),
    message: messageSchema.nullable().optional(),
  })
  .refine(saysNoLines, NO_LINES_RULE);
export type CorrectOrderRequest = z.infer<typeof correctOrderRequestSchema>;

/** Whether a save asks for the message the record holds: left out it asks none, `null` asks for none to be there. */
export const sameMessage = (
  held: OrderMessage | undefined,
  asked: OrderMessage | null | undefined,
) => asked === undefined || sameValue(asked ?? undefined, held);

/** Whether an order already stands as this correction would leave it: confirmed, with the lines asked in their order and
 * the note and message asked. A correction over an older version that finds it so is the same press again, answered as it stands. */
export function correctionStands(
  order: Pick<Order, 'state' | 'lines' | 'note' | 'message'>,
  asked: Pick<CorrectOrderRequest, 'lines' | 'note' | 'message'>,
): boolean {
  return (
    order.state === 'confirmed' &&
    order.lines.length === asked.lines.length &&
    asked.lines.every(
      ({ productId, quantity, cells }, at) =>
        order.lines[at].productId === productId &&
        order.lines[at].quantity === quantity &&
        sameCells(order.lines[at].picks?.cells, cells),
    ) &&
    (asked.note === undefined || asked.note === (order.note ?? '')) &&
    sameMessage(order.message, asked.message)
  );
}

/** A line as its goods are compared: its cells are those it was asked with, or those its picks hold. */
type Goods = {
  productId: string;
  quantity: number;
  cells?: readonly PickCell[] | undefined;
  picks?: { cells: readonly PickCell[] } | undefined;
};

/** Whether two sets of lines are the same goods: the same products in the same quantities, made up of the same cells,
 * whatever the order of the lines, of the cells and of their keys. */
export function sameGoods(one: readonly Goods[], other: readonly Goods[]): boolean {
  const goods = (lines: readonly Goods[]) =>
    JSON.stringify(
      lines
        .map(({ productId, quantity, cells, picks }) =>
          JSON.stringify([
            productId,
            quantity,
            (cells ?? picks?.cells ?? [])
              .map(({ of, quantity: figure }) =>
                JSON.stringify([Object.entries(of).sort(), figure]),
              )
              .sort(),
          ]),
        )
        .sort(),
    );
  return goods(one) === goods(other);
}

/** A delivery note as a correction or a move of its day leaves it, `next` made from `was`: where something its driver
 * reads changed (the day; the lines, or what the customer sent on a note with no lines) it is marked at `at`, beside
 * what was marked before; where nothing did, it is `next` with the mark it had. */
export function markedNote(
  was: DeliveryRequest,
  next: DeliveryRequest,
  at: number,
  by: string,
): DeliveryRequest {
  const day = was.day !== next.day;
  const goods =
    !sameGoods(was.lines, next.lines) ||
    (next.lines.length === 0 && !sameMessage(was.message, next.message ?? null));
  if (!day && !goods) return next;
  const what = {
    ...was.corrected?.what,
    ...(day ? { day: at } : {}),
    ...(goods ? { goods: at } : {}),
  };
  return { ...next, corrected: { at, by, what } };
}

/** A delivery note given to another driver: with no mark, all of it being new to them. */
export function handedNote(was: DeliveryRequest, driver: DeliveryRequest['driver']) {
  const { corrected: _theirs, ...rest } = was;
  return { ...rest, driver };
}

/** What of a note changed since `seen`, the time of the change its driver last opened (0 for none). None for one that
 * no longer waits, or once its driver has set off. */
export function changedSince(
  request: Pick<DeliveryRequest, 'state' | 'status' | 'corrected'>,
  seen: number,
): { day: boolean; goods: boolean } | undefined {
  if (request.state !== 'waiting' || request.status !== undefined) return undefined;
  const { day = 0, goods = 0 } = request.corrected?.what ?? {};
  const parts = { day: day > seen, goods: goods > seen };
  return parts.day || parts.goods ? parts : undefined;
}

/** Whether an order stands as a confirm with no driver leaves it: confirmed, with no delivery. */
export const confirmedAlone = (order: Pick<Order, 'state' | 'request'>): boolean =>
  order.state === 'confirmed' && order.request === null;

/** The corrected mark read by its next person, cleared: an order's or a delivery's, over the version read. */
export const seenRequestSchema = z.strictObject({ version: tagSchema });
export type SeenRequest = z.infer<typeof seenRequestSchema>;

/** An order marked urgent, or not, over the version read. */
export const urgentOrderRequestSchema = z.strictObject({ version: tagSchema, urgent: z.boolean() });
export type UrgentOrderRequest = z.infer<typeof urgentOrderRequestSchema>;

/** The values of an order's own fields changed on its page, over the version read: the order's `extra` whole,
 * as a save sends it. */
export const saveOrderFieldsRequestSchema = z.strictObject({
  version: tagSchema,
  extra: extraInputSchema,
});
export type SaveOrderFieldsRequest = z.infer<typeof saveOrderFieldsRequestSchema>;

/** A delivery note's own values changed on its page, over the version read: its `extra` whole. */
export const saveDeliveryFieldsRequestSchema = z.strictObject({
  version: tagSchema,
  extra: extraInputSchema,
});
export type SaveDeliveryFieldsRequest = z.infer<typeof saveDeliveryFieldsRequestSchema>;

const namesOneBuyer = (body: { customerId?: string; walkIn?: unknown }) =>
  (body.customerId === undefined) !== (body.walkIn === undefined);

/** A draft's save: the customer and the lines by id and quantity, never a price or a total. A
 * product twice is refused. `version` is absent for the first save and is the tag read after it;
 * the two routes each hold it to one of those, below. */
export const saveOrderRequestSchema = z.strictObject({
  /** The customer's id, or `walkIn` instead: a body names exactly one of the two. */
  customerId: idSchema.optional(),
  walkIn: walkInRequestSchema.optional(),
  lines: askedLinesSchema,
  /** That the order is written with no products, said with an empty `lines` and only then. */
  noLines: z.literal(true).optional(),
  /** What the customer sent: left out, the stored one stays; `null` takes it off. */
  message: messageSchema.nullable().optional(),
  extra: extraInputSchema,
  /** The note for the warehouse and the driver: left out, the stored one stays; `''` removes it. */
  note: z.string().trim().max(NOTE_MAX).optional(),
  /** The date the customer placed the order: left out, the stored one stays; the day the order is typed in clears it. */
  orderedOn: daySchema.optional(),
  /** The planned delivery day: left out, the stored one stays; `''` clears it. */
  deliverOn: z.union([daySchema, z.literal('')]).optional(),
  version: tagSchema.optional(),
});
export type SaveOrderRequest = z.infer<typeof saveOrderRequestSchema>;

/** The first save, which makes the order: a body carrying a `version` is refused, not ignored. Its `id`
 * is the page's own, made at the first press from its own date (`newFiledId`), and it says the day the
 * order is filed under: the same one sent again is the same add, pressed again after its answer was
 * lost. An add with none is refused. */
export const firstSaveOrderRequestSchema = saveOrderRequestSchema
  .omit({ version: true })
  .safeExtend({
    id: filedIdSchema('orders'),
    /** The order this one is copied from, by its id; it must be one of the company's. */
    copiedFrom: filedIdSchema('orders').optional(),
    /** That the order is urgent from the start; left out, it is not. */
    urgent: z.literal(true).optional(),
  })
  .refine(namesOneBuyer, 'a customer or a walk-in buyer, one of the two')
  .refine(saysNoLines, NO_LINES_RULE);
export type FirstSaveOrderRequest = z.infer<typeof firstSaveOrderRequestSchema>;

/** A save again: the tag the page read is required, and a malformed one is a 400, never read as a
 * version that moved. */
export const resaveOrderRequestSchema = saveOrderRequestSchema
  .safeExtend({ version: tagSchema })
  .refine(namesOneBuyer, 'a customer or a walk-in buyer, one of the two')
  .refine(saysNoLines, NO_LINES_RULE);

/** Confirming a draft, or sending a confirmed order again: the driver and the day, and the delivery's
 * `id`, the page's own, made at the press from its own date (`newFiledId`): it says the day the delivery
 * is filed under, and the same one sent again is the same send, pressed again after its answer was lost. */
export const sendOrderRequestSchema = z.strictObject({
  id: filedIdSchema('deliveries'),
  version: tagSchema,
  driverId: idSchema,
  day: daySchema,
  /** The part of the order this delivery carries, by product and quantity, a picked line's by its cells; left out, the
   * whole rest. */
  lines: z
    .array(askedLineSchema)
    .min(1)
    .max(LINES_MAX)
    .refine(
      (lines) => new Set(lines.map((line) => line.productId)).size === lines.length,
      'a product once',
    )
    .optional(),
  /** The address this delivery goes to, chosen or typed at the send (with its map link and its point, where it has them); left out, the order's own. It is the delivery's alone. */
  place: z
    .strictObject({
      address: z.string().trim().min(1).max(ADDRESS_MAX),
      mapUrl: z.string().refine(mapUrlIsValid, 'a Google Maps link').optional(),
      ...pointFields,
    })
    .refine(bothOrNeither, POINT_RULE)
    .optional(),
  /** The memo for this delivery's driver; left out, it has none. */
  driverNote: noteSchema.optional(),
  /** The values of the delivery note's own fields; left out, it has none. */
  extra: extraInputSchema.optional(),
});
export type SendOrderRequest = z.infer<typeof sendOrderRequestSchema>;

/** Confirming a draft: its goods are set aside and nothing is sent. */
export const confirmAloneRequestSchema = z.strictObject({ version: tagSchema });
export type ConfirmAloneRequest = z.infer<typeof confirmAloneRequestSchema>;
/** Cancelling an order or a request over the version read. */
export const cancelRequestSchema = z.strictObject({
  version: tagSchema,
  /** Optional here (a page of before, the day's close); this app's pages require it. */
  reason: cancelReasonSchema.optional(),
});
export type CancelRequest = z.infer<typeof cancelRequestSchema>;

/** Taking a confirmed order back to draft over the version read. */
export const reopenOrderRequestSchema = z.strictObject({ version: tagSchema });
export type ReopenOrderRequest = z.infer<typeof reopenOrderRequestSchema>;

/** Whether a confirmed order may go back to draft: nothing of it has left (no part delivered, its goods not out,
 * nothing asked back). */
export const mayReopen = (
  order: Pick<Order, 'state' | 'goods' | 'returning' | 'delivered'>,
): boolean =>
  order.state === 'confirmed' &&
  (order.delivered?.length ?? 0) === 0 &&
  order.goods !== 'out' &&
  order.returning !== true;

/** Whether a confirmed order may be given to a driver, the whole or what is left of it: no delivery note is live and it
 * was not sent outside. */
export const mayGive = (order: Pick<Order, 'state' | 'request' | 'outside'>): boolean =>
  order.state === 'confirmed' && order.request === null && order.outside === undefined;

/** Whether an order may be cancelled whole: not finished, and no part of it delivered. */
export const mayCancel = (order: Pick<Order, 'state' | 'delivered'>): boolean =>
  (order.state === 'draft' || order.state === 'confirmed') && (order.delivered?.length ?? 0) === 0;

/** Whether the rest of an order delivered in part may be cancelled: something is left (it is still confirmed), no
 * delivery of it is live and none of its goods are on their way back to the warehouse. */
export const mayCancelRest = (
  order: Pick<Order, 'state' | 'delivered' | 'request' | 'returning'>,
): boolean =>
  order.state === 'confirmed' &&
  (order.delivered?.length ?? 0) > 0 &&
  order.request === null &&
  order.returning !== true;

/** An order left with no company delivery ("Giao ngoài"), over the version read: at the counter or with a carrier. */
export const outsideOrderRequestSchema = z.strictObject({
  version: tagSchema,
  outside: outsideSchema,
});
export type OutsideOrderRequest = z.infer<typeof outsideOrderRequestSchema>;

/** The carrier's name and tracking code put right on an order sent and not delivered, over the version read: both
 * as they are to stand, a code left out being none. */
export const mendCarrierRequestSchema = z.strictObject({
  version: tagSchema,
  outside: carrierOutsideSchema,
});
export type MendCarrierRequest = z.infer<typeof mendCarrierRequestSchema>;

/** An order sent with a carrier marked delivered, over the version read. */
export const outsideDoneRequestSchema = z.strictObject({ version: tagSchema });
export type OutsideDoneRequest = z.infer<typeof outsideDoneRequestSchema>;

/** A waiting delivery note marked delivered by the office, over the order's version read. */
export const officeDeliveredRequestSchema = z.strictObject({ version: tagSchema });
export type OfficeDeliveredRequest = z.infer<typeof officeDeliveredRequestSchema>;

/** Whether an order's delivery note waits to be marked delivered by the office: the order confirmed with a live note (its link goes when the note is delivered or cancelled). */
export const awaitsOffice = (order: Pick<Order, 'state' | 'request'>): boolean =>
  order.state === 'confirmed' && order.request !== null;

/** Whether a confirmed order may leave with no company delivery: no live delivery, no part delivered, no goods asked back,
 * and not sent outside already. */
export const mayGoOutside = (
  order: Pick<Order, 'state' | 'request' | 'delivered' | 'returning' | 'outside'>,
): boolean =>
  order.state === 'confirmed' &&
  order.request === null &&
  (order.delivered?.length ?? 0) === 0 &&
  order.returning !== true &&
  order.outside === undefined;

/** Whether an order sent with a carrier waits for its delivery to be confirmed: still confirmed. */
export const awaitsOutside = (order: Pick<Order, 'state' | 'outside'>): boolean =>
  order.state === 'confirmed' && order.outside?.how === 'carrier';

/** An order's goods received back in the warehouse, over the version read. */
export const receivedBackRequestSchema = z.strictObject({ version: tagSchema });
export type ReceivedBackRequest = z.infer<typeof receivedBackRequestSchema>;

/** A customer's return of a fulfilled order, over the version read: per product what came back and how much is still good.
 * `id` is the return's own, made by the page: the same id again is the same return, another return is another id. A page
 * from before the id sends none, and its return is judged by its version alone. */
export const returnRequestSchema = z.strictObject({
  id: idSchema.optional(),
  version: tagSchema,
  lines: z.array(returnLineSchema).min(1).max(LINES_MAX),
});
export type ReturnRequest = z.infer<typeof returnRequestSchema>;

/** What of each product of a fulfilled order may still come back: what was delivered (its lines) less what returns took, in
 * the order's own order; a product with nothing left is not named. An order not fulfilled has none. */
export function returnableOf(order: Pick<Order, 'state' | 'lines' | 'returns'>): Quantity[] {
  if (order.state !== 'fulfilled') return [];
  const taken = new Map<string, number>();
  for (const { lines } of order.returns ?? []) {
    for (const { productId, quantity } of lines) {
      taken.set(productId, (taken.get(productId) ?? 0) + thousandthsOf(quantity));
    }
  }
  return order.lines.flatMap(({ productId, quantity }) => {
    const left = thousandthsOf(quantity) - (taken.get(productId) ?? 0);
    return left > 0 ? [{ productId, quantity: left / 1000 }] : [];
  });
}

/** Whether a return fits the order: it is fulfilled, names each product once, and asks for no more of a product than
 * is left to come back. Null where it does, else what is wrong. */
export function returnProblem(
  order: Pick<Order, 'state' | 'lines' | 'returns'>,
  asked: readonly ReturnLine[],
): 'not-fulfilled' | 'twice' | 'too-many' | null {
  if (order.state !== 'fulfilled') return 'not-fulfilled';
  if (new Set(asked.map(({ productId }) => productId)).size !== asked.length) return 'twice';
  const left = returnableOf(order);
  const fits = asked.every(({ productId, quantity }) => {
    const room = left.find((one) => one.productId === productId);
    return room !== undefined && thousandthsOf(quantity) <= thousandthsOf(room.quantity);
  });
  return fits ? null : 'too-many';
}

/** The order with a return added to those it keeps. */
export const withReturn = <T extends Pick<Order, 'returns'>>(order: T, one: OrderReturn): T => ({
  ...order,
  returns: [...(order.returns ?? []), one],
});

/** What was taken against an order: its payments not cancelled, added up. */
export const paidOf = (order: Pick<Order, 'payments'>) =>
  (order.payments ?? []).reduce((sum, one) => sum + (one.cancelled ? 0 : one.amount), 0);

/** What is still to take: the total less what was taken, never below 0. */
export const leftOf = (order: Pick<Order, 'payments'> & { total: number }) =>
  Math.max(0, order.total - paidOf(order));

/** What was taken past the total (a total that dropped, or a close of a note already paid), never below 0. */
export const overOf = (order: Pick<Order, 'payments'> & { total: number }) =>
  Math.max(0, paidOf(order) - order.total);

export const PAYMENT_STATES = ['unpaid', 'partial', 'paid'] as const;
export type PaymentState = (typeof PAYMENT_STATES)[number];

/** An order's payment state, worked out and never typed: nothing taken is unpaid, less than the total partial, the total or more paid. */
export const paymentStateOf = (order: Pick<Order, 'payments' | 'paid' | 'total'>): PaymentState => {
  if (order.paid !== undefined) return order.paid;
  const paid = paidOf(order);
  if (paid === 0) return 'unpaid';
  return paid < (order.total ?? 0) ? 'partial' : 'paid';
};

/** Whether the order's payment state is shown: a confirmed or fulfilled order, or any holding a payment, and holding a
 * total (an order of products with no price has no money to collect). */
export const paymentShown = <T extends Pick<Order, 'state' | 'total' | 'payments'>>(
  order: T,
): order is T & { total: number } =>
  order.total !== undefined &&
  (order.state === 'confirmed' || order.state === 'fulfilled' || (order.payments ?? []).length > 0);

/** Whether the order's payment state can be drawn, as `paymentShown` says it for who sees the sums, or `paid` (sent in place of them) says it. */
export const paymentStateShown = (
  order: Pick<Order, 'state' | 'total' | 'payments' | 'paid'>,
): boolean => order.paid !== undefined || paymentShown(order);

/** Whether an order takes a payment: confirmed or fulfilled and holding a total; a draft, a cancelled order and one with
 * no total take none. */
export const mayTakePayment = <T extends Pick<Order, 'state' | 'total'>>(
  order: T,
): order is T & { total: number } =>
  order.total !== undefined && (order.state === 'confirmed' || order.state === 'fulfilled');

/** A payment recorded by hand: its id (made by the page), the amount, the day, how and a note. */
export const paymentRequestSchema = z.strictObject({
  id: idSchema,
  amount: z.number().int().min(1).max(TOTAL_MAX),
  day: daySchema,
  method: paymentMethodSchema,
  note: noteSchema.optional(),
});
export type PaymentRequest = z.infer<typeof paymentRequestSchema>;

/** A payment cancelled, with the reason where one is given. */
export const cancelPaymentRequestSchema = z.strictObject({
  reason: cancelReasonSchema.optional(),
});
export type CancelPaymentRequest = z.infer<typeof cancelPaymentRequestSchema>;

/** The delivery notes an order names: the parts delivered and the live one, each once. */
export const noteIdsOf = (order: Pick<Order, 'delivered' | 'request'>) => [
  ...new Set([
    ...(order.delivered ?? []).map(({ id }) => id),
    ...(order.request ? [order.request.id] : []),
  ]),
];

/** What a note has the driver collect: what payments left of it, else its total; none where it holds no total. The one reader of `collect`. */
export const toCollectOf = (note: Pick<DeliveryRequest, 'total' | 'collect'>) =>
  note.total === undefined ? undefined : (note.collect ?? note.total);

/** The note with this much to collect, held within 0 and its total: `collect` is stored only below the total. */
export function withToCollect<T extends Pick<DeliveryRequest, 'total' | 'collect'>>(
  note: T,
  amount: number,
): T {
  const { collect: _was, ...rest } = note;
  const { total } = note;
  if (total === undefined || amount >= total) return rest as T;
  return { ...rest, collect: Math.max(0, amount) } as T;
}

/** What was taken by hand: the payments not cancelled that no close recorded. */
export const byHandOf = (order: Pick<Order, 'payments'>) =>
  paidOf({ payments: (order.payments ?? []).filter((one) => one.from === undefined) });

type CollectNote = Pick<DeliveryRequest, 'id' | 'number' | 'total' | 'collect' | 'madeAt'>;

/** Whether a note's figure never moves again: a payment was recorded from it (cancelled or not), or a closed day names it. */
const settled = (
  order: Pick<Order, 'payments'>,
  { id }: Pick<DeliveryRequest, 'id'>,
  closed: ReadonlySet<string>,
) => closed.has(id) || (order.payments ?? []).some((one) => one.from?.id === id);

/** The money taken by hand that no note holds yet, `notes` being the order's delivered and waiting ones and `closed` the ids a closed day names: by hand, less what each settled note was spared (its total less its close's live payment) and what each open one is (its total less `toCollectOf`). Below 0 where notes were spared money no longer held. */
export function freeOf(
  order: Pick<Order, 'payments'>,
  notes: readonly CollectNote[],
  closed: ReadonlySet<string>,
): number {
  let free = byHandOf(order);
  for (const note of notes) {
    if (note.total === undefined) continue;
    const taken = settled(order, note, closed)
      ? paidOf({ payments: (order.payments ?? []).filter((one) => one.from?.id === note.id) })
      : toCollectOf(note)!;
    free -= note.total - taken;
  }
  return free;
}

/** The open notes a payment or its cancel changes, each as it stands after: money free lowers the oldest first (the goods
 * already received), money short raises the newest first, each within 0 and its total. Only the difference moves, so a
 * figure a driver already went by is left where it can be. */
export function sharedOut<T extends CollectNote>(
  order: Pick<Order, 'payments'>,
  notes: readonly T[],
  closed: ReadonlySet<string>,
): T[] {
  let free = freeOf(order, notes, closed);
  const open = notes
    .filter((note) => note.total !== undefined && !settled(order, note, closed))
    .sort((a, b) => a.madeAt - b.madeAt || numberOrder(a.number, b.number));
  if (free < 0) open.reverse();
  return open.flatMap((note) => {
    const now = toCollectOf(note)!;
    const next = Math.min(note.total!, Math.max(0, now - free));
    free -= now - next;
    return next === now ? [] : [withToCollect(note, next)];
  });
}

/** Why an order refuses a payment, or none: `not-open` (a draft or cancelled order, or one with no total: a 409), `too-many` (the order holds
 * `PAYMENTS_MAX`), `over` (more than is left), `day-ahead` (more than a day ahead of `today`: the server's date is
 * a day behind a device's in Vietnam for some hours of each morning) and `day-behind` (more than
 * `ORDER_BEHIND_DAYS` back). */
export function paymentProblem(
  order: Pick<Order, 'state' | 'total' | 'payments'>,
  request: Pick<PaymentRequest, 'amount' | 'day'>,
  today: string,
): 'not-open' | 'too-many' | 'over' | 'day-ahead' | 'day-behind' | undefined {
  if (!mayTakePayment(order)) return 'not-open';
  if ((order.payments ?? []).length >= PAYMENTS_MAX) return 'too-many';
  if (request.day > addDays(today, 1)) return 'day-ahead';
  if (request.day < addDays(today, -ORDER_BEHIND_DAYS)) return 'day-behind';
  if (request.amount > leftOf(order)) return 'over';
  return undefined;
}

/** The order with a payment added at the end. */
export const withPayment = <T extends Pick<Order, 'payments'>>(order: T, one: Payment): T => ({
  ...order,
  payments: [...(order.payments ?? []), one],
});

/** The order with the payment of this id cancelled; as it stands where it names none or the payment is already cancelled. */
export const withPaymentCancelled = <T extends Pick<Order, 'payments'>>(
  order: T,
  id: string,
  cancelled: NonNullable<Payment['cancelled']>,
): T => ({
  ...order,
  payments: (order.payments ?? []).map((one) =>
    one.id === id && !one.cancelled ? { ...one, cancelled } : one,
  ),
});

/** An order or a delivery moved to another of the company's statuses inside its stage, over the version read. */
export const moveStatusRequestSchema = z.strictObject({
  version: tagSchema,
  status: flowKeySchema,
});
export type MoveStatusRequest = z.infer<typeof moveStatusRequestSchema>;

/** A waiting delivery's day changed, over the version read: the one write of the delivery alone. */
export const moveDeliveryRequestSchema = z.strictObject({ version: tagSchema, day: daySchema });
export type MoveDeliveryRequest = z.infer<typeof moveDeliveryRequestSchema>;

/** A waiting delivery given to another driver, over the version read: the one write of the delivery alone. */
export const changeDriverRequestSchema = z.strictObject({ version: tagSchema, driverId: idSchema });
export type ChangeDriverRequest = z.infer<typeof changeDriverRequestSchema>;

/** A waiting delivery's memo for its driver changed, over the version read; `''` takes it off. */
export const driverNoteRequestSchema = z.strictObject({
  version: tagSchema,
  driverNote: z.string().trim().max(NOTE_MAX),
});
export type DriverNoteRequest = z.infer<typeof driverNoteRequestSchema>;

/** The point of a waiting delivery's address pinned, over the version read. */
export const pointRequestSchema = z.strictObject({ version: tagSchema, point: pointSchema });
export type PointRequest = z.infer<typeof pointRequestSchema>;

/** What a save or a correction says when a line's cells are by a field neither picked on orders nor held by the line. */
export const PICKS_REFUSED = 'cells by fields picked on orders';

/** A line's amount, and why an order cannot be priced. */
export type Priced =
  | { kind: 'priced'; lines: OrderLine[]; total?: number }
  | { kind: 'unknown'; productId: string }
  /** With prices required, a product that holds none. */
  | { kind: 'unpriced'; productId: string }
  /** Cells by a field neither picked on orders now nor held by the line. */
  | { kind: 'picks'; productId: string }
  | { kind: 'too-large' };

/** What a save or a confirm of a draft says when the customer or a product it names has been deleted: the
 * BFF's refusal (400) marks it in its `details`, so the page can say which record is gone. A customer or a
 * product that never was is no different: the id is not in the lists. */
export const GONE_CUSTOMER = 'customer-gone';
const GONE_PRODUCT = 'product-gone:';
const UNPRICED_PRODUCT = 'product-unpriced:';
/** A product gone, by its id and, where the draft's own lines still hold it, its code. */
export const goneProduct = (productId: string, code?: string) =>
  `${GONE_PRODUCT}${productId}${code ? `:${code}` : ''}`;
/** A product with no price where one is required, by its id and, where the draft's own lines hold it, its code. */
export const unpricedProduct = (productId: string, code?: string) =>
  `${UNPRICED_PRODUCT}${productId}${code ? `:${code}` : ''}`;
/** The record a refusal's `details` says is gone, or has no price where one is required, or null when they say nothing of the kind. */
export function goneOf(
  details: string | null | undefined,
):
  | { kind: 'customer' }
  | { kind: 'product'; code: string | null }
  | { kind: 'unpriced'; code: string | null }
  | null {
  if (details === GONE_CUSTOMER) return { kind: 'customer' };
  const kind = details?.startsWith(GONE_PRODUCT)
    ? ('product' as const)
    : details?.startsWith(UNPRICED_PRODUCT)
      ? ('unpriced' as const)
      : null;
  if (!details || kind === null) return null;
  const [, code] = details
    .slice((kind === 'product' ? GONE_PRODUCT : UNPRICED_PRODUCT).length)
    .split(':');
  return { kind, code: code ?? null };
}

/** A line of a product's values and a quantity: priced where the product holds a price, else with neither price nor amount. */
const lineOf = (
  productId: string,
  { code, name, unit, price }: Pick<OrderLine, 'code' | 'name' | 'unit' | 'price'>,
  quantity: number,
  picks?: Picks,
): OrderLine => ({
  productId,
  code,
  name,
  unit,
  quantity,
  ...(price === undefined ? {} : { price, amount: amountOf(price, quantity) }),
  ...(picks ? { picks } : {}),
});

/** The picks of an asked line: none asked makes none; null where its cells are refused (`picksOf`). */
function askedPicks(
  cells: PickCell[] | undefined,
  fields: readonly CustomField[],
  held: OrderLine | undefined,
): Picks | null | undefined {
  return cells === undefined ? undefined : (picksOf(cells, fields, held?.picks) ?? null);
}

/** What priced lines come to: the lines and, where every one is priced, their total; none past `TOTAL_MAX`. */
function pricedAs(lines: OrderLine[]): Priced {
  const total = totalOf(lines);
  if (total !== undefined && total > TOTAL_MAX) return { kind: 'too-large' };
  return { kind: 'priced', lines, ...(total === undefined ? {} : { total }) };
}

/** The lines priced at the products' prices: each line takes the product's code, name, unit and
 * price as they are now, and the amount is `amountOf` the price and the quantity; the total is their sum where every line
 * is priced, none otherwise. An id the list lacks, a product with no price while `pricesRequired`, or a total past
 * `TOTAL_MAX`, prices nothing. A line asked with cells takes its picks from the products' `fields` and what the
 * `held` line of that product says (`picksOf`). */
export function priceLines(
  asked: readonly AskedLine[],
  products: readonly Product[],
  pricesRequired: boolean,
  fields: readonly CustomField[] = [],
  held: readonly OrderLine[] = [],
): Priced {
  const lines: OrderLine[] = [];
  for (const { productId, quantity, cells } of asked) {
    const product = products.find((candidate) => candidate.id === productId);
    if (!product) return { kind: 'unknown', productId };
    if (pricesRequired && product.price === undefined) return { kind: 'unpriced', productId };
    const picks = askedPicks(
      cells,
      fields,
      held.find((line) => line.productId === productId),
    );
    if (picks === null) return { kind: 'picks', productId };
    lines.push(lineOf(product.id, product, quantity, picks));
  }
  return pricedAs(lines);
}

/** The lines of a correction: a line the order held keeps its code, name, unit and price, or none (only its quantity and so its
 * amount change), a line added takes the product's as they are today. An id the list lacks and the order never held, a
 * line added of a product with no price while `pricesRequired`, or a total past `TOTAL_MAX`, prices nothing. A line's
 * picks are those of the cells asked, as `priceLines` makes them. */
export function correctedLines(
  held: readonly OrderLine[],
  asked: readonly AskedLine[],
  products: readonly Product[],
  pricesRequired: boolean,
  fields: readonly CustomField[] = [],
): Priced {
  const lines: OrderLine[] = [];
  for (const { productId, quantity, cells } of asked) {
    const kept = held.find((line) => line.productId === productId);
    const product = products.find((candidate) => candidate.id === productId);
    const source = kept ?? product;
    if (!source) return { kind: 'unknown', productId };
    if (!kept && pricesRequired && source.price === undefined) {
      return { kind: 'unpriced', productId };
    }
    const picks = askedPicks(cells, fields, kept);
    if (picks === null) return { kind: 'picks', productId };
    lines.push(lineOf(productId, source, quantity, picks));
  }
  return pricedAs(lines);
}

/** The orders' list order: the newest day first, and within a day the later code first (`numberOrder`). */
export const newestOrdersFirst = (a: { day: string; number: string }, b: typeof a) =>
  b.day.localeCompare(a.day) || numberOrder(b.number, a.number);

/** How far after the day a delivery was made its delivery day may be, and how far before. */
export const SEND_AHEAD_DAYS = 60;
export const SEND_BEHIND_DAYS = 29;
/** How many made-days hold every delivery for one delivery day: 60 before it to 29 after. */
export const MADE_DAYS = SEND_AHEAD_DAYS + SEND_BEHIND_DAYS + 1;

/** The first and the last day a delivery made on `madeDay` for an order of `orderDay` may be for: never before the
 * order's day, at most `SEND_AHEAD_DAYS` after the day it was made and `SEND_BEHIND_DAYS` before. */
export function sendableDays(orderDay: string, madeDay: string) {
  const behind = addDays(madeDay, -SEND_BEHIND_DAYS);
  return {
    first: orderDay > behind ? orderDay : behind,
    last: addDays(madeDay, SEND_AHEAD_DAYS),
  };
}

/** Whether such a delivery may be for `day` (`sendableDays`). The one judge, for the send and for a move; with it
 * every list by delivery day is whole in `madeDaysFor`'s days. */
export const sendableOn = (orderDay: string, madeDay: string, day: string) => {
  const { first, last } = sendableDays(orderDay, madeDay);
  return day >= first && day <= last;
};

/** The made-days whose lists may hold a delivery for a delivery day, newest first: `MADE_DAYS` days ending
 * `SEND_BEHIND_DAYS` after the delivery day, or at `today` where that is sooner (the server's own
 * date and one day, no company keeping a time zone). For a range of delivery days, `day` to `to`, the union of
 * every day's days: from the newest made-day of `to` back to the oldest of `day`; for one day exactly its
 * `MADE_DAYS`. */
export function madeDaysFor(day: string, today: string, to: string = day): string[] {
  const newestOf = (of: string) => {
    const last = addDays(of, SEND_BEHIND_DAYS);
    return last < today ? last : today;
  };
  const newest = newestOf(to);
  const oldest = addDays(newestOf(day), 1 - MADE_DAYS);
  const length = Math.round((Date.parse(newest) - Date.parse(oldest)) / DAY_MS) + 1;
  return Array.from({ length }, (_, back) => addDays(newest, -back));
}

/** Whether an order holds what a first save sent: the customer, each line's product and quantity in
 * order, `extra` and the note. What the server made (the number, the prices, the total) and the day, which
 * nobody types, are never compared. */
export const orderAddedAs = (
  row: Pick<
    FirstSaveOrderRequest,
    | 'customerId'
    | 'walkIn'
    | 'lines'
    | 'message'
    | 'extra'
    | 'note'
    | 'orderedOn'
    | 'deliverOn'
    | 'urgent'
  >,
  record: Order,
) =>
  (row.walkIn !== undefined
    ? isWalkIn(record.customer) &&
      record.customer.unnamed === row.walkIn.unnamed &&
      // A buyer with no name is their phone and place: the name written for them is in whatever language the app spoke.
      (row.walkIn.unnamed === true || record.customer.name === row.walkIn.name) &&
      sameValue(record.customer.extra, walkInCopyOf(row.walkIn).extra)
    : row.customerId === customerIdOf(record.customer)) &&
  row.lines.length === record.lines.length &&
  row.lines.every(
    (line, at) =>
      line.productId === record.lines[at].productId &&
      line.quantity === record.lines[at].quantity &&
      sameCells(line.cells, record.lines[at].picks?.cells),
  ) &&
  (row.message?.text ?? '') === (record.message?.text ?? '') &&
  sameValue(row.message?.photos ?? [], record.message?.photos ?? []) &&
  sameValue(row.extra, record.extra) &&
  (row.note ?? '') === (record.note ?? '') &&
  (row.orderedOn ?? record.day) === orderDayOf(record) &&
  (row.deliverOn ?? '') === (record.deliverOn ?? '') &&
  (row.urgent ?? false) === (record.urgent ?? false);
