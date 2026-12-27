import { z } from 'zod';
import { type Language } from './config';
import { sameValue } from './equal';
import { type CustomField, OPTION_VALUE_MAX, PICKED_FIELDS_MAX } from './fields';
import { quantitySchema, thousandthsOf } from './quantity';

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

/** The head of a block whose cells name no value of the block's field. */
const NO_VALUE = '–';

/**
 * A line's picks as everybody reads them, one text a block: the last field makes the blocks ("Đen: M 10, L 20"), one
 * field alone is one block headed by its name. Where the whole line has one value of the first of two fields, it is
 * written the other way round ("FreeSize: Trắng 10, Đen 20"). A value and its figure never part.
 */
export function picksShown(picks: Picks, language: Language): string[] {
  const figure = new Intl.NumberFormat(language);
  const [box, block] = picks.fields;
  const name = (field: Picks['fields'][number], value: string) =>
    field.names?.[value]?.[language] ?? value;
  const item = (field: Picks['fields'][number], cell: PickCell) => {
    const value = cell.of[field.key];
    const quantity = figure.format(cell.quantity);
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
  const one = picks.cells[0].of[box.key];
  if (
    one !== undefined &&
    picks.cells.every((cell) => cell.of[box.key] === one && cell.of[block.key] !== undefined)
  ) {
    return [
      text(
        name(box, one),
        picks.cells.map((cell) => item(block, cell)),
      ),
    ];
  }
  const blocks = Map.groupBy(picks.cells, (cell) => cell.of[block.key]);
  return [...blocks].map(([value, cells]) =>
    text(
      value === undefined ? NO_VALUE : name(block, value),
      cells.map((cell) => item(box, cell)),
    ),
  );
}
