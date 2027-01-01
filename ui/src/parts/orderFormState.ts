import {
  addDays,
  addQuantities,
  type Language,
  ORDER_AHEAD_DAYS,
  ORDER_BEHIND_DAYS,
  SEND_AHEAD_DAYS,
  amountOf,
  isUnnamed,
  isWalkIn,
  normalisePhone,
  phoneIsValid,
  phoneShown,
  orderDayOf,
  QUANTITY_MAX,
  sameValue,
  customerIdOf,
  type OrderCustomer,
  type OrderDoc,
  type OrderLine,
  type PickCell,
  picksOf,
  type CustomField,
  type Pin,
  type Product,
  type SaveOrderRequest,
} from '@credo/shared';
import { shownDay } from '../day';
import { textIn } from '../listSheet';
import { numberOf, quantityOf, type TypedQuantity } from '../number';
import type { Moved } from '../orderFollow';
import { pinOf, savedPoint } from '../pin';
import type { CarriedNote } from '../typedOrders';
import { sameCustomer, sameWords } from './orderBoxes';
import type { useTypedEdit } from './useTypedOrder';

/** The state machine of the order form: what its boxes hold, what is worked out from them, and the
 * request a save sends. Pure, so the form draws and this decides. */

export type Lines = { productId: string; quantity: number; cells?: PickCell[] }[];

/** A walk-in buyer as the four boxes hold them: the phone as its digits; and the pin of the address, where one was
 * confirmed. */
export type Buyer = {
  name: string;
  phone: string;
  address: string;
  mapUrl: string;
  pin?: Pin | undefined;
};
const NO_BUYER: Buyer = { name: '', phone: '', address: '', mapUrl: '' };

/** The name written for a walk-in buyer who gave none: "Khách lẻ · 0903-111-001". */
export const unnamedName = (word: string, phone: string) => `${word} · ${phoneShown(phone)}`;

/** The buyer an order's customer copy holds, as the boxes hold them, the name box empty where none was given; none
 * for a customer's copy. */
export const buyerOf = (customer: OrderCustomer | undefined): Buyer => {
  if (!customer || !isWalkIn(customer)) return NO_BUYER;
  const pin = pinOf(customer.extra);
  return {
    name: customer.unnamed ? '' : customer.name,
    phone: normalisePhone(textIn(customer.extra['phone'])),
    address: textIn(customer.extra['address']),
    mapUrl: textIn(customer.extra['mapUrl']),
    ...(pin ? { pin } : {}),
  };
};

/** What the customer box holds for an order: the customer's id, none for a walk-in buyer (the switch holds that). */
export const choiceOf = (customer: OrderCustomer | undefined) =>
  customer ? (customerIdOf(customer) ?? '') : '';

/** Whether an order's buyer is a walk-in ("Khách lẻ"): the switch's start. */
export const walkInOf = (customer: OrderCustomer | undefined) =>
  customer !== undefined && isWalkIn(customer);

/** An order already saved, with what its page does when a step goes through and when someone's
 * newer record is asked for. */
export type Existing = {
  doc: OrderDoc;
  /** The form holds typed changes not saved yet, or no longer does: the page keeps the form, whatever its width, while it does. */
  onDirty: (dirty: boolean) => void;
  /** The edit kept on the device (`useTypedEdit`): what the form starts from, and what keeps and lets go of it. */
  edit?: ReturnType<typeof useTypedEdit>;
  /** This person has "Sửa đơn" on the order as it stands: said where a draft's form is locked. */
  mayCorrect?: boolean;
};

/** What a new order starts from when it is a copy, and where it came from. */
export type CopyStart = {
  customerId: string;
  /** The original's buyer where it was for a walk-in (`customerId` is then empty). */
  walkIn?: Buyer;
  lines: Lines;
  note?: CarriedNote;
  /** The customer's words, of an order with no products alone: there they are the goods. */
  message?: string;
  /** The original has photos, which are not copied. */
  photosLeft?: true;
  from: { id: string; number: string };
};

/** A copy takes the original's buyer, lines and note, and its words only where it has no product. Its days, urgent
 * mark, own fields, photos, memos and prices stay with the original. */
export function copyStart({ record }: OrderDoc): CopyStart {
  const { customer, note, message, lines } = record;
  const buyer = isWalkIn(customer) ? buyerOf(customer) : undefined;
  const customerId = customerIdOf(customer) ?? '';
  return {
    customerId,
    ...(buyer ? { walkIn: buyer } : {}),
    lines: lines.map(({ productId, quantity, picks }) => ({
      productId,
      quantity,
      ...(picks ? { cells: picks.cells } : {}),
    })),
    ...(note
      ? {
          note: {
            text: note,
            customerId,
            ...(buyer ? { name: buyer.name, phone: buyer.phone } : {}),
          },
        }
      : {}),
    ...(lines.length === 0 && message?.text !== undefined ? { message: message.text } : {}),
    ...(message?.photos?.length ? { photosLeft: true as const } : {}),
    from: { id: record.id, number: record.number },
  };
}

