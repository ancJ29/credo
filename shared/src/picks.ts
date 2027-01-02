import { z } from 'zod';
import { type Language } from './config';
import { sameValue } from './equal';
import { type CustomField, OPTION_VALUE_MAX, PICKED_FIELDS_MAX } from './fields';
import { addQuantities, quantitySchema, thousandthsOf } from './quantity';

/** How a line's quantity is made up of the values of the product's own fields ticked "picked on orders": a size and a
 * colour, each combination with its figure. The line stays one product. */

/** The most combinations a line holds. */
export const PICK_CELLS_MAX = 100;

/** One combination and its figure: `{ of: { size: 'M', colour: 'Đen' }, quantity: 10 }`, by the fields' keys. */
export const pickCellSchema = z.strictObject({
  of: z.record(z.string(), z.string().min(1).max(OPTION_VALUE_MAX)).refine((of) => {
    const keys = Object.keys(of).length;
    return keys >= 1 && keys <= PICKED_FIELDS_MAX;
  }, 'one value of one or two fields'),
  quantity: quantitySchema,
});
export type PickCell = z.infer<typeof pickCellSchema>;

/** A combination as one text, whatever the order of its keys. */
const combinationOf = ({ of }: PickCell) => JSON.stringify(Object.entries(of).sort());

/** A line's cells as a request carries them: 1 to `PICK_CELLS_MAX`, each combination once, in the grid's order. */
export const pickCellsSchema = z
  .array(pickCellSchema)
  .min(1)
  .max(PICK_CELLS_MAX)
  .refine(
    (cells) => new Set(cells.map(combinationOf)).size === cells.length,
    'each combination once',
  );

const words = z.strictObject({
  vi: z.string(),
  en: z.string(),
}) satisfies z.ZodType<Record<Language, string>>;

/** A line's picks as stored: the fields' words as at the order (`names` for a choice's options), and the cells. */
export const picksSchema = z.strictObject({
  fields: z
    .array(
      z.strictObject({
        key: z.string(),
        label: words,
        names: z.record(z.string(), words).optional(),
      }),
    )
    .min(1)
    .max(PICKED_FIELDS_MAX),
  cells: pickCellsSchema,
});
export type Picks = z.infer<typeof picksSchema>;

/** Whether the cells add up to the quantity, in thousandths; no cells always do. */
export const cellsAddUp = (cells: readonly PickCell[] | undefined, quantity: number) =>
  cells === undefined ||
  cells.reduce((sum, cell) => sum + thousandthsOf(cell.quantity), 0) === thousandthsOf(quantity);

/** Whether two lines' cells are the same: in the grid's order, whatever the order of their keys. */
export const sameCells = (a: readonly PickCell[] | undefined, b: readonly PickCell[] | undefined) =>
  sameValue(a, b);

/** The figures of cells in thousandths, by combination. */
function byCombination(cells: readonly PickCell[]) {
  const figures = new Map<string, number>();
  for (const cell of cells) {
    const key = combinationOf(cell);
    figures.set(key, (figures.get(key) ?? 0) + thousandthsOf(cell.quantity));
  }
  return figures;
}

/** A line's cells less those taken: what is left of each combination, one used up left out, in the line's order. */
export function cellsLess(cells: readonly PickCell[], taken: readonly PickCell[]): PickCell[] {
  const used = byCombination(taken);
  return cells.flatMap((cell) => {
    const left = thousandthsOf(cell.quantity) - (used.get(combinationOf(cell)) ?? 0);
    return left > 0 ? [{ of: cell.of, quantity: left / 1000 }] : [];
  });
}

/** The cells asked, taken from these and in their order; null where one is not among them or passes what is there. */
export function cellsWithin(
  cells: readonly PickCell[],
  asked: readonly PickCell[],
): PickCell[] | null {
  const wanted = byCombination(asked);
  const found = cells.flatMap((cell) => {
    const figure = wanted.get(combinationOf(cell));
    return figure !== undefined && figure <= thousandthsOf(cell.quantity)
      ? [{ of: cell.of, quantity: figure / 1000 }]
      : [];
  });
  return found.length === wanted.size ? found : null;
}

