import {
  addDays,
  recordKeys,
  STOCK_DAYS,
  STOCK_KIND,
  STOCK_MOVE_KIND,
  type Stock,
  type StockMove,
  storedStockMovesSchema,
  storedStockSchema,
} from '@credo/shared';
import type { TenantStorage } from './records';
import { readWhole, type WholeList } from './whole';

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
