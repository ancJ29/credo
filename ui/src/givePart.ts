import {
  addQuantities,
  type AskedLine,
  cellsWithin,
  type Order,
  type OrderLine,
  type PickCell,
  type Picks,
  restOf,
  sameValue,
  thousandthsOf,
} from '@credo/shared';
import { plainNumberOf, quantityOf } from './number';

/** One line's box in the give: what the box holds as typed, and whether it is no quantity of this line. */
type PartBox = {
  productId: string;
  name: string;
  unit: string;
  rest: number;
  text: string;
  bad: boolean;
  code: string;
  /** A picked line's: what is left of it (`of`) and the cells this delivery takes, none to leave the product for later.
   * It has no box of its own: the cells are picked in the grid. */
  picked?: { of: Picks; cells: PickCell[] };
  /** A picked line's cells that pass what is left of their size now, each with its values and what is left. */
  short?: { of: PickCell['of']; left: number }[];
};

/** What the give's boxes say: each line's box, the lines to send (none where every box holds its line's whole rest,
 * the give of the whole rest) and whether the boxes may be pressed: every box a quantity within its line's rest or
 * left at nothing, and something given. */
export type Give = {
  boxes: PartBox[];
  lines: AskedLine[] | undefined;
  ready: boolean;
};

const sumOf = (cells: readonly PickCell[]) =>
  cells.reduce((all, cell) => addQuantities(all, cell.quantity), 0);

/** The give of the rest of an order, each line's box holding what a person typed (`typed`, by product) or, untouched,
 * the line's whole rest. A box left empty or at 0 gives none of its line. A picked line takes the cells picked for it
 * (`chosen`, by product), or all that is left while none are. The give never takes more than a person picked or typed:
 * cells that pass what is left now are kept and hold it, as a figure typed for a line picked since does, and cells
 * picked for a line that lost its sizes are its figure. The one function for the dialog, the card and the tests. */
export function giveOf(
  rest: readonly OrderLine[],
  typed: Readonly<Record<string, string>>,
  language: string,
  chosen: Readonly<Record<string, PickCell[]>> = {},
): Give {
  const asked: AskedLine[] = [];
  const boxes = rest.map(({ productId, code, name, unit, quantity: left, picks }): PartBox => {
    const wanted = chosen[productId];
    if (picks) {
      // a figure typed before the line had sizes cannot be shared among them
      const before = wanted === undefined ? typed[productId] : undefined;
      const read = before === undefined ? undefined : quantityOf(before, language);
      const under = read?.kind === 'quantity' && thousandthsOf(read.value) < thousandthsOf(left);
      const nothing = before !== undefined && ['', '0'].includes(before.trim());
      const cells = wanted ?? (nothing || under ? [] : picks.cells);
      const short = cells.flatMap(({ of, quantity }) => {
        if (cellsWithin(picks.cells, [{ of, quantity }])) return [];
        const same = picks.cells.filter((cell) => sameValue(cell.of, of));
        return [{ of, left: same.reduce((all, cell) => addQuantities(all, cell.quantity), 0) }];
      });
      const bad = short.length > 0 || under;
      if (!bad && cells.length > 0) asked.push({ productId, quantity: sumOf(cells), cells });
      const box = { productId, code, name, unit, rest: left, text: '', bad };
      return { ...box, picked: { of: picks, cells }, ...(short.length > 0 ? { short } : {}) };
    }
    const text = typed[productId] ?? plainNumberOf(wanted ? sumOf(wanted) : left, language);
    const none = ['', '0'].includes(text.trim());
    const read = quantityOf(text, language);
    const quantity = read.kind === 'quantity' ? read.value : 0;
    const bad =
      !none && (read.kind !== 'quantity' || thousandthsOf(quantity) > thousandthsOf(left));
    if (!bad && !none) asked.push({ productId, quantity });
    return { productId, code, name, unit, rest: left, text, bad };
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