/**
 * The stored form of a line's cells, with the words from the products' fields (`fields`, all of them) or from what
 * that line already holds (`held`): a field or a value the line held keeps its words, a new one takes today's.
 * None where a key is neither ticked now nor held, or the cells name more than two fields. Whether the product
 * still has a value is not asked.
 */
export function picksOf(
  cells: readonly PickCell[],
  fields: readonly CustomField[],
  held?: Picks,
): Picks | undefined {
  const keys = [...new Set(cells.flatMap((cell) => Object.keys(cell.of)))];
  if (keys.length > PICKED_FIELDS_MAX) return undefined;
  const found = keys.map((key) => ({
    key,
    now: fields.find((field) => field.key === key),
    was: held?.fields.find((field) => field.key === key),
  }));
  if (found.some(({ now, was }) => !was && now?.pickedOnOrder !== true)) return undefined;
  // The order of the fields says which makes the blocks (the last): the line's own where it held them all, else today's.
  const places = found.every(({ was }) => was)
    ? held!.fields.map((field) => field.key)
    : fields.map((field) => field.key);
  found.sort((a, b) => places.indexOf(a.key) - places.indexOf(b.key));
  return {
    fields: found.map(({ key, now, was }) => {
      const heldValues = new Set(held?.cells.map((cell) => cell.of[key]));
      const names = [...new Set(cells.flatMap((cell) => cell.of[key] ?? []))].flatMap((value) => {
        const name = heldValues.has(value)
          ? was?.names?.[value]
          : now?.options.find((option) => option.value === value)?.label;
        return name ? [[value, name] as const] : [];
      });
      return {
        key,
        // one of the two is there: the check above
        label: (was ?? now!).label,
        ...(names.length > 0 ? { names: Object.fromEntries(names) } : {}),
      };
    }),
    cells: [...cells],
  };
}

/** How a line's figures read in a language. */
export function figureIn(language: Language) {
  const format = new Intl.NumberFormat(language);
  return (quantity: number) => format.format(quantity);
}

/** The head of a block whose cells name no value of the block's field. */
const NO_VALUE = '–';

/**
 * A line's picks as everybody reads them, one text a block: the last field makes the blocks ("Đen: M 10, L 20"), one
 * field alone is one block headed by its name. Where the whole line has one value of the first of two fields, it is
 * written the other way round ("FreeSize: Trắng 10, Đen 20"). A value and its figure never part. The blocks stand in
 * the order `line` first names them: what is left of a line is given the line's own cells, so it reads as the line does.
 */
export function picksShown(
  picks: Picks,
  language: Language,
  line: readonly PickCell[] = picks.cells,
): string[] {
  const figure = figureIn(language);
  const [box, block] = picks.fields;
  const name = (field: Picks['fields'][number], value: string) =>
    field.names?.[value]?.[language] ?? value;
  const item = (field: Picks['fields'][number], cell: PickCell) => {
    const value = cell.of[field.key];
    const quantity = figure(cell.quantity);
    return value === undefined ? quantity : `${name(field, value)}\u00a0${quantity}`;
  };
  const text = (head: string, items: string[]) => `${head}: ${items.join(', ')}`;
  if (!block) {
    return [
      text(
        box.label[language],
        picks.cells.map((cell) => item(box, cell)),
      ),
    ];
  }
  const order = line.map((cell) => cell.of[block.key]);
  const cells = picks.cells.toSorted(
    (a, b) => order.indexOf(a.of[block.key]) - order.indexOf(b.of[block.key]),
  );
  const one = cells[0].of[box.key];
  // turned round only where the one value of the first field stands in two blocks or more: one box alone reads as ever
  if (
    one !== undefined &&
    cells.length > 1 &&
    cells.every((cell) => cell.of[box.key] === one && cell.of[block.key] !== undefined)
  ) {
    return [
      text(
        name(box, one),
        cells.map((cell) => item(block, cell)),
      ),
    ];
  }
  const blocks = Map.groupBy(cells, (cell) => cell.of[block.key]);
  return [...blocks].map(([value, cells]) =>
    text(
      value === undefined ? NO_VALUE : name(block, value),
      cells.map((cell) => item(box, cell)),
    ),
  );
}

