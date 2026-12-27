import { z } from 'zod';
import { QUANTITY_MAX } from './numberText';

// A leaf of its own: an order's line and its picks (`picks.ts`) both read the one bound as they load.

/** A quantity in thousandths: 2,5 is 2500. A number finer than a thousandth is no quantity. */
export const thousandthsOf = (quantity: number) => Math.round(quantity * 1000);
/** Whether a number is whole in thousandths. */
export const wholeThousandths = (quantity: number) =>
  Math.abs(quantity * 1000 - thousandthsOf(quantity)) < 1e-6;

/** A quantity: from a thousandth (a kilo of a tonne) to `QUANTITY_MAX`, whole in thousandths. */
export const quantitySchema = z
  .number()
  .min(0.001)
  .max(QUANTITY_MAX)
  .refine(wholeThousandths, 'at most three figures after the comma');

/** Two quantities added in thousandths, so that 0,1 and 0,2 are 0,3. */
export const addQuantities = (a: number, b: number) => (thousandthsOf(a) + thousandthsOf(b)) / 1000;
