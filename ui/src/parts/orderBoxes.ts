import { pickCellsSchema, pointOf, sameValue } from '@credo/shared';
import type { OwnTexts } from '../ownTexts';
import type { TypedBoxes } from '../typedOrders';
import type { FormBoxes } from './orderFormState';

/** The one table of the order form's boxes, as the device keeps them: typed over every key, so that a box added and
 * forgotten here does not compile. Also the one comparison of a customer, a note and a message. */

type Box<Value> = {
  /** Left out of what is kept while it is off or none. */
  leftOut?: true;
  /** Nothing typed in it; `filledDay` is the planned day the app filled by itself. */
  empty: (value: Value, filledDay: string) => boolean;
  /** What a confirmed order's correction makes of a change of it. `'taken'`: the correction takes it. Else the box must
   * stand as it was typed on for a kept edit to go on over a confirmed order, and `unmoved` says whether it does. */
  corrected: 'taken' | { unmoved: (now: Value, from: Value) => boolean };
  /** Whether a value read back from the device is one. */
  reads: (value: unknown) => boolean;
};

export const isObject = (one: unknown): one is Record<string, unknown> =>
  typeof one === 'object' && one !== null && !Array.isArray(one);

export const areStrings = (one: unknown, keys: readonly string[]) =>
  isObject(one) && keys.every((key) => typeof one[key] === 'string');

/** A buyer's pin as kept: none, or a whole one. */
const isPin = (one: unknown) =>
  one === undefined ||
  (isObject(one) && typeof one['address'] === 'string' && pointOf(one) !== undefined);

const isString = (one: unknown) => typeof one === 'string';

/** As it was typed, untrimmed. */
const unmoved = (now: unknown, from: unknown) => JSON.stringify(now) === JSON.stringify(from);

const BUYER_TEXTS = ['name', 'phone', 'address', 'mapUrl'] as const;

/** In the order the device's text holds them. */
const BOXES: { [Key in keyof Required<TypedBoxes>]: Box<TypedBoxes[Key]> } = {
  customerId: { empty: (id) => id === '', corrected: { unmoved }, reads: isString },
  walkInOn: {
    empty: (on) => !on,
    corrected: { unmoved },
    reads: (one) => typeof one === 'boolean',
  },
  buyer: {
    // the pin alone is not typed work: its address is written with it
    empty: (buyer) => BUYER_TEXTS.every((key) => buyer[key] === ''),
    corrected: { unmoved },
    reads: (one) => areStrings(one, BUYER_TEXTS) && isPin((one as Record<string, unknown>)['pin']),
  },
  lines: {
    empty: (lines) => lines.length === 0,
    corrected: 'taken',
    reads: (lines) =>
      Array.isArray(lines) &&
      lines.every(
        (line) =>
          isObject(line) &&
          typeof line['productId'] === 'string' &&
          typeof line['quantity'] === 'number' &&
          (line['cells'] === undefined || pickCellsSchema.safeParse(line['cells']).success),
      ),
  },
  note: { empty: (note) => note === '', corrected: 'taken', reads: isString },
  // the three below are left out by a form that holds none, one kept before they were stored too
  noLines: {
    leftOut: true,
    empty: (on) => !on,
    // not a box of a correction, which sends the lines it shows: it never holds a kept edit back
    corrected: 'taken',
    reads: (one) => one === undefined || typeof one === 'boolean',
  },
  message: {
    leftOut: true,
    empty: (words) => !words,
    corrected: 'taken',
    reads: (one) => one === undefined || isString(one),
  },
  photos: {
    leftOut: true,
    empty: (ids) => !ids?.length,
    corrected: 'taken',
    reads: (one) => one === undefined || (Array.isArray(one) && one.every(isString)),
  },
  // none while nobody chose a day
  orderedOn: {
    empty: (day) => day === null,
    corrected: { unmoved },
    reads: (one) => one === null || isString(one),
  },
  deliverOn: {
    // the day the app filled is not typed work
    empty: (day, filledDay) => day === '' || day === filledDay,
    corrected: { unmoved },
    reads: isString,
  },
  own: {
    empty: (texts) => Object.keys(texts).length === 0,
    // the fields typed alone are asked: one the edit no longer holds stands
    corrected: {
      unmoved: (now, from) => Object.entries(now).every(([key, text]) => from[key] === text),
    },
    reads: (one) => isObject(one) && Object.values(one).every(isString),
  },
};

const KEYS = Object.keys(BOXES) as (keyof TypedBoxes)[];

/** One box asked with its own value: the table's type pairs each key with the value of that key. */
const ask = <Key extends keyof TypedBoxes>(key: Key) => BOXES[key] as Box<TypedBoxes[Key]>;

/** What the device keeps of a form's boxes: the order's day as chosen, and the own fields as typed. */
export function typedOf(
  boxes: Omit<FormBoxes, 'orderedOn' | 'extra'>,
  orderedOn: string | null,
  own: OwnTexts,
): TypedBoxes {
  const all: Partial<TypedBoxes> = { ...boxes, orderedOn, own };
  return Object.fromEntries(
    KEYS.filter((key) => !ask(key).leftOut || all[key]).map((key) => [key, all[key]]),
  ) as TypedBoxes;
}

/** Whether no box holds anything typed. */
export const boxesEmpty = (boxes: TypedBoxes, filledDay: string) =>
  KEYS.every((key) => ask(key).empty(boxes[key], filledDay));

/** Whether only what a confirmed order's correction takes was changed. */
export const correctionAlone = (now: TypedBoxes, from: TypedBoxes) =>
  KEYS.every((key) => {
    const { corrected } = ask(key);
    return corrected === 'taken' || corrected.unmoved(now[key], from[key]);
  });

/** Whether a value read back from the device holds the boxes. */
export const isBoxes = (one: unknown) =>
  isObject(one) && KEYS.every((key) => BOXES[key].reads(one[key]));

const trimmed = (text: string) => text.trim();
const asHeld = (text: string) => text;

type CustomerBoxes = Pick<FormBoxes, 'walkInOn' | 'customerId' | 'buyer'>;

const customerValue = ({ walkInOn, customerId, buyer }: CustomerBoxes, text: typeof trimmed) =>
  walkInOn
    ? [
        true,
        text(buyer.name),
        buyer.phone,
        text(buyer.address),
        text(buyer.mapUrl),
        (buyer.pin && pointOf(buyer.pin)) ?? null,
      ]
    : [false, customerId];

/** Whether the customer typed is the one `against` holds: the switch decides which boxes count. `against` is another
 * form's boxes, trimmed as these are, or an order's own (`held`), taken as it stands. */
export const sameCustomer = (typed: CustomerBoxes, against: CustomerBoxes, held?: 'held') =>
  sameValue(
    customerValue(typed, trimmed),
    customerValue(against, held === 'held' ? asHeld : trimmed),
  );

/** Whether the note or the message typed says `words`, taken as they stand. */
export const sameWords = (typed: string, words: string) => typed.trim() === words;
