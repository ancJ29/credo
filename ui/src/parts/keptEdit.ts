import { type CustomField, type OrderDoc } from '@credo/shared';
import { boxesOf, followOrder, type Moved } from '../orderFollow';
import { mergeExtra, ownStored, type OwnTexts, ownTextsOf } from '../ownTexts';
import type { OpenGrid, TypedBoxes, TypedForm } from '../typedOrders';
import type { FormBoxes, Lines } from './orderFormState';

/** An edit of a saved order kept on the device, as it comes back over the order as it is now. */

/** The boxes of a saved order as an edit is kept from them: every own field as its box would show it. */
export function typedBoxesOf(
  doc: OrderDoc,
  fields: readonly CustomField[],
  language: string,
): TypedBoxes {
  const { extra: _stored, ...boxes } = boxesOf(doc);
  return { ...boxes, own: ownTextsOf(language, fields, doc.record.extra) };
}

/** The boxes a confirmed order's correction was drawn over, with the message as its box holds it. The switch "no
 * products" is the draft's form's alone: once the correction holds a product, a row or one chosen, it is left off, so
 * that the product is not behind it where the order goes back to a draft. */
export function correctionBoxes(
  drawn: OrderDoc,
  rows: number,
  productId: string,
  said: Pick<FormBoxes, 'message' | 'photos'>,
): FormBoxes {
  const { message: _words, photos: _photos, noLines, ...was } = boxesOf(drawn);
  return { ...was, ...(noLines && rows === 0 && productId === '' ? { noLines } : {}), ...said };
}

/** A kept edit put over the order as it is now (`followOrder`, from the version it was typed on): the boxes it comes
 * back with, and what changed meanwhile. */
export function restoredEdit(
  found: TypedForm,
  doc: OrderDoc,
  fields: readonly CustomField[],
  language: string,
): { boxes: FormBoxes; changes: Moved[] } {
  const from = found.from!;
  const values = (texts: OwnTexts, typedIn: string) =>
    mergeExtra({}, ownStored(typedIn, fields, texts) as Parameters<typeof mergeExtra>[1]) as Record<
      string,
      unknown
    >;
  const formBoxes = ({ own, orderedOn, ...boxes }: TypedBoxes): FormBoxes => ({
    ...boxes,
    orderedOn: orderedOn ?? from.boxes.orderedOn ?? '',
    extra: values({ ...from.boxes.own, ...own }, found.language),
  });
  const now = boxesOf(doc);
  return followOrder(
    formBoxes(from.boxes),
    { ...now, extra: values(ownTextsOf(language, fields, doc.record.extra), language) },
    formBoxes(found.boxes),
  );
}

/** Whether a kept edit changed nothing but the lines, the note and the message, which is all a confirmed order
 * takes. */
export const linesAndNoteAlone = ({ boxes, from }: TypedForm) => {
  const rest = ({ customerId, walkInOn, buyer, orderedOn, deliverOn }: TypedBoxes) =>
    JSON.stringify([customerId, walkInOn, buyer, orderedOn, deliverOn]);
  return (
    !from ||
    (rest(boxes) === rest(from.boxes) &&
      Object.entries(boxes.own).every(([key, value]) => from.boxes.own[key] === value))
  );
};

/** The add row as it comes back: none where its product's line is picked and its grid is closed, since the quantity
 * box never adds to a picked line. */
export const restoredAddRow = (
  addRow: TypedForm['addRow'],
  lines: Lines,
  grid: OpenGrid | undefined,
) =>
  grid?.productId !== addRow.productId &&
  lines.some((line) => line.productId === addRow.productId && line.cells)
    ? undefined
    : addRow;
