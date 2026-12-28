import { z } from 'zod';
import type { FlowRecord } from './flow-config';
import type { GoodsChange } from './flow-goods';
import { filedIdSchema, idSchema, newFiledId } from './ids';
import { closerSchema } from './reconciliations';
import { type RecordKind, schemaVersionSchema, storedRecordOf } from './schema-forms';
import { storedOf } from './stored';
import { copyReplyOf, recordDocOf, storedListOf } from './wire';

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

/** What one order holds of a product now: the order's id and number and its part of `held`, never zero.
 * Kept on the product's record by `stockAfter`, so that "why is 12 held?" is read without a search. */
export const stockHoldSchema = z.strictObject({
  id: filedIdSchema('orders'),
  number: z.string().min(1).max(40),
  held: figureSchema,
});
export type StockHold = z.infer<typeof stockHoldSchema>;

/** A product's two figures, in thousandths as a line's quantity is: what stands in the warehouse (`hand`,
 * the goods set aside included) and what is set aside for orders (`held`). One short record a product
 * the company's orders or counts have named, in one list of the company, under the product's id. */
export const stockSchema = z.strictObject({
  id: idSchema,
  hand: figureSchema,
  held: figureSchema,
  holds: z.array(stockHoldSchema).optional(),
  schemaVersion: schemaVersionSchema.optional(),
});
export type Stock = z.infer<typeof stockSchema>;

/** What one record of a change names as its cause: an order (its id and number), a count or goods received. */
export const stockCauseSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('order'),
    id: filedIdSchema('orders'),
    number: z.string().min(1).max(40),
  }),
  z.strictObject({ kind: z.literal('count') }),
  z.strictObject({ kind: z.literal('received') }),
  z.strictObject({
    kind: z.literal('return'),
    id: filedIdSchema('orders'),
    number: z.string().min(1).max(40),
  }),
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
/** The figures as a copy a browser keeps: the list as it is stored, the same for everybody of the company. */
export const stockCopySchema = copyReplyOf(storedStockSchema);
export type StockCopy = z.infer<typeof stockCopySchema>;
export const stockMoveDocSchema = recordDocOf(storedRecordOf(STOCK_MOVE_KIND, stockMoveSchema));
export const storedStockMovesSchema = storedOf(storedListOf(stockMoveDocSchema));
export type StoredStockMoves = z.infer<typeof storedStockMovesSchema>;

/** One difference asked of a product's figures, with the order behind it where an order moved it. */
export type StockChange = {
  product: string;
  hand: number;
  held: number;
  order?: { id: string; number: string };
};

/** A record as `stockAfter` reads it: the figures, and the orders' holds and the stamp it keeps. */
type StockRecord = Pick<Stock, 'id' | 'hand' | 'held'> &
  Partial<Pick<Stock, 'holds' | 'schemaVersion'>>;

/** The orders' holds after one change: that order's part moves by the change's `held`; a part that
 * is not above zero leaves the list (an order of before the holds were kept has none to lower). */
function holdsAfter(holds: readonly StockHold[], { held, order }: StockChange): StockHold[] {
  if (!order || held === 0) return [...holds];
  const was = holds.find(({ id }) => id === order.id);
  const now = (was?.held ?? 0) + held;
  const others = holds.filter(({ id }) => id !== order.id);
  if (now <= 0) return others;
  return was
    ? holds.map((one) => (one.id === order.id ? { ...one, held: now } : one))
    : [...others, { id: order.id, number: order.number, held: now }];
}

/** What a list of changes does to the records: the records it leaves (only those a change names, in
 * the order they were first named; a product with none is made, from 0 and 0; every other field of a
 * record it changes is kept, and the orders' holds follow each change that names its order) and, for
 * each change in turn, the item it leaves with the figures after it. Two changes of one product fold in
 * turn, so the second reads what the first left. The one place figures are worked out, for the back end
 * and the fake. */
export function stockAfter(
  records: readonly StockRecord[],
  changes: readonly StockChange[],
): { stock: Stock[]; items: StockItem[] } {
  const now = new Map<string, Stock>();
  const items = changes.map((change): StockItem => {
    const { product, hand, held } = change;
    const before = now.get(product) ??
      records.find((one) => one.id === product) ?? { id: product, hand: 0, held: 0 };
    const after: Stock = {
      ...before,
      hand: before.hand + hand,
      held: before.held + held,
    };
    const holds = holdsAfter(before.holds ?? [], change);
    if (holds.length > 0) after.holds = holds;
    else delete after.holds;
    now.set(product, after);
    return { product, hand, held, handNow: after.hand, heldNow: after.held };
  });
  return { stock: [...now.values()], items };
}

/** Who pressed and when: what a change of the figures is filed under (`day` is the server's own date). */
export type StockStamp = { by: StockMove['by']; at: number; day: string };

/** What the goods of the records a press wrote did to the figures, in one place for the back end and the
 * fake: the figures after it (the records it leaves, `stockAfter`) and one change filed a record, each
 * with its cause (the order's id and number, read from `writes`), the stamp's person and time, and its
 * items with the figures they left. `ulid` makes a change's own id. */
