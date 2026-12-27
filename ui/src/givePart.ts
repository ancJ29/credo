import { addQuantities, type Order, type OrderLine, restOf, thousandthsOf } from '@credo/shared';
import { plainNumberOf, quantityOf } from './number';

/** One line's box in the give: what the box holds as typed, and whether it is no quantity of this line. */
type PartBox = {
  productId: string;
  name: string;
  unit: string;
  rest: number;
  text: string;
  bad: boolean;
  /** What a bad box says where it is not "no quantity": a picked line's part, which is given whole or not at all. */
  says?: 'orders.pickWhole';
};

/** What the give's boxes say: each line's box, the lines to send (none where every box holds its line's whole rest,
 * the give of the whole rest) and whether the boxes may be pressed: every box a quantity within its line's rest or
 * left at nothing, and something given. */
export type Give = {
  boxes: PartBox[];
  lines: { productId: string; quantity: number }[] | undefined;
  ready: boolean;
};

/** The give of the rest of an order, each line's box holding what a person typed (`typed`, by product) or, untouched,
 * the line's whole rest. A box left empty or at 0 gives none of its line. The one function for the dialog, the card
 * and the tests. */
export function giveOf(
  rest: readonly OrderLine[],
  typed: Readonly<Record<string, string>>,
  language: string,
): Give {
  const asked: { productId: string; quantity: number }[] = [];
  const boxes = rest.map(({ productId, name, unit, quantity: left, picks }) => {
    const text = typed[productId] ?? plainNumberOf(left, language);
    const none = ['', '0'].includes(text.trim());
    const read = quantityOf(text, language);
    const quantity = read.kind === 'quantity' ? read.value : 0;
    const over = thousandthsOf(quantity) - thousandthsOf(left);
    const part = picks !== undefined && read.kind === 'quantity' && over !== 0;
    const bad = !none && (read.kind !== 'quantity' || over > 0 || part);
    if (!bad && !none) asked.push({ productId, quantity });
    return {
      productId,
      name,
      unit,
      rest: left,
      text,
      bad,
      ...(bad && part ? { says: 'orders.pickWhole' as const } : {}),
    };
  });
  const whole =
    asked.length === rest.length &&
    asked.every(
      ({ productId, quantity }) =>
        thousandthsOf(quantity) ===
        thousandthsOf(rest.find((one) => one.productId === productId)!.quantity),
    );
  return {
    boxes,
    lines: whole ? undefined : asked,
    ready: boxes.every(({ bad }) => !bad) && asked.length > 0,
  };
}

/** Of a confirmed order with a part delivered, how much of each line it has delivered of how much, by product; a line no part took is not named, nor is any line of an order with no part. */
export function deliveredOf(order: Order) {
  const delivered = new Map<string, { done: number; all: number; unit: string }>();
  if (order.state !== 'confirmed' || (order.delivered?.length ?? 0) === 0) return delivered;
  const rest = new Map(restOf(order).map(({ productId, quantity }) => [productId, quantity]));
  for (const { productId, quantity, unit } of order.lines) {
    const left = rest.get(productId) ?? 0;
    if (left !== quantity) {
      delivered.set(productId, { done: addQuantities(quantity, -left), all: quantity, unit });
    }
  }
  return delivered;
}
