import type { CustomField, Language, OrderDoc, PickCell, Product } from '@credo/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type Grid, pickGrid, textsOf } from '../pickGrid';
import type { OpenGrid } from '../typedOrders';
import { joined, type Lines } from './orderFormState';

/** The add row's product and how "Hủy" and "Xong" empty it. */
type AddRow = { productId: string; clear: () => void };

/**
 * The product being picked in an order's form: whether its grid is open, the boxes' texts (kept by the form), and what
 * "Xong" and "Hủy" do with them. A product with nothing to choose never opens it.
 */
export function usePicking({
  products,
  fields,
  drawn,
  lines,
  setLines,
  addRow,
  initial,
}: {
  products: readonly Product[];
  /** The products' own fields. */
  fields: readonly CustomField[];
  /** The order the form was drawn from, whose lines keep their words. */
  drawn: OrderDoc | null;
  lines: Lines;
  setLines: (lines: Lines) => void;
  addRow: AddRow;
  /** A grid left open, taken up again. */
  initial?: OpenGrid | undefined;
}) {
  const { i18n } = useTranslation();
  const language = i18n.language as Language;
  const [state, setState] = useState<OpenGrid | null>(initial ?? null);
  const lineOf = (productId: string) => lines.find((line) => line.productId === productId);
  const gridOf = (productId: string): Grid | null => {
    const product = products.find((one) => one.id === productId);
    if (!product) return null;
    const held = drawn?.record.lines.find((line) => line.productId === productId)?.picks;
    return pickGrid(product.extra, fields, language, held, lineOf(productId)?.cells);
  };
  const grid = state ? gridOf(state.productId) : null;
  const product = state ? products.find((one) => one.id === state.productId) : undefined;
  return {
    /** What is kept with the unsaved order: the grid while it is open. */
    kept: state ?? undefined,
    open:
      grid && product && state
        ? {
            grid,
            product,
            texts: state.texts,
            /** "Xong": the boxes' figures are the line's. */
            done: ({ cells, sum }: { cells: PickCell[]; sum: number }) => {
              setLines(joined(lines, state.productId, sum, cells));
              if (addRow.productId === state.productId) addRow.clear();
              setState(null);
            },
          }
        : null,
    adding: state !== null && lineOf(state.productId) === undefined,
    gridOf,
    /** Opens a product's grid with its line's figures; false where nothing is to choose. */
    start: (productId: string) => {
      const found = gridOf(productId);
      if (!found) return false;
      setState({ productId, texts: textsOf(found, lineOf(productId)?.cells ?? [], language) });
      return true;
    },
    type: (texts: Record<string, string>) => setState((was) => was && { ...was, texts }),
    /** "Hủy": what was typed in the grid is dropped; a picked product leaves the box that adds. */
    cancel: () => {
      if (state && addRow.productId === state.productId && lineOf(state.productId)?.cells) {
        addRow.clear();
      }
      setState(null);
    },
    /** A form filled anew, or closed. */
    set: (next: OpenGrid | undefined) => setState(next ?? null),
  };
}
export type Picking = ReturnType<typeof usePicking>;
