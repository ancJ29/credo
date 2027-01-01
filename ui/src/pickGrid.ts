import {
  addQuantities,
  type CustomField,
  type Language,
  PICK_CELLS_MAX,
  type PickCell,
  type Picks,
  QUANTITY_MAX,
} from '@credo/shared';
import { cellOf, plainNumberOf, quantityOf } from './number';

/** The grid a line's quantity is picked in (a size and a colour, each combination with its figure): what it asks and
 * what its boxes' texts make. Pure, so the window draws and this decides. Nothing here reads a field's key. */

/** One box: its combination of the asked fields' values. `id` names it whatever the language, and keys its text. */
type GridBox = { id: string; name: string; of: Record<string, string> };

export type GridBlock = { id: string; name: string; boxes: GridBox[] };

export type Grid = {
  /** The asked fields' names, the first letter small, in the settings' order. */
  names: string[];
  /** The asked fields' keys: the last makes the blocks, where there are two. */
  keys: string[];
  blocks: GridBlock[];
  /** A field with one value: taken without asking, kept in every cell. */
  fixed: Record<string, string>;
};

/** The head of a block, or of a box, for cells that name no value of its field. */
const NO_VALUE = '–';

const idOf = (of: Record<string, string>, keys: readonly string[]) =>
  JSON.stringify(keys.map((key) => of[key] ?? null));

/**
 * The grid of a product's line, from the product's own values (`extra`), the products' own fields, the picks the saved
 * line holds (`held`) and the cells the form holds: the values the product has and the ones the line holds that it
 * lost. None where nothing is to choose. Its fields are the ones ticked now and the ones the line holds. With `every`
 * each field that has a value is asked (a give, where a colour with one value left is still shown, and an order's
 * table, whose boxes keep their names as a value is added). `added` are the values typed for this order alone.
 */
export function pickGrid(
  extra: Record<string, unknown>,
  fields: readonly CustomField[],
  language: Language,
  held?: Picks,
  cells: readonly PickCell[] = [],
  every = false,
  added: Record<string, readonly string[]> = {},
): Grid | null {
  const heldKeys = held?.fields.map((field) => field.key) ?? [];
  const ticked = fields.filter((field) => field.pickedOnOrder).map((field) => field.key);
  let keys = [...new Set([...heldKeys, ...ticked])];
  // a grid has two sides: a line that holds other fields than the ticked ones keeps its own
  if (keys.length > 2) keys = heldKeys;
  else if (!keys.every((key) => heldKeys.includes(key))) {
    // the settings' order, as the server writes the words
    const order = fields.map((field) => field.key);
    keys.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  } else keys = heldKeys;

  const found = keys.map((key) => {
    const field = fields.find((one) => one.key === key);
    const was = held?.fields.find((one) => one.key === key);
    const own = Array.isArray(extra[key])
      ? (extra[key] as unknown[]).filter((value) => typeof value === 'string')
      : [];
    const inHeld = held?.cells.flatMap((cell) => cell.of[key] ?? []) ?? [];
    const inCells = cells.flatMap((cell) => cell.of[key] ?? []);
    let values = [...new Set([...own, ...inHeld, ...(added[key] ?? []), ...inCells])];
    const options = field?.options.map((option) => option.value) ?? [];
    if (options.length > 0) {
      const at = (value: string) => {
        const place = options.indexOf(value);
        return place === -1 ? options.length : place;
      };
      values = values.sort((a, b) => at(a) - at(b));
    }
    // a key is one the line holds or one ticked: one of the two is there
    const label = (was ?? field)!.label[language];
    const name = (value: string) =>
      (inHeld.includes(value)
        ? was?.names?.[value]?.[language]
        : field?.options.find((option) => option.value === value)?.label[language]) ?? value;
    return { key, label, values, name };
  });
  const present = found.filter((one) => one.values.length > 0);
  let asked = present.filter((one) => every || one.values.length > 1);
  // a line already picked is changed in the grid, though one value alone is left of each field
  if (asked.length === 0)
    asked = present.filter((one) => cells.some((cell) => cell.of[one.key] !== undefined));
  if (asked.length === 0) return null;
  const fixed = Object.fromEntries(
    present.filter((one) => !asked.includes(one)).map((one) => [one.key, one.values[0]]),
  );
  const askedKeys = asked.map((one) => one.key);
  /** A field's values as the grid's rows or columns, with the one for cells that name none. */
  const sides = (one: (typeof asked)[number]) => [
    ...one.values,
    ...(cells.some((cell) => cell.of[one.key] === undefined) ? [undefined] : []),
  ];
  const [box, block] = asked as [(typeof asked)[number], (typeof asked)[number] | undefined];
  const blocks = (block ? sides(block) : [undefined]).map((inBlock) => {
    const blockName = !block ? box.label : inBlock === undefined ? NO_VALUE : block.name(inBlock);
    return {
      id: inBlock ?? '',
      name: blockName,
      boxes: sides(box).map((inBox) => {
        const of = {
          ...(inBox === undefined ? {} : { [box.key]: inBox }),
          ...(block && inBlock !== undefined ? { [block.key]: inBlock } : {}),
        };
        return {
          id: idOf(of, askedKeys),
          name: inBox === undefined ? NO_VALUE : box.name(inBox),
          of,
        };
      }),
    };
  });
  return {
    names: asked.map((one) => one.label.charAt(0).toLocaleLowerCase(language) + one.label.slice(1)),
    keys: askedKeys,
    blocks,
    fixed,
  };
}

