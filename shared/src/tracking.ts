import { z } from 'zod';
import { type TenantConfig } from './config';
import { DAY_MS, idSchema } from './ids';
import { unitSchema } from './lists';
import {
  addDays,
  asShown,
  CARRIER_CODE_MAX,
  CARRIER_MAX,
  daySchema,
  deliveredOf,
  type DeliveryRequest,
  documentNumberSchema,
  MESSAGE_MAX,
  newestOrdersFirst,
  type Order,
  orderDayOf,
  type OrderLine,
  splitRest,
} from './orders';
import { picksSchema } from './picks';
import { quantitySchema } from './quantity';
import { nameSchema } from './records';
import { vietnamDay } from './vietnam';

/** A customer follows their own orders: the setting's reader, the link, what counts as unfinished and the answer.
 * What the customer is sent is built here field by field, through a strict schema of its own, so that a field added
 * to an order, a note or a line reaches no stranger until it is written here (`tracking.test.ts` names them all). */

/** Whether the company gives its customers a link: on only where it ticked it. The one reader of
 * `customerTracking.on`; what a company may choose to show is read beside it. */
export const trackingOn = (config: Pick<TenantConfig, 'customerTracking'>) =>
  config.customerTracking?.on === true;

/** What a refusal to make a link marks while the company has not ticked it. */
export const TRACKING_OFF = 'tracking-off';

/** The page a link opens. */
export const TRACK_PATH = '/track';
/** How long a link holds from the last time it was given. */
export const LINK_DAYS = 90;
export const LINK_MS = LINK_DAYS * DAY_MS;

/** The address of a customer's link. What follows `#` is sent to nobody by the browser: it is in no log. */
export const trackingAddress = (code: string, handle: string) =>
  `${TRACK_PATH}?client-code=${code}#${handle}`;

/** The two halves of what follows `#`: the customer's id and the secret (32 bytes as base64url), or null. */
export function trackingHandle(text: string): { customerId: string; secret: string } | null {
  const [customerId, secret, ...rest] = text.split('.');
  return rest.length === 0 &&
    idSchema.safeParse(customerId).success &&
    /^[A-Za-z0-9_-]{43}$/.test(secret ?? '')
    ? { customerId, secret }
    : null;
}

/** A link as the sender is given it: its address from the app's root, and when it ends. */
export const customerLinkReplySchema = z.strictObject({ link: z.string(), endsAt: z.number() });
export type CustomerLinkReply = z.infer<typeof customerLinkReplySchema>;

/** Where an order stands, as the customer is told. */
export const TRACKED_STAGES = [
  'received',
  'waiting',
  'waitingPart',
  'onTheWay',
  'onTheWayPart',
  'carrier',
  'part',
  'delivered',
] as const;

/** Where the rest of an order given in part stands, where a live note carries it: all of the rest, or `some`. */
export const TRACKED_RESTS = ['waiting', 'someWaiting', 'onTheWay', 'someOnTheWay'] as const;

export const trackedLineSchema = z.strictObject({
  name: nameSchema,
  unit: unitSchema,
  quantity: quantitySchema,
  /** How much of it came, where the order is given in part. */
  delivered: z.number().min(0).optional(),
  picks: picksSchema.optional(),
});
export type TrackedLine = z.infer<typeof trackedLineSchema>;

export const trackedOrderSchema = z.strictObject({
  number: documentNumberSchema,
  /** The date the order was placed. */
  day: daySchema,
  stage: z.enum(TRACKED_STAGES),
  rest: z.enum(TRACKED_RESTS).optional(),
  /** The day it is to be delivered (of one given in part, the rest), none that is past; the day it was, for a delivered one. */
  on: daySchema.optional(),
  carrier: z.string().max(CARRIER_MAX).optional(),
  code: z.string().max(CARRIER_CODE_MAX).optional(),
  lines: z.array(trackedLineSchema),
  /** The customer's own words, for an order with no products. */
  message: z.string().max(MESSAGE_MAX).optional(),
});
export type TrackedOrder = z.infer<typeof trackedOrderSchema>;

export const trackedReplySchema = z.strictObject({
  customer: nameSchema,
  orders: z.array(trackedOrderSchema),
});
export type TrackedReply = z.infer<typeof trackedReplySchema>;

/** How many days back a fulfilled order's note is still read: longer than a delivered order is shown, for a note
 * marked delivered after its day. */
