import {
  orderDayOf,
  type OrderDoc,
  pinnedAt,
  type PickCell,
  sameValue,
  type SaveOrderRequest,
} from '@credo/shared';
import {
  buyerOf,
  choiceOf,
  type FormBoxes,
  type Lines,
  linesOf,
  messageOf,
  noteOf,
  walkInOf,
} from './parts/orderFormState';
import { pinOf } from './pin';

/** An order changed under the person who types on it: what of theirs is taken into the boxes, and what is said.
 * Part by part: only they changed it, theirs is taken; only the person did, or both did, the person's stays. */

export type CustomerPart = Pick<FormBoxes, 'walkInOn' | 'customerId' | 'buyer'>;

/** One part of theirs that changed: the value it had, the value it has and the value in the box. `typed`: the person
 * had changed it too, so the box keeps theirs; `same`: what was typed is what it became, so nothing is said. */
type Change<Part, Value> = {
  part: Part;
  /** The product of a line, the key of an own field; '' for the others. */
  id: string;
  was: Value;
  now: Value;
  mine: Value;
  typed: boolean;
  same: boolean;
};

/** A line's value is one part: its quantity alone, or with its cells where it was picked. */
export type LineValue = number | { quantity: number; cells: PickCell[] };

export type Moved =
  | Change<'customer', CustomerPart>
  | Change<'line', LineValue | undefined>
  | Change<'note' | 'message' | 'orderedOn' | 'deliverOn', string>
  | Change<'photos', string[]>
  | Change<'own', unknown>;

/** The boxes of a form drawn from an order. */
export const boxesOf = (doc: OrderDoc): FormBoxes => ({
  customerId: choiceOf(doc.record.customer),
  walkInOn: walkInOf(doc.record.customer),
  buyer: buyerOf(doc.record.customer),
  lines: linesOf(doc),
  note: noteOf(doc),
  ...messageOf(doc),
  orderedOn: orderDayOf(doc.record),
  deliverOn: doc.record.deliverOn ?? '',
  extra: doc.record.extra,
});

const customerOf = ({ walkInOn, customerId, buyer }: CustomerPart) =>
  walkInOn
    ? [
        true,
        buyer.name.trim(),
        buyer.phone,
        buyer.address.trim(),
        buyer.mapUrl.trim(),
        pinnedAt(buyer.pin, buyer.address) ?? null,
      ]
    : [false, customerId];

/** Whether two values of a part are one. A quantity that is no number (a box's bad text) is nobody else's value. */
const equal = (part: Moved['part'], a: unknown, b: unknown) => {
  if (part === 'customer')
    return sameValue(customerOf(a as CustomerPart), customerOf(b as CustomerPart));
  if (part === 'note' || part === 'message') return (a as string).trim() === (b as string).trim();
  return Object.is(a, b) || sameValue(a, b);
};

function change<Part extends Moved['part'], Value>(
  part: Part,
  id: string,
  was: Value,
  now: Value,
  mine: Value,
): Change<Part, Value>[] {
  if (equal(part, was, now)) return [];
  return [
    { part, id, was, now, mine, typed: !equal(part, mine, was), same: equal(part, mine, now) },
  ];
}

/** Whether the box takes their value: they changed it and the person did not. */
const taken = (changes: readonly Moved[]) => changes.length > 0 && !changes[0].typed;

const values = (lines: Lines) =>
  new Map(
    lines.map(({ productId, quantity, cells }) => [
      productId,
      (cells ? { quantity, cells } : quantity) as LineValue,
    ]),
  );

const lineOf = (productId: string, value: LineValue) =>
  typeof value === 'number' ? { productId, quantity: value } : { productId, ...value };

function followLines(was: Lines, now: Lines, mine: Lines) {
  const [before, after, held] = [values(was), values(now), values(mine)];
  const ids = [...new Set([...held.keys(), ...after.keys(), ...before.keys()])];
  const changes = ids.flatMap((id) =>
    change('line', id, before.get(id), after.get(id), held.get(id)),
  );
  if (changes.length === 0) return { lines: mine, changes };
  // nothing typed on the lines: theirs as they stand, in their order
  if (sameValue(mine, was)) return { lines: now, changes };
  const theirs = new Set(changes.filter((one) => !one.typed).map((one) => one.id));
  const lines = [
    ...mine.flatMap((line) => {
      if (!theirs.has(line.productId)) return [line];
      const value = after.get(line.productId);
      return value === undefined ? [] : [lineOf(line.productId, value)];
    }),
    ...now.filter((line) => theirs.has(line.productId) && !held.has(line.productId)),
  ];
  return { lines, changes };
}

