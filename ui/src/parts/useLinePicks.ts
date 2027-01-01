import type { CustomField, Language, OrderDoc, PickCell, Product } from '@credo/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { figuresOf, type Grid, namedIn, pickGrid, readGrid, textsIn, textsOf } from '../pickGrid';
import type { OpenGrid } from '../typedOrders';
import type { Lines } from './orderFormState';

/**
 * The tables of an order's form: every line of a product with something to choose is a card whose figures are the
 * line's as they are typed. One card is open at a time, beside any that holds a wrong figure. A line with no figure
 * holds the quantity 0, which no save sends.
 */

type Line = Lines[number];

/** What the boxes of one card hold, and the line they made: a line changed from outside drops them. */
type Entry = { texts: Record<string, string>; made: string; plain: number };

const madeOf = (line: Line | undefined) => JSON.stringify(line?.cells ?? null);

type Source = {
  products: readonly Product[];
  /** The products' own fields. */
  fields: readonly CustomField[];
  /** The order the form was drawn from, whose lines keep their words. */
  drawn: OrderDoc | null;
  language: Language;
};

/** A line's table, `added` the values typed for this order alone; none where nothing is to choose. */
function tableOf(
  { products, fields, drawn, language }: Source,
  productId: string,
  line: Line | undefined,
  texts: Record<string, string> = {},
  added: Record<string, string[]> = {},
): Grid | null {
  const product = products.find((one) => one.id === productId);
  if (!product) return null;
  const held = drawn?.record.lines.find((one) => one.productId === productId)?.picks;
  const cells = line?.cells;
  // a line with no figure was a card: it stays one, though its figures were all that was left to choose
  if (line?.quantity !== 0 && !pickGrid(product.extra, fields, language, held, cells)) return null;
  const base = pickGrid(product.extra, fields, language, held, cells, true);
  if (!base) return null;
  const named = namedIn(base.keys, texts);
  const extra = Object.fromEntries(
    base.keys.map((key) => [key, [...(added[key] ?? []), ...(named[key] ?? [])]]),
  );
  return pickGrid(product.extra, fields, language, held, cells, true, extra);
}

/** Whether a product has something to choose, so that its line may hold no figure yet. */
export const takesPicks = (
  productId: string,
  products: readonly Product[],
  fields: readonly CustomField[],
) => {
  const product = products.find((one) => one.id === productId);
  // the language names the boxes alone
  return product !== undefined && pickGrid(product.extra, fields, 'vi') !== null;
};

/** The line its boxes make: their cells and sum, else the quantity it had with nothing chosen, else none. */
const lineFrom = (
  read: ReturnType<typeof readGrid>,
  productId: string,
  plain: number,
): Line & { cells?: PickCell[] } =>
  read.cells.length > 0
    ? { productId, quantity: read.sum, cells: read.cells }
    : { productId, quantity: read.bad.length === 0 ? plain : 0 };

const placed = (lines: Lines, line: Line): Lines =>
  lines.some((one) => one.productId === line.productId)
    ? lines.map((one) => (one.productId === line.productId ? line : one))
    : [...lines, line];

const boxIds = (grid: Grid) =>
  new Set(grid.blocks.flatMap((block) => block.boxes.map((b) => b.id)));

/** Whether every box a text is typed in is one the table has: a product that gained a field names its boxes anew. */
const fits = (grid: Grid, texts: Record<string, string>) => {
  const ids = boxIds(grid);
  return Object.entries(texts).every(([id, text]) => text === '' || ids.has(id));
};

const sameFigures = (grid: Grid, one: readonly PickCell[], other: readonly PickCell[]) => {
  const sorted = (cells: readonly PickCell[]) =>
    JSON.stringify(Object.entries(figuresOf(grid, cells)).sort());
  return sorted(one) === sorted(other);
};

/** A form as kept on the device, over what it starts from. The kept lines hold every good figure typed, so the kept
 * texts stand only where they say what the line says (a wrong figure comes back with them): where they say other than
 * the line does, a newer figure of somebody else's or a table that names its boxes anew, the boxes show the line's.
 * A form kept with a table open in a window, whose product is no line yet, gets its line. */