/** A line's picks as a table to read: the first field's values across, the last field's down. */
export type PicksTable = {
  columns: string[];
  /** A figure a column, none where the line holds no such combination, and the row's own total. */
  rows: {
    name: string;
    figures: (number | undefined)[];
    total: number;
    /** What is missing of each figure, where goods were counted short; the figures say what is there. */
    short?: (number | undefined)[];
  }[];
  /** Whether a row's total is said: not where it would say a figure twice (one column, or one field alone). */
  totalled: boolean;
};

/** The rows' orders of their values as one order: a value none held yet stands before the next one its row shares,
 * else at the end. */
function joinedOrder(rows: readonly (readonly (string | undefined)[])[]) {
  const joined: (string | undefined)[] = [];
  for (const row of rows) {
    let next: number | undefined;
    for (const value of row.toReversed()) {
      const held = joined.indexOf(value);
      if (held >= 0) next = held;
      else if (next === undefined) next = joined.push(value) - 1;
      else joined.splice(next, 0, value);
    }
  }
  return joined;
}

/**
 * A line's picks as a table, only with the values the line holds. The columns stand in the field's own options' order
 * where `fields` holds them (the products' fields), else in the rows' orders joined; a value that is no option stands
 * after the options. The rows stand as the line first names them. A cell that names no value of a field reads "–".
 * One field alone is one row, named by the field.
 */
export function picksTable(
  picks: Picks,
  language: Language,
  fields: readonly CustomField[] = [],
  short: readonly PickCell[] = [],
): PicksTable {
  const [box, block] = picks.fields;
  const name = (field: Picks['fields'][number], value: string | undefined) =>
    value === undefined ? NO_VALUE : (field.names?.[value]?.[language] ?? value);
  const blocks = Map.groupBy(picks.cells, (cell) => (block ? cell.of[block.key] : undefined));
  const joined = joinedOrder(
    [...blocks.values()].map((cells) => cells.map((cell) => cell.of[box.key])),
  );
  const options = fields.find((field) => field.key === box.key)?.options ?? [];
  const place = (value: string | undefined) => {
    const at = options.findIndex((option) => option.value === value);
    return at < 0 ? options.length : at;
  };
  const values = joined.toSorted((a, b) => place(a) - place(b));
  return {
    columns: values.map((value) => name(box, value)),
    rows: [...blocks].map(([value, cells]) => {
      const figures = byValue(cells, box.key);
      const missing = byValue(
        short.filter((cell) => (block ? cell.of[block.key] : undefined) === value),
        box.key,
      );
      const row = {
        name: block ? name(block, value) : box.label[language],
        figures: values.map((column) => figures.get(column)),
        total: cells.reduce((sum, cell) => addQuantities(sum, cell.quantity), 0),
      };
      if (missing.size === 0) return row;
      return {
        ...row,
        figures: values.map((column) => {
          const figure = figures.get(column);
          return figure === undefined
            ? undefined
            : addQuantities(figure, -(missing.get(column) ?? 0));
        }),
        total: addQuantities(row.total, -[...missing.values()].reduce(addQuantities, 0)),
        short: values.map((column) => missing.get(column)),
      };
    }),
    totalled: block !== undefined && values.length > 1,
  };
}

/** A row's figures by the value of one field; a value met twice is added up. */
function byValue(cells: readonly PickCell[], key: string) {
  const figures = new Map<string | undefined, number>();
  for (const { of, quantity } of cells) {
    figures.set(of[key], addQuantities(figures.get(of[key]) ?? 0, quantity));
  }
  return figures;
}