/** Another buyer than a copied note's is chosen; with nobody chosen, none is. A buyer with no name is told by the
 * phone, against an original with none, or where the company takes such a buyer (`mayUnnamed`). */
export function otherBuyer(
  note: CarriedNote,
  { walkInOn, customerId, buyer }: Pick<FormBoxes, 'walkInOn' | 'customerId' | 'buyer'>,
  mayUnnamed = false,
) {
  if (!walkInOn) return customerId !== '' && customerId !== note.customerId;
  const name = buyer.name.trim();
  if (name === '') {
    const told = note.name === '' || mayUnnamed;
    return told && phoneIsValid(buyer.phone) && buyer.phone !== note.phone;
  }
  // the same walk-in by the name, or by a phone whose name was put right
  return name !== note.name && !(note.phone && buyer.phone === note.phone);
}

/** A card with nothing chosen holds the quantity 0: no line yet, which no save sends. */
export const figured = (lines: Lines) => lines.filter((line) => line.quantity !== 0);

/** What an order's lines hold, a unit at a time, in the order they first name them: "170 cái, 20 đôi"; '' for none. */
export function unitSums(lines: Lines, products: readonly Product[], language: Language): string {
  const sums = new Map<string, number>();
  for (const { productId, quantity } of figured(lines)) {
    const unit = products.find((one) => one.id === productId)?.unit;
    if (unit !== undefined) sums.set(unit, addQuantities(sums.get(unit) ?? 0, quantity));
  }
  return [...sums].map(([unit, sum]) => `${numberOf(sum, language)} ${unit}`).join(', ');
}

/** A product added twice is one line: its quantity grows, up to the most a line holds. Given `cells` (the grid's),
 * they are the line's figures, in place of what it held; the quantity box never adds to a line that is picked. */
export function joined(
  lines: Lines,
  productId: string,
  quantity: number,
  cells?: PickCell[],
): Lines {
  const kept = lines.find((line) => line.productId === productId);
  if (cells) {
    const line = { productId, quantity, cells };
    return kept ? lines.map((one) => (one === kept ? line : one)) : [...lines, line];
  }
  if (kept?.cells) return lines;
  const grown = Math.min(addQuantities(kept?.quantity ?? 0, quantity), QUANTITY_MAX);
  return kept
    ? lines.map((line) => (line === kept ? { ...line, quantity: grown } : line))
    : [...lines, { productId, quantity: grown }];
}

/** The add row as a save finds it: a product chosen and not yet pressed into the list is a line when the order is saved;
 * a name typed and never chosen, and a text that is no quantity, hold the save. A quantity left empty counts as one. */
export const rowInHand = (productId: string, productText: string, typed: TypedQuantity) => ({
  inHand: productId !== '',
  badProduct: productId === '' && productText.trim() !== '',
  badQuantity: typed.kind === 'bad',
  quantity: typed.kind === 'quantity' ? typed.value : 1,
});

export const noteOf = (doc: OrderDoc | null) => doc?.record.note ?? '';

/** What an order says of no products and of the message's box, each left out where it is off or empty. */
export const messageOf = (
  doc: OrderDoc | null,
): Pick<FormBoxes, 'noLines' | 'message' | 'photos'> => ({
  ...(doc?.record.lines.length === 0 ? { noLines: true } : {}),
  ...(doc?.record.message?.text === undefined ? {} : { message: doc.record.message.text }),
  ...(doc?.record.message?.photos === undefined ? {} : { photos: doc.record.message.photos }),
});

export const linesOf = (doc: OrderDoc | null): Lines =>
  doc?.record.lines.map(({ productId, quantity, picks }) => ({
    productId,
    quantity,
    ...(picks ? { cells: picks.cells } : {}),
  })) ?? [];

/** Lines taken from the device or from another order, their cells kept only where the save would take them: every
 * field still ticked, or held by the saved order's own line. Else the line keeps its quantity alone. */
export const keptLines = (
  lines: Lines,
  fields: readonly CustomField[],
  doc: OrderDoc | null,
): Lines =>
  lines.map((line) => {
    if (!line.cells) return line;
    const held = doc?.record.lines.find((one) => one.productId === line.productId)?.picks;
    return picksOf(line.cells, fields, held)
      ? line
      : { productId: line.productId, quantity: line.quantity };
  });