export function foldGoods(
  records: readonly StockRecord[],
  goods: readonly GoodsChange[],
  writes: readonly { kind: string; record: FlowRecord }[],
  stamp: StockStamp,
  ulid: () => string,
): { stock: Stock[]; moves: StockMove[] } {
  const numberOf = (one: GoodsChange) =>
    String(
      writes.find(({ kind, record }) => kind === one.kind && record.id === one.id)!.record.number,
    );
  const now = stockAfter(
    records,
    goods.flatMap((one) =>
      one.items.map(({ item, hand, held }): StockChange => ({
        product: item,
        hand,
        held,
        order: { id: one.id, number: numberOf(one) },
      })),
    ),
  );
  let at = 0;
  const moves = goods.map((one): StockMove => {
    return {
      id: newFiledId('stockMoves', stamp.day, ulid()),
      cause: { kind: 'order', id: one.id, number: numberOf(one) },
      by: stamp.by,
      at: stamp.at,
      from: one.from,
      to: one.to,
      items: now.items.slice(at, (at += one.items.length)),
    };
  });
  return { stock: now.stock, moves };
}

/** A change's cause as a viewer who may not open orders reads it: an order or a return named by its kind alone. */
const hiddenCause = (cause: StockCause): StockLine['cause'] =>
  cause.kind === 'order' ? { kind: 'order' } : cause.kind === 'return' ? { kind: 'return' } : cause;

/** The change an act of goods received filed, found by the act's id, which ends the change's own. */
export const receivedBy = (moves: readonly StockMove[], act: string) =>
  moves.find((move) => move.cause.kind === 'received' && move.id.endsWith(act));

/** A product's own place in a list of changes: each item that names it, newest first. The list is in the
 * order the changes landed (oldest first), which is the order the figures followed; a viewer who may not
 * open orders reads that an order moved the figures, with no id and no number. What a product's page
 * reads, for the back end and the fake alike. */
export function movesOfProduct(
  moves: readonly StockMove[],
  product: string,
  seesOrders: boolean,
): StockLine[] {
  return moves
    .flatMap((move) =>
      move.items
        .filter((item) => item.product === product)
        .map((item): StockLine => ({
          id: move.id,
          cause: seesOrders ? move.cause : hiddenCause(move.cause),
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
    .reverse();
}

/** What a line names as its cause: an order (its id and number, to a viewer who may open orders, else
 * only that it was one), a count or goods received. A return is named the same way. */
export const stockLineCauseSchema = z.union([
  stockCauseSchema,
  z.strictObject({ kind: z.literal('order') }),
  z.strictObject({ kind: z.literal('return') }),
]);

/** One line of a product's changes, as its page reads it. */
export const stockLineSchema = z.strictObject({
  id: filedIdSchema('stockMoves'),
  cause: stockLineCauseSchema,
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

/** One order's part of a product's `held`, as its page reads it: the order's id and number to a viewer
 * who may open orders, else only the figure. */
export const stockHoldLineSchema = z.union([
  stockHoldSchema,
  z.strictObject({ held: figureSchema }),
]);
export type StockHoldLine = z.infer<typeof stockHoldLineSchema>;

/** The orders that hold a product's goods, newest first, as its page reads them: for a viewer who may
 * not open orders the figures alone. What the back end and the fake alike answer. */
export function holdsOfProduct(
  holds: readonly StockHold[] | undefined,
  seesOrders: boolean,
): StockHoldLine[] {
  return [...(holds ?? [])].reverse().map((one) => (seesOrders ? one : { held: one.held }));
}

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
export const stockReplySchema = stockFiguresSchema.extend({
  moves: z.array(stockLineSchema),
  holds: z.array(stockHoldLineSchema),
});
export type StockReply = z.infer<typeof stockReplySchema>;

/** A count: what was found on the shelf, in thousandths from 0, over the version the page read. */
export const countRequestSchema = z.strictObject({
  counted: z.number().int().min(0).max(STOCK_MAX),
  version: z.string(),
});
export type CountRequest = z.infer<typeof countRequestSchema>;

/** Goods received: what came in, in thousandths above 0, over the version the page read. `id` is the
 * page's own for the act, so that a press again after a lost answer is the same goods; a page from
 * before it sends none. */
export const receiveRequestSchema = z.strictObject({
  id: idSchema.optional(),
  received: z.number().int().min(1).max(STOCK_MAX),
  version: z.string(),
});
export type ReceiveRequest = z.infer<typeof receiveRequestSchema>;

/** Why a count is refused for a product whose stock is not kept. */
export const STOCK_NOT_KEPT = 'stock-not-kept';

/** Whether a product's stock is kept: the company manages inventory (`stockOn` of its settings) and the product's own tick is on.
 * The one rule the stock's routes, a customer's return and the fake share. */
export const stockKept = (on: boolean, product: { stocked: boolean }) => on && product.stocked;
