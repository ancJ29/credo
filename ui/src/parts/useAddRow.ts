import type { Language } from '@credo/shared';
import { useState } from 'react';
import { plainNumberOf, quantityOf } from '../number';
import { joined, type Lines, quantityRow, rowInHand } from './orderFormState';

/** What the row that adds a product holds: the chosen product, the product box's text while none is chosen, and the quantity as typed. */
export type AddRow = { productId: string; productText: string; quantityText: string };

const EMPTY: AddRow = { productId: '', productText: '', quantityText: '' };

/** The row that adds a product to an order, the new order's, the draft's and the correction's alike: its texts, what is
 * read from them, and the quantity box written anew and judged as it is left. */
export function useAddRow(phone: boolean, language: Language, start: AddRow = EMPTY) {
  const [productId, setProductId] = useState(start.productId);
  /** What the product's box holds as text while no product is chosen: a name typed and never chosen is refused, not dropped at the save. */
  const [productText, setProductText] = useState(start.productText);
  /** What the quantity box holds, as typed: nothing until a quantity is typed, which counts as one. */
  const [quantityText, setQuantityText] = useState(start.quantityText);
  // a quantity taken up again was left already: a wrong one says so as the form opens
  const [left, setLeft] = useState(start.quantityText !== '');
  const typed = quantityOf(quantityText, language);
  const row = quantityRow(phone, productId, typed, language);
  const held = rowInHand(productId, productText, row.counted);
  /** The row filled from another place (a kept edit, the order as it opens). */
  const set = (next: AddRow = EMPTY) => {
    setProductId(next.productId);
    setProductText(next.productText);
    setQuantityText(next.quantityText);
    setLeft(next.quantityText !== '');
  };
  return {
    productId,
    setProductId,
    productText,
    setProductText,
    quantityText,
    setQuantityText,
    typed,
    hidden: row.hidden,
    ...held,
    /** A wrong quantity is said once the box is left, never at the first key. */
    saysBad: held.badQuantity && left,
    enter: () => setLeft(false),
    /** The box is left: its text is written anew the way it was understood ("2.5" is "2,5"), without a thousands mark. */
    leave: () => {
      setLeft(true);
      if (typed.kind === 'quantity') setQuantityText(plainNumberOf(typed.value, language));
    },
    set,
    clear: () => set(),
    /** `lines` with the row in hand taken in. */
    into: (lines: Lines) => joined(lines, productId, held.quantity),
  };
}