/** What the boxes of the form hold. */
export type FormBoxes = {
  customerId: string;
  walkInOn: boolean;
  buyer: Buyer;
  lines: Lines;
  note: string;
  /** The order has no products (`hasNoProducts`); left out, it has some or nothing yet. */
  noLines?: boolean;
  /** The customer's words; left out, none. */
  message?: string;
  /** The ids of the customer's photos; left out, none. */
  photos?: string[];
  orderedOn: string;
  deliverOn: string;
  /** The order's `extra` as the boxes of its own fields would store it (`useOwnBoxes`); left out, the order's stays. */
  extra?: Record<string, unknown>;
};

/** The form's boxes against an order: whether each part holds what the order holds (a null order holds nothing). */
export function heldBy(boxes: FormBoxes, madeDay: string) {
  const customer = (order: OrderDoc | null) => {
    const copy = order?.record.customer;
    const kept = { walkInOn: walkInOf(copy), customerId: choiceOf(copy), buyer: buyerOf(copy) };
    return boxes.walkInOn === kept.walkInOn && sameCustomer(boxes, kept, 'held');
  };
  // an order with no products: what counts is that the saved one has none either
  const lines = (order: OrderDoc | null) =>
    boxes.noLines
      ? order !== null && order.record.lines.length === 0
      : sameValue(figured(boxes.lines), linesOf(order));
  const photos = (order: OrderDoc | null) =>
    sameValue(boxes.photos ?? [], messageOf(order).photos ?? []);
  const message = (order: OrderDoc | null) =>
    sameWords(boxes.message ?? '', messageOf(order).message ?? '') && photos(order);
  const note = (order: OrderDoc | null) => sameWords(boxes.note, noteOf(order));
  const ordered = (order: OrderDoc | null) =>
    boxes.orderedOn === (order ? orderDayOf(order.record) : madeDay);
  const deliver = (order: OrderDoc | null) => boxes.deliverOn === (order?.record.deliverOn ?? '');
  const own = (order: OrderDoc | null) =>
    boxes.extra === undefined || sameValue(boxes.extra, order?.record.extra ?? {});
  // a part that can move under the form and has no check here does not compile
  const parts: Record<Moved['part'], (order: OrderDoc | null) => boolean> = {
    customer,
    line: lines,
    note,
    message,
    photos,
    orderedOn: ordered,
    deliverOn: deliver,
    own,
  };
  const all = (order: OrderDoc | null) => Object.values(parts).every((held) => held(order));
  return { customer, lines, note, message, ordered, deliver, own, all };
}

/** The order's lines as drawn: a line already saved at the price it was saved at, a line added now at
 * the list's price; a line holds a price and its amount, or neither (a product with no price). A line
 * whose product the list no longer holds is left out. A picked line says how its quantity is made up, in the words of
 * the products' fields (`fields`) or of the saved line. */
export function pricedLines(
  lines: Lines,
  products: Product[],
  doc: OrderDoc | null,
  fields: readonly CustomField[] = [],
) {
  return lines.flatMap((line) => {
    const product = products.find((one) => one.id === line.productId);
    if (!product) return [];
    const was = doc?.record.lines.find((one) => one.productId === line.productId);
    const saved = was?.price ?? product.price;
    const picks = line.cells && picksOf(line.cells, fields, was?.picks);
    return [
      {
        productId: product.id,
        code: product.code,
        name: product.name,
        unit: product.unit,
        quantity: line.quantity,
        ...(saved === undefined ? {} : { price: saved, amount: amountOf(saved, line.quantity) }),
        ...(picks ? { picks } : {}),
      } satisfies OrderLine,
    ];
  });
}

/** The first and the last day a day box takes, as they are shown: the order's own day around the day typed in, the
 * planned delivery from the order's day on. */
export function dayRange(
  of: 'orders.orderDateRange' | 'orders.deliverDateRange',
  madeDay: string,
  orderedOn: string,
  language: Language,
) {
  const [first, last] =
    of === 'orders.orderDateRange'
      ? [addDays(madeDay, -ORDER_BEHIND_DAYS), addDays(madeDay, ORDER_AHEAD_DAYS)]
      : [orderedOn || madeDay, addDays(madeDay, SEND_AHEAD_DAYS)];
  return { first: shownDay(first, language), last: shownDay(last, language) };
}

/** The one rule of "no products": no line, none chosen, and the customer's words or a photo of theirs in their place,
 * or a saved order that was made with nothing at all. */
export const hasNoProducts = (
  doc: OrderDoc | null,
  lines: Lines,
  productId: string,
  message: string,
  photos: readonly string[],
) =>
  lines.length === 0 &&
  productId === '' &&
  (message.trim() !== '' ||
    photos.length > 0 ||
    (doc !== null && doc.record.lines.length === 0 && !doc.record.message));