const NOTE_READ_DAYS = 30;

/** The delivery note an order's place is read from, or none: a confirmed order's, and a fulfilled one's only while it
 * may have just arrived. `today` is Vietnam's. */
export function trackedNoteId(order: Order, today: string): string | null {
  const { request, state } = order;
  if (!request) return null;
  if (state === 'confirmed') return request.id;
  return state === 'fulfilled' && request.day >= addDays(today, -NOTE_READ_DAYS)
    ? request.id
    : null;
}

/** A line, built field by field. */
function trackedLine(line: OrderLine, delivered: number | undefined): TrackedLine {
  const { name, unit, quantity, picks } = line;
  return {
    name,
    unit,
    quantity,
    ...(delivered === undefined ? {} : { delivered }),
    ...(picks
      ? {
          picks: {
            fields: picks.fields.map(({ key, label, names }) => ({
              key,
              label: { vi: label.vi, en: label.en },
              ...(names
                ? {
                    names: Object.fromEntries(
                      Object.entries(names).map(([value, { vi, en }]) => [value, { vi, en }]),
                    ),
                  }
                : {}),
            })),
            cells: picks.cells.map((cell) => ({ of: { ...cell.of }, quantity: cell.quantity })),
          },
        }
      : {}),
  };
}

/** Where the order stands for its customer, or null for one they are not shown: a draft, a cancelled or returned
 * one, one handed over or delivered by a carrier, and one delivered before yesterday. */
function placeOf(
  order: Order,
  note: DeliveryRequest | undefined,
  today: string,
): Pick<TrackedOrder, 'stage' | 'rest' | 'on' | 'carrier' | 'code'> | null {
  const shown = asShown(order, note);
  const coming = (day: string | undefined) =>
    day !== undefined && day >= today ? { on: day } : {};
  if (shown.state === 'fulfilled') {
    if (shown.outside || shown.returns || note?.id !== shown.request?.id) return null;
    if (note?.deliveredAt === undefined || note.state !== 'delivered') return null;
    const arrived = vietnamDay(note.deliveredAt);
    return arrived >= addDays(today, -1) ? { stage: 'delivered', on: arrived } : null;
  }
  if (shown.state !== 'confirmed') return null;
  const { outside } = shown;
  const carried =
    outside?.how === 'carrier'
      ? { carrier: outside.carrier, ...(outside.code ? { code: outside.code } : {}) }
      : {};
  const live = shown.request ? note : undefined;
  const left = live?.status === 'left';
  // whether the live note carries less than is still to deliver
  const some = live !== undefined && splitRest(shown).heldBack.length > 0;
  const due = live && !left ? coming(live.day) : {};
  if (shown.delivered?.length) {
    const rest = left ? (some ? 'someOnTheWay' : 'onTheWay') : some ? 'someWaiting' : 'waiting';
    return { stage: 'part', ...carried, ...(live ? { rest, ...due } : {}) };
  }
  if (outside?.how === 'carrier') return { stage: 'carrier', ...carried };
  if (live) {
    if (left) return { stage: some ? 'onTheWayPart' : 'onTheWay' };
    return { stage: some ? 'waitingPart' : 'waiting', ...due };
  }
  // one whose delivery failed or was cancelled came back: no day is promised again, and no reason is said
  return { stage: 'received', ...(order.request || order.dropped ? {} : coming(order.deliverOn)) };
}

/** An order as its customer is shown it, or null for one they are not. `note` is the one `trackedNoteId` named. */
export function trackedOrder(
  order: Order,
  note: DeliveryRequest | undefined,
  today: string,
): TrackedOrder | null {
  const place = placeOf(order, note, today);
  if (!place) return null;
  const shown = asShown(order, note);
  const came =
    place.stage !== 'delivered' && shown.delivered?.length
      ? new Map(deliveredOf(shown).map((one) => [one.productId, one.quantity]))
      : undefined;
  const words = order.lines.length === 0 ? order.message?.text : undefined;
  return {
    number: order.number,
    day: orderDayOf(order),
    ...place,
    lines: order.lines.map((line) =>
      trackedLine(line, came ? (came.get(line.productId) ?? 0) : undefined),
    ),
    ...(words === undefined ? {} : { message: words }),
  };
}

/** The customer's orders in the order the page lists them: the newest first. */
export const trackedNewestFirst = (orders: readonly TrackedOrder[]) =>
  [...orders].sort(newestOrdersFirst);