/** The texts of one grid's boxes under another's of the same line: each on the box that names all it names. */
export function textsIn(from: Grid, to: Grid, texts: Record<string, string>) {
  const boxes = to.blocks.flatMap((block) => block.boxes);
  return Object.fromEntries(
    from.blocks
      .flatMap((block) => block.boxes)
      .flatMap((box) => {
        const found = texts[box.id] ? boxes.find((one) => holds(one.of, box.of)) : undefined;
        return found ? [[found.id, texts[box.id]]] : [];
      }),
  );
}
const holds = (of: Record<string, string>, part: Record<string, string>) =>
  Object.entries(part).every(([key, value]) => of[key] === value);

/** The values the typed boxes' names hold, by field: a value typed for the order alone comes back with its figure. */
export function namedIn(keys: readonly string[], texts: Record<string, string>) {
  const found: Record<string, string[]> = {};
  for (const [id, text] of Object.entries(texts)) {
    if (!text) continue;
    const values = JSON.parse(id) as (string | null)[];
    // a name of another shape names other fields
    if (values.length !== keys.length) continue;
    values.forEach((value, at) => {
      if (value !== null) (found[keys[at]] ??= []).push(value);
    });
  }
  return found;
}

/** The figure of each box for a line's cells, by the box's id. */
export function figuresOf(grid: Grid, cells: readonly PickCell[]): Record<string, number> {
  const sums = new Map<string, number>();
  for (const cell of cells) {
    const id = idOf(cell.of, grid.keys);
    sums.set(id, addQuantities(sums.get(id) ?? 0, cell.quantity));
  }
  return Object.fromEntries(sums);
}

/** The boxes' texts for a line's cells, written the way the language writes a number. */
export function textsOf(
  grid: Grid,
  cells: readonly PickCell[],
  language: string,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(figuresOf(grid, cells)).map(([id, sum]) => [id, plainNumberOf(sum, language)]),
  );
}

/** Texts typed in one language, written the way another writes them; one that is no quantity stays as typed. */
export const rewritten = (texts: Record<string, string>, from: string, to: string) =>
  Object.fromEntries(
    Object.entries(texts).map(([id, text]) => {
      const typed = quantityOf(text, from);
      return [id, typed.kind === 'quantity' ? plainNumberOf(typed.value, to) : text];
    }),
  );

/**
 * What the boxes make: the cells in the grid's order and their sum, the boxes whose text is no quantity, and whether
 * the line may take them (a figure somewhere, no wrong box, no more than a line holds). With `most` (a give: what is
 * left in each box) a box over it is wrong too, and every box may be empty.
 */
export function readGrid(
  grid: Grid,
  texts: Record<string, string>,
  language: string,
  most?: Record<string, number>,
) {
  const cells: PickCell[] = [];
  const bad: string[] = [];
  const over: string[] = [];
  let sum = 0;
  for (const box of grid.blocks.flatMap((block) => block.boxes)) {
    const typed = cellOf(texts[box.id] ?? '', language);
    if (typed.kind === 'bad') bad.push(box.id);
    if (typed.kind !== 'quantity') continue;
    if (most && typed.value > (most[box.id] ?? 0)) over.push(box.id);
    cells.push({ of: { ...grid.fixed, ...box.of }, quantity: typed.value });
    sum = addQuantities(sum, typed.value);
  }
  const tooMany = cells.length > PICK_CELLS_MAX;
  const tooMuch = sum > QUANTITY_MAX;
  return {
    cells,
    sum,
    bad,
    over,
    tooMany,
    tooMuch,
    ready:
      (cells.length > 0 || most !== undefined) &&
      bad.length === 0 &&
      over.length === 0 &&
      !tooMany &&
      !tooMuch,
  };
}