/** The step a phone's new order shows: the one asked for (`?step=N`, a number past the last being the last, none the
 * first), or the first unfinished one if an earlier one is not valid. */
export function stepOf(asked: number, ready: boolean[]): number {
  const wanted = Number.isInteger(asked) && asked >= 1 ? Math.min(asked, ready.length) : 1;
  return Math.min(wanted, ready.findIndex((one) => !one) + 1 || ready.length);
}

/** The message as a save asks it, its words and its photos' ids; `null`, which takes it off, for neither. */
export const askedMessage = ({ message, photos = [] }: Pick<FormBoxes, 'message' | 'photos'>) => {
  const text = message?.trim();
  if (!text && photos.length === 0) return null;
  return { ...(text ? { text } : {}), ...(photos.length > 0 ? { photos } : {}) };
};

/** The body a save sends: what the boxes hold over the version they were drawn from, and the
 * rows it changes. `sent` is the lines with the row in hand taken in. */
export function saveOf(
  boxes: FormBoxes,
  sent: Lines,
  context: {
    doc: OrderDoc | null;
    madeDay: string;
    copyFrom: string | undefined;
    urgent: boolean;
    repriced: boolean;
    /** Whether the company pins (`pinOn`): the buyer's pin then stands whatever the address says. */
    pins?: boolean;
    /** "Khách lẻ": given, a walk-in with a phone and no name is sent as unnamed, by a name written from the phone. */
    walkInWord?: string;
  },
): { request: SaveOrderRequest & { copiedFrom?: string; urgent?: true }; changed: string[] } {
  const { doc, madeDay } = context;
  const lines = figured(sent);
  const { buyer, walkInOn, note, orderedOn, deliverOn } = boxes;
  const held = heldBy(boxes, madeDay);
  const named = buyer.name.trim();
  const word = context.walkInWord;
  const unnamed = named === '' && buyer.phone !== '' && word !== undefined;
  const was = doc?.record.customer;
  // the saved name stands while its phone does, whatever language the page is read in now
  const written =
    unnamed && was && isUnnamed(was) && buyerOf(was).phone === buyer.phone
      ? was.name
      : unnamedName(word ?? '', buyer.phone);
  return {
    request: {
      ...(walkInOn
        ? {
            walkIn: {
              name: unnamed ? written : named,
              ...(unnamed ? { unnamed: true as const } : {}),
              ...(buyer.phone ? { phone: buyer.phone } : {}),
              ...(buyer.address.trim() ? { address: buyer.address.trim() } : {}),
              ...(buyer.address.trim() && buyer.mapUrl.trim()
                ? { mapUrl: buyer.mapUrl.trim() }
                : {}),
              ...(buyer.address.trim() ? savedPoint(context.pins, buyer.pin, buyer.address) : {}),
            },
          }
        : { customerId: boxes.customerId }),
      lines,
      ...(boxes.noLines ? { noLines: true as const } : {}),
      // Sent only where it differs from the order's: emptied, it is taken off.
      ...(held.message(doc) ? {} : { message: askedMessage(boxes) }),
      extra: boxes.extra ?? doc?.record.extra ?? {},
      ...(context.copyFrom ? { copiedFrom: context.copyFrom } : {}),
      ...(context.urgent ? { urgent: true as const } : {}),
      ...(held.note(null) && held.note(doc) ? {} : { note: note.trim() }),
      // Sent only where it is set (not the day typed in) or the draft held one, so a body without it is as before.
      ...(orderedOn !== madeDay || doc?.record.orderedOn !== undefined ? { orderedOn } : {}),
      // The plan: '' clears the one a draft held; none and none sends nothing.
      ...(deliverOn !== '' || doc?.record.deliverOn !== undefined ? { deliverOn } : {}),
      ...(doc ? { version: doc.v } : {}),
    },
    changed: [
      ...(held.customer(doc) && held.ordered(doc) && held.deliver(doc) ? [] : ['details']),
      ...(held.own(doc) ? [] : ['own']),
      ...(sameValue(lines, linesOf(doc)) && !context.repriced && held.message(doc)
        ? []
        : ['lines']),
    ],
  };
}

/** A phone draws an order's quantity row only once a product is chosen (`ui.md` 4.5): while it is not drawn, what the
 * box holds is kept and counts for nothing. */
export function quantityRow(
  phone: boolean,
  productId: string,
  typed: TypedQuantity,
  language: Language,
) {
  const hidden = phone && productId === '';
  return { hidden, counted: hidden ? quantityOf('', language) : typed };
}
