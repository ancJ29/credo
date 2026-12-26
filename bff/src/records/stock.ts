import {
  addDays,
  newFiledId,
  recordKeys,
  STOCK_DAYS,
  STOCK_KIND,
  STOCK_MOVE_KIND,
  type Stock,
  stockAfter,
  type StockChange,
  type StockItem,
  type StockMove,
  type StockStamp,
  storedStockMovesSchema,
  storedStockSchema,
} from '@credo/shared';
import { newId } from '../ids';
import type { TenantStorage } from './records';
import { part, readWhole, type Whole, type WholeList } from './whole';

/** The company's stock figures, one short record a product under the product's id, kept whole
 * (`whole.ts`) in one list, so that a press writes them with its orders in one call. */
export const STOCK_LIST: WholeList<Stock> = {
  name: 'stock',
  kind: STOCK_KIND,
  key: (tenantId) => recordKeys.tenant(tenantId).stock,
  schema: storedStockSchema,
};

/** One day's changes of the figures, kept whole, filed by the day they were made (`FILED.stockMoves`). */
export const stockMovesOf = (day: string): WholeList<StockMove> => ({
  name: 'stock changes of a day',
  kind: STOCK_MOVE_KIND,
  key: (tenantId) => recordKeys.tenant(tenantId).stockMoves(day),
  schema: storedStockMovesSchema,
});

/**
 * The two parts of a {@link changeAll} by which a route changes the figures: the company's stock list, and the
 * change that says why, filed under the stamp's day. `changesOf` is asked at each try of the list as read; it
 * refuses by throwing, and gives the changes and what the stock part answers. With no change, neither list is
 * written. `cause` is asked after the parts before these two have run, so it may name what one of them left.
 * `act`, the caller's own id for the press, ends the change's id in place of one made here.
 */
export function stockParts<A>(
  { by, at, day }: StockStamp,
  cause: () => StockMove['cause'],
  changesOf: (list: Whole<Stock>) => { changes: StockChange[]; answer: A },
  act?: string,
) {
  /** What the stock part left, for the part that writes the change. */
  let items: StockItem[] = [];
  return [
    part(STOCK_LIST, (list) => {
      const { changes, answer } = changesOf(list);
      const after = stockAfter(
        list.records.map(({ record }) => record),
        changes,
      );
      items = after.items;
      return { put: after.stock, answer };
    }),
    part(stockMovesOf(day), () => ({
      put:
        items.length > 0
          ? [
              {
                id: newFiledId('stockMoves', day, act ?? newId()),
                cause: cause(),
                by,
                at,
                from: null,
                to: null,
                items,
              },
            ]
          : [],
      answer: null,
    })),
  ] as const;
}

/** The changes of the last `STOCK_DAYS` days up to `today`, in the order they landed (the oldest day first, each day's list as it was written): the days' versions are asked
 * in one call (`STOCK_DAYS` is held under `TAGS_PER_CALL`, so the client's cut never splits it), and only the lists that exist (and that this process does not hold at that version) are
 * read, side by side (`readWhole`). */
export async function recentMoves(storage: TenantStorage, today: string): Promise<StockMove[]> {
  const lists = Array.from({ length: STOCK_DAYS }, (_, back) =>
    stockMovesOf(addDays(today, -back)),
  );
  const tags = await storage.tags(lists.map((list) => list.key(storage.tenantId)));
  const read = await Promise.all(
    lists.flatMap((list, at) => (tags[at] === '' ? [] : [readWhole(storage, list, tags[at])])),
  );
  return read.reverse().flatMap(({ records }) => records.map(({ record }) => record));
}