export function adopted(lines: Lines, grid: OpenGrid | undefined, source: Source) {
  if (!grid) return { lines, grid };
  const line = lines.find((one) => one.productId === grid.productId);
  const table = tableOf(source, grid.productId, line, grid.texts);
  if (!table) return { lines, grid };
  const product = source.products.find((one) => one.id === grid.productId)!;
  const held = source.drawn?.record.lines.find((one) => one.productId === product.id)?.picks;
  // the window's boxes, named by the asked fields alone
  const asked = pickGrid(product.extra, source.fields, source.language, held, line?.cells)!;
  const texts = fits(table, grid.texts)
    ? grid.texts
    : fits(asked, grid.texts)
      ? textsIn(asked, table, grid.texts)
      : null;
  const read = texts && readGrid(table, texts, source.language);
  if (texts && read && (!line || sameFigures(table, read.cells, line.cells ?? []))) {
    // a line of the saved order that the kept form lacks was taken off meanwhile: it stays off
    if (!line && source.drawn?.record.lines.some((one) => one.productId === product.id)) {
      return { lines, grid: undefined };
    }
    const plain = line && !line.cells ? line.quantity : 0;
    return {
      lines: placed(lines, lineFrom(read, product.id, plain)),
      grid: { productId: product.id, texts },
    };
  }
  return {
    lines,
    grid: { productId: product.id, texts: textsOf(table, line?.cells ?? [], source.language) },
  };
}

/** A card's table as drawn: the grid, its boxes' texts and whether one of them holds the save. */
export type Card = {
  grid: Grid;
  texts: Record<string, string>;
  wrong: boolean;
};