/** The boxes `mine` follows the order from the version they were drawn from (`was`) to the newer one (`now`). */
export function followOrder(was: FormBoxes, now: FormBoxes, mine: FormBoxes) {
  const customer = change<'customer', CustomerPart>('customer', '', was, now, mine);
  const note = change('note', '', was.note, now.note, mine.note);
  const message = change('message', '', was.message ?? '', now.message ?? '', mine.message ?? '');
  // the switch is followed in silence, the lines say what changed: theirs where the person did not move it
  const noLines = !!mine.noLines === !!was.noLines ? now.noLines : mine.noLines;
  const words = taken(message) ? now.message : mine.message;
  const pictured = change('photos', '', was.photos ?? [], now.photos ?? [], mine.photos ?? []);
  const photos = taken(pictured) ? now.photos : mine.photos;
  const ordered = change('orderedOn', '', was.orderedOn, now.orderedOn, mine.orderedOn);
  const deliver = change('deliverOn', '', was.deliverOn, now.deliverOn, mine.deliverOn);
  const { lines, changes: lineChanges } = followLines(was.lines, now.lines, mine.lines);
  const [before, after] = [was.extra ?? {}, now.extra ?? {}];
  const held = mine.extra ?? before;
  const extra = { ...held };
  const own = Object.keys({ ...before, ...after, ...held }).flatMap((key) => {
    const changed = change('own', key, before[key], after[key], held[key]);
    if (taken(changed)) {
      if (after[key] === undefined) delete extra[key];
      else extra[key] = after[key];
    }
    return changed;
  });
  const from = taken(customer) ? now : mine;
  const boxes: FormBoxes = {
    customerId: from.customerId,
    walkInOn: from.walkInOn,
    buyer: from.buyer,
    lines,
    note: taken(note) ? now.note : mine.note,
    ...(noLines ? { noLines } : {}),
    ...(words ? { message: words } : {}),
    ...(photos?.length ? { photos } : {}),
    orderedOn: taken(ordered) ? now.orderedOn : mine.orderedOn,
    deliverOn: taken(deliver) ? now.deliverOn : mine.deliverOn,
    ...(mine.extra === undefined ? {} : { extra }),
  };
  const changes: Moved[] = [
    ...customer,
    ...lineChanges,
    ...note,
    ...message,
    ...pictured,
    ...ordered,
    ...deliver,
    ...own,
  ];
  return { boxes, changes };
}

/** What is to be said after one more newer version: each part once, from the value the person last saw it with;
 * a part back at that value, or now what was typed, is not said. */
export function gather(before: readonly Moved[], next: readonly Moved[]): Moved[] {
  const all = new Map(before.map((one) => [`${one.part}:${one.id}`, one]));
  for (const one of next) {
    const key = `${one.part}:${one.id}`;
    const first = all.get(key);
    all.set(key, first ? ({ ...one, was: first.was } as Moved) : one);
  }
  return [...all.values()].filter((one) => !one.same && !equal(one.part, one.was, one.now));
}

/** What the boxes held as a draft's save sent them. */
export function boxesOfRequest(request: SaveOrderRequest, drawn: OrderDoc): FormBoxes {
  const was = boxesOf(drawn);
  const { walkIn } = request;
  return {
    customerId: request.customerId ?? '',
    walkInOn: walkIn !== undefined,
    buyer: walkIn
      ? {
          name: walkIn.name,
          phone: walkIn.phone ?? '',
          address: walkIn.address ?? '',
          mapUrl: walkIn.mapUrl ?? '',
          ...(walkIn.lat === undefined
            ? {}
            : { pin: pinOf({ ...walkIn, address: walkIn.address }) }),
        }
      : was.buyer,
    lines: request.lines,
    note: request.note ?? was.note,
    ...(request.noLines ? { noLines: true } : {}),
    ...(request.message === undefined
      ? {
          ...(was.message === undefined ? {} : { message: was.message }),
          ...(was.photos === undefined ? {} : { photos: was.photos }),
        }
      : {
          ...(request.message?.text === undefined ? {} : { message: request.message.text }),
          ...(request.message?.photos === undefined ? {} : { photos: request.message.photos }),
        }),
    orderedOn: request.orderedOn ?? drawn.record.day,
    deliverOn: request.deliverOn ?? was.deliverOn,
    extra: request.extra,
  };
}

/** A save refused because the order moved, sent again by itself only where nothing of the form changed (or became
 * just what was typed): the version to send it over, with the order's values the form does not hold; else null,
 * and what changed is said before the next press. `inForm` says which changes the form holds. */
export function againOver(
  drawn: OrderDoc,
  theirs: OrderDoc,
  mine: FormBoxes,
  inForm: (one: Moved) => boolean,
) {
  const { boxes, changes } = followOrder(boxesOf(drawn), boxesOf(theirs), mine);
  return changes.some((one) => !one.same && inForm(one))
    ? null
    : { version: theirs.v, extra: boxes.extra! };
}
