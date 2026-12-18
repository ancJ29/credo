import {
  type OrderLine,
  type Quantity,
  QUANTITY_MAX,
  readNumberText,
  type ReturnLine,
  thousandthsOf,
} from '@credo/shared';

/** What a person typed in a return's two boxes of one line, by product. */
export type ReturnTyped = Readonly<Record<string, { quantity?: string; good?: string }>>;

/** One line's two boxes of the return: what each holds as typed, and whether it is no quantity of this line. */
type ReturnBox = {
  productId: string;
  name: string;
  unit: string;
  /** What of the line may still come back. */
  left: number;
  quantity: string;
  good: string;
  badQuantity: boolean;
  badGood: boolean;
};

/** What the return's boxes say: each line's boxes, the lines to send and whether they may be pressed: every box a
 * quantity (the first within what is left of its line, the second within what came back) or left empty, and
 * something returned. */
export type Return = { boxes: ReturnBox[]; lines: ReturnLine[]; ready: boolean };

const quantityBox = (text: string, language: string) => {
  const read = readNumberText(text, language, { minus: false, decimals: 3 });
  return read.kind === 'number' && read.value <= QUANTITY_MAX
    ? { value: read.value, bad: false }
    : { value: 0, bad: read.kind !== 'none' };
};

/** The return of what may still come back of an order, each line's two boxes holding what a person typed (`typed`):
 * a line whose first box is empty or 0 is not returned; the second box empty is nothing still good. The one
 * function for the dialog and the tests. */
export function returnOf(
  order: readonly OrderLine[],
  left: readonly Quantity[],
  typed: ReturnTyped,
  language: string,
): Return {
  const lines: ReturnLine[] = [];
  const boxes = left.map(({ productId, quantity: room }): ReturnBox => {
    const line = order.find((one) => one.productId === productId)!;
    const quantity = typed[productId]?.quantity ?? '';
    const good = typed[productId]?.good ?? '';
    const asked = quantityBox(quantity, language);
    const kept = quantityBox(good, language);
    const none = asked.value === 0 && !asked.bad;
    const badQuantity = asked.bad || thousandthsOf(asked.value) > thousandthsOf(room);
    const badGood = kept.bad || (!none && thousandthsOf(kept.value) > thousandthsOf(asked.value));
    if (!none && !badQuantity && !badGood) {
      lines.push({ productId, quantity: asked.value, good: kept.value });
    }
    return {
      productId,
      name: line.name,
      unit: line.unit,
      left: room,
      quantity,
      good,
      badQuantity,
      badGood: badGood || (none && kept.value > 0),
    };
  });
  return {
    boxes,
    lines,
    ready: boxes.every(({ badQuantity, badGood }) => !badQuantity && !badGood) && lines.length > 0,
  };
}
