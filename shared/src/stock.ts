import { z } from 'zod';
import { filedIdSchema, idSchema } from './ids';
import { closerSchema } from './reconciliations';
import { type RecordKind, schemaVersionSchema, storedRecordOf } from './schema-forms';
import { storedOf } from './stored';
import { recordDocOf, storedListOf } from './wire';

/** The forms a product's stock figures have had (`schema-forms.ts`, `kinds.ts`). */
export const STOCK_KIND: RecordKind = {
  forms: [{ version: '20261216-1820-5c3e', migrate: null }],
};
/** The forms a change of the figures has had. */
export const STOCK_MOVE_KIND: RecordKind = {
  forms: [{ version: '20261216-1821-a94d', migrate: null }],
};

/** The most a figure holds, in thousandths: a billion units. A figure below zero is shown as it is
 * (a shortage refuses nothing), so the bound is on both sides. */
export const STOCK_MAX = 10 ** 12;
/** The most items one change names: an order's lines (50) with room. */
const ITEMS_MAX = 200;
/** How many days back a product's page reads its changes. */
export const STOCK_DAYS = 30;

const figureSchema = z.number().int().min(-STOCK_MAX).max(STOCK_MAX);

/** A product's two figures, in thousandths as a line's quantity is: what stands in the warehouse (`hand`,
 * the goods set aside included) and what is set aside for orders (`held`). One short record a product
 * the company's orders or counts have named, in one list of the company, under the product's id. */
export const stockSchema = z.strictObject({
  id: idSchema,
  hand: figureSchema,
  held: figureSchema,
  schemaVersion: schemaVersionSchema.optional(),
});
export type Stock = z.infer<typeof stockSchema>;

/** What one record of a change names as its cause: an order (its id and number) or a count. */
export const stockCauseSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('order'),
    id: filedIdSchema('orders'),
    number: z.string().min(1).max(40),
  }),
  z.strictObject({ kind: z.literal('count') }),
]);
export type StockCause = z.infer<typeof stockCauseSchema>;

/** One item of a change: the product, the difference to each figure and the figures it left. */
export const stockItemSchema = z.strictObject({
  product: idSchema,
  hand: figureSchema,
  held: figureSchema,
  handNow: figureSchema,
  heldNow: figureSchema,
});
export type StockItem = z.infer<typeof stockItemSchema>;

/** A change of the figures, filed by the day it was made (`FILED.stockMoves`): its cause, who, when,
 * where the goods were (`from`) and are (`to`) as the company's table says it, none for a count, and
 * each item's difference with the figures it left. */
export const stockMoveSchema = z.strictObject({
  id: filedIdSchema('stockMoves'),
  cause: stockCauseSchema,
  by: closerSchema,
  at: z.number(),
  from: z.string().min(1).max(40).nullable(),
  to: z.string().min(1).max(40).nullable(),
  items: z.array(stockItemSchema).min(1).max(ITEMS_MAX),
  schemaVersion: schemaVersionSchema.optional(),
});
export type StockMove = z.infer<typeof stockMoveSchema>;

/** The two lists as they are stored, each whole (`storedListOf`). */
export const stockDocSchema = recordDocOf(storedRecordOf(STOCK_KIND, stockSchema));
export const storedStockSchema = storedOf(storedListOf(stockDocSchema));
export type StoredStock = z.infer<typeof storedStockSchema>;
export const stockMoveDocSchema = recordDocOf(storedRecordOf(STOCK_MOVE_KIND, stockMoveSchema));
export const storedStockMovesSchema = storedOf(storedListOf(stockMoveDocSchema));
export type StoredStockMoves = z.infer<typeof storedStockMovesSchema>;

/** One difference asked of a product's figures. */
export type StockChange = { product: string; hand: number; held: number };

/** What a list of changes does to the records: the records it leaves (only those a change names, in
 * the order they were first named; a product with none is made, from 0 and 0) and, for each change in
 * turn, the item it leaves with the figures after it. Two changes of one product fold in turn, so the
 * second reads what the first left. The one place figures are worked out, for the back end and the fake. */
export function stockAfter(
  records: readonly Pick<Stock, 'id' | 'hand' | 'held'>[],
  changes: readonly StockChange[],
): { stock: Stock[]; items: StockItem[] } {
  const now = new Map<string, { hand: number; held: number }>();
  const stand = (id: string) => {
    const kept = now.get(id) ?? records.find((one) => one.id === id) ?? { hand: 0, held: 0 };
    return { hand: kept.hand, held: kept.held };
  };
  const items = changes.map(({ product, hand, held }): StockItem => {
    const before = stand(product);
    const after = { hand: before.hand + hand, held: before.held + held };
    now.set(product, after);
    return { product, hand, held, handNow: after.hand, heldNow: after.held };
  });
  const stock = [...now].map(([id, { hand, held }]): Stock => ({ id, hand, held }));
  return { stock, items };
}

/** A product's own place in a list of changes: each item that names it, with the change it was in,
 * newest first. What a product's page reads, for the back end and the fake alike. */
export function movesOfProduct(moves: readonly StockMove[], product: string) {
  return moves
    .flatMap((move) =>
      move.items
        .filter((item) => item.product === product)
        .map((item) => ({
          id: move.id,
          cause: move.cause,
          by: move.by,
          at: move.at,
          from: move.from,
          to: move.to,
          hand: item.hand,
          held: item.held,
          handNow: item.handNow,
          heldNow: item.heldNow,
        })),
    )
    .sort((a, b) => b.at - a.at || b.id.localeCompare(a.id));
}

/** One line of a product's changes, as its page reads it. */
export const stockLineSchema = z.strictObject({
  id: filedIdSchema('stockMoves'),
  cause: stockCauseSchema,
  by: closerSchema,
  at: z.number(),
  from: z.string().nullable(),
  to: z.string().nullable(),
  hand: figureSchema,
  held: figureSchema,
  handNow: figureSchema,
  heldNow: figureSchema,
});
export type StockLine = z.infer<typeof stockLineSchema>;

/** A product's figures as a count answers a conflict with: whether its stock is kept (the tick), the two
 * figures (0 and 0 before any change) and the version a count is made over (`''` before any record). */
export const stockFiguresSchema = z.strictObject({
  id: idSchema,
  kept: z.boolean(),
  version: z.string(),
  hand: figureSchema,
  held: figureSchema,
});
export type StockFigures = z.infer<typeof stockFiguresSchema>;

/** A product's stock as its page reads it: the figures and its changes of the last `STOCK_DAYS`. */
export const stockReplySchema = stockFiguresSchema.extend({ moves: z.array(stockLineSchema) });
export type StockReply = z.infer<typeof stockReplySchema>;

/** A count: what was found on the shelf, in thousandths from 0, over the version the page read. */
export const countRequestSchema = z.strictObject({
  counted: z.number().int().min(0).max(STOCK_MAX),
  version: z.string(),
});
export type CountRequest = z.infer<typeof countRequestSchema>;

/** Why a count is refused for a product whose stock is not kept. */
export const STOCK_NOT_KEPT = 'stock-not-kept';
