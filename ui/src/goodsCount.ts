import {
  addQuantities,
  type AskedLine,
  type Language,
  type OrderLine,
  sameValue,
  thousandthsOf,
} from '@credo/shared';
import { cellOf, plainNumberOf } from './number';
import { type Grid, pickGrid } from './pickGrid';

/** What the count's window asks of each line and what its boxes make: pure, so the window draws and this decides.
 * Each box opens at what is ordered (or left), and a figure lowered says what is missing. */

/** One line to count: its grid of boxes (one box for a line with no sizes), what each box holds at the most (what is
 * ordered of it) and the texts it opens with. */
export type CountLine = {
  line: OrderLine;
  grid: Grid;
  most: Record<string, number>;
  opening: Record<string, string>;
};

/** What is typed of an order's count and which of its products are counted, by product. */
export type Counting = {
  ticks: Record<string, boolean>;
  texts: Record<string, Record<string, string>>;
};

/** The one box of a line with no sizes, headed by its unit. */
const oneBox = (line: OrderLine, row: string): Grid => ({
  names: [],
  keys: [],
  fixed: {},
  blocks: [{ id: '', name: row, boxes: [{ id: '[]', name: line.unit, of: {} }] }],
});

const cellIn = (grid: Grid, of: Record<string, string>) =>
  grid.blocks.flatMap((block) => block.boxes).find((box) => sameValue({ ...grid.fixed, ...box.of }, of))!;

/** The lines of what is left to deliver as the window draws them; `missing` is a shortage already stored, which the
 * boxes then open less. `row` heads the one box of a line with no sizes. */
export function countLines(
  rest: readonly OrderLine[],
  missing: readonly AskedLine[],
  language: Language,
  row: string,
): CountLine[] {
  return rest.map((line) => {
    const short = missing.find((one) => one.productId === line.productId);
    const { picks } = line;
    const grid = picks
      ? pickGrid({}, [], language, picks, picks.cells, true)!
      : oneBox(line, row);
    const held = picks
      ? picks.cells.map((cell) => ({
          id: cellIn(grid, cell.of).id,
          most: cell.quantity,
          missing: short?.cells?.find((one) => sameValue(one.of, cell.of))?.quantity ?? 0,
        }))
      : [{ id: '[]', most: line.quantity, missing: short?.quantity ?? 0 }];
    return {
      line,
      grid,
      most: Object.fromEntries(held.map((one) => [one.id, one.most])),
      opening: Object.fromEntries(
        held.map((one) => [
          one.id,
          plainNumberOf(addQuantities(one.most, -one.missing), language),
        ]),
      ),
    };
  });
}

/** One line's texts as a person left them, over those it opened with. */
export const textsIn = (counting: Counting, of: CountLine) =>
  counting.texts[of.line.productId] ?? of.opening;

/** What a line's texts say: the shortage of it (none where all is there), whether a box is no quantity or holds more
 * than is ordered, and the boxes that are short, by id. An empty box holds nothing. */
export function shortIn(of: CountLine, texts: Record<string, string>, language: string) {
  let bad = false;
  const short: string[] = [];
  const figures: Record<string, number> = {};
  for (const id of of.grid.blocks.flatMap((block) => block.boxes.map((box) => box.id))) {
    const most = of.most[id] ?? 0;
    const typed = cellOf(texts[id] ?? '', language);
    const figure = typed.kind === 'quantity' ? typed.value : 0;
    if (typed.kind === 'bad' || thousandthsOf(figure) > thousandthsOf(most)) bad = true;
    figures[id] = Math.max(0, addQuantities(most, -figure));
    if (figures[id] > 0) short.push(id);
  }
  const { line, grid } = of;
  const cells = line.picks?.cells.flatMap((cell) => {
    const quantity = figures[cellIn(grid, cell.of).id];
    return quantity > 0 ? [{ of: cell.of, quantity }] : [];
  });
  const quantity = cells
    ? cells.reduce((all, cell) => addQuantities(all, cell.quantity), 0)
    : figures['[]'];
  return {
    bad,
    boxes: short,
    short:
      quantity > 0
        ? { productId: line.productId, quantity, ...(cells ? { cells } : {}) }
        : undefined,
  };
}

/** The count with one line's texts changed: a figure lowered counts its product by itself, and it stays counted. */
export function typed(
  counting: Counting,
  of: CountLine,
  texts: Record<string, string>,
  language: string,
): Counting {
  const id = of.line.productId;
  return {
    texts: { ...counting.texts, [id]: texts },
    ticks: shortIn(of, texts, language).short
      ? { ...counting.ticks, [id]: true }
      : counting.ticks,
  };
}

/** What the whole count says: the shortage to send, the quantities that are there and missing by unit, the products
 * still to count and whether any box is wrong. */
export function countOf(lines: readonly CountLine[], counting: Counting, language: string) {
  const read = lines.map((of) => ({ of, ...shortIn(of, textsIn(counting, of), language) }));
  const missing = read.flatMap(({ of, short }) =>
    short ? [{ unit: of.line.unit, quantity: short.quantity }] : [],
  );
  return {
    short: read.flatMap(({ short }) => (short ? [short] : [])),
    missing,
    all: lines.map(({ line }) => ({ unit: line.unit, quantity: line.quantity })),
    left: lines.filter(({ line }) => !counting.ticks[line.productId]),
    bad: read.some(({ bad }) => bad),
  };
}

/** What is typed of each order's count, kept until the app is reloaded or the order's goods change. */
const kept = new Map<string, { goods: string; counting: Counting }>();

/** The count of an order as it was left, else `fresh`: one made over other goods is gone. */
export function keptCount(id: string, goods: string, fresh: Counting): Counting {
  const found = kept.get(id);
  return found?.goods === goods ? found.counting : fresh;
}

export const keepCount = (id: string, goods: string, counting: Counting) =>
  void kept.set(id, { goods, counting });

export const dropCount = (id: string) => void kept.delete(id);