export function useLinePicks({
  products,
  fields,
  drawn,
  lines,
  setLines,
  initial,
}: Omit<Source, 'language'> & {
  lines: Lines;
  setLines: (lines: Lines) => void;
  /** The table last typed in, taken up again. */
  initial?: OpenGrid | undefined;
}) {
  const { i18n } = useTranslation();
  const language = i18n.language as Language;
  const source = { products, fields, drawn, language };
  const lineOf = (productId: string) => lines.find((line) => line.productId === productId);
  const [openId, setOpenId] = useState(initial?.productId);
  const [last, setLast] = useState(initial?.productId);
  const [typed, setTyped] = useState<Record<string, Entry>>(() => {
    const line = initial && lineOf(initial.productId);
    return line ? { [line.productId]: { texts: initial.texts, made: madeOf(line), plain: 0 } } : {};
  });
  const [added, setAdded] = useState<Record<string, Record<string, string[]>>>({});
  const [asked, setAsked] = useState<{
    productId: string;
    key: string;
    value: string;
    ask: number;
  }>();
  const [dropped, setDropped] = useState<{ line: Line; at: number }[]>([]);

  /** A line's table and what its boxes hold, where that is still the line's: a line changed from outside, and a table
   * that names its boxes anew, drop the texts, and the boxes show the line's own figures. */
  const liveOf = (productId: string) => {
    const line = lineOf(productId);
    const table = (texts?: Record<string, string>) =>
      tableOf(source, productId, line, texts, added[productId]);
    const held = typed[productId];
    if (held && held.made === madeOf(line)) {
      const grid = table(held.texts);
      if (grid && fits(grid, held.texts)) return { line, grid, entry: held };
    }
    return { line, grid: table(), entry: undefined };
  };
  const card = (productId: string): Card | null => {
    const { line, grid, entry } = liveOf(productId);
    if (!grid) return null;
    const texts = entry?.texts ?? textsOf(grid, line?.cells ?? [], language);
    const read = readGrid(grid, texts, language);
    return { grid, texts, wrong: read.bad.length > 0 || read.tooMany || read.tooMuch };
  };
  const show = (productId: string) => setOpenId(productId);
  const wrong = lines.find((line) => card(line.productId)?.wrong)?.productId;
  const keptId = wrong ?? (last !== undefined && lineOf(last) ? last : undefined);
  const keptTexts = keptId === undefined ? undefined : liveOf(keptId).entry?.texts;
  return {
    card,
    /** Whether the product has something to choose, so that it is a card and no quantity is typed for it. */
    has: (productId: string) => tableOf(source, productId, lineOf(productId)) !== null,
    /** The one card, the one asked for, and one with a wrong figure are open. */
    isOpen: (productId: string, cards: number) =>
      cards === 1 || productId === openId || card(productId)?.wrong === true,
    show,
    /** The product's card, made where the order holds no line of it, with `quantity` and nothing chosen. */
    take: (productId: string, quantity: number) => {
      if (!lineOf(productId)) setLines([...lines, { productId, quantity }]);
      setDropped((was) => was.filter((one) => one.line.productId !== productId));
      show(productId);
    },
    type: (productId: string, texts: Record<string, string>) => {
      const line = lineOf(productId)!;
      const grid = card(productId)!.grid;
      const plain = liveOf(productId).entry?.plain ?? (line.cells ? 0 : line.quantity);
      const next = lineFrom(readGrid(grid, texts, language), productId, plain);
      setTyped((was) => ({ ...was, [productId]: { texts, made: madeOf(next), plain } }));
      setLines(placed(lines, next));
      setLast(productId);
      show(productId);
    },
    /** A value the product does not list, for this order alone: its first box takes the hand; one there already is
     * not added twice. */
    add: (productId: string, key: string, value: string) => {
      const grid = card(productId)!.grid;
      const same = (one: string) =>
        one.toLocaleLowerCase(language) === value.toLocaleLowerCase(language);
      const at = grid.keys.indexOf(key);
      // the name of one of the field's options, typed, is that option
      const option = fields
        .filter((field) => field.key === key)
        .flatMap((field) => field.options)
        .find((one) => same(one.label[language]));
      const named = option?.value ?? value;
      // the side of the table the field is: the first across, the last down
      const found =
        at === grid.keys.length - 1 && grid.keys.length > 1
          ? grid.blocks.find((block) => same(block.id) || same(block.name) || block.id === named)
              ?.id
          : grid.blocks[0].boxes.find(
              (box) => same(String(box.of[key])) || same(box.name) || box.of[key] === named,
            )?.of[key];
      const taken = found ?? named;
      if (found === undefined) {
        setAdded((was) => ({
          ...was,
          [productId]: { ...was[productId], [key]: [...(was[productId]?.[key] ?? []), named] },
        }));
      }
      setAsked((was) => ({ productId, key, value: taken, ask: (was?.ask ?? 0) + 1 }));
    },
    /** The box the last added value asks the hand for. */
    focusOf: (productId: string, grid: Grid) => {
      if (asked?.productId !== productId) return undefined;
      const box = grid.blocks
        .flatMap((block) => block.boxes)
        .find((one) => one.of[asked.key] === asked.value);
      // asked once: the card folded and opened again takes no hand by itself
      return box && { box: box.id, ask: asked.ask, done: () => setAsked(undefined) };
    },
    drop: (productId: string) => {
      const at = lines.findIndex((line) => line.productId === productId);
      setDropped((was) => [...was, { line: lines[at], at }]);
      setLines(lines.toSpliced(at, 1));
    },
    /** The products taken off that can be put back: none the order holds again. */
    dropped: dropped.filter((one) => !lineOf(one.line.productId)),
    undo: (productId: string) => {
      const found = dropped.find((one) => one.line.productId === productId)!;
      setDropped((was) => was.filter((one) => one !== found));
      setLines(lines.toSpliced(found.at, 0, found.line));
      show(productId);
    },
    /** A figure somewhere is wrong: nothing is saved. */
    blocked: wrong !== undefined,
    /** What is kept with the unsaved order: the table last typed in, or one with a wrong figure. */
    kept:
      keptId !== undefined && keptTexts && Object.values(keptTexts).some((text) => text !== '')
        ? { productId: keptId, texts: keptTexts }
        : undefined,
  };
}
export type LinePicks = ReturnType<typeof useLinePicks>;
