import {
  can,
  countRequestSchema,
  holdsOfProduct,
  movesOfProduct,
  productRoutes,
  receivedBy,
  receiveRequestSchema,
  serverDay,
  type Stock,
  STOCK_NOT_KEPT,
  stockKept,
  type StockFigures,
  stockOn,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { conflict, HttpError, parse } from '../errors';
import { entryOf, guarded, right, whoOf } from '../guard';
import { actorOf } from '../records/actor';
import { readSettingOn } from '../records/config';
import { PRODUCT_LIST } from '../records/lists';
import type { TenantStorage } from '../records/records';
import { recentMoves, STOCK_LIST, stockParts } from '../records/stock';
import { changeAll, type Doc, mustFind, readWhole } from '../records/whole';
import { registerListCopy } from './copies';
import { type Deps, idOf, type Who } from './request';

/** A product's figures as they stand: none yet is 0 and 0, over the version `''`. */
const figuresOf = (kept: boolean, id: string, doc: Doc<Stock> | undefined): StockFigures => ({
  id,
  kept,
  version: doc?.v ?? '',
  hand: doc?.record.hand ?? 0,
  held: doc?.record.held ?? 0,
});

/** Whether the caller may open an order's page: only then a line names the order. */
const seesOrders = (who: Who) => can(who, 'orders.canView');

/**
 * A product's two figures and what moved them, and the count. The figures are kept for every product an
 * order names, ticked or not (the tick says only whether they are shown and counted); a product gone is a
 * 404, its record staying unseen. A count sets what stands in the warehouse and leaves what is held, over
 * the version read: a record moved since is a 409 with the figures now, unless it already stands as the
 * count leaves it (the count pressed again after its answer was lost: answered as it stands, nothing
 * written, nothing entered). The figures and the change that says why are one write. Goods received
 * raise what stands in the warehouse by the quantity, over the version read: a record moved since is a 409
 * with the figures now (the page keeps what was typed). The act's id is the page's: a press again after a
 * lost answer, whatever the version, finds its change among those of the last days and is answered as it
 * stands, so the goods are never taken in twice; the same id for another product or quantity is a 409.
 */
export function registerStockRoutes(
  app: FastifyInstance,
  { now, dateNow }: Pick<Deps, 'now'> & { dateNow: () => number },
) {
  const productOf = async (storage: TenantStorage, id: string) =>
    mustFind(await readWhole(storage, PRODUCT_LIST), id).record;
  const standing = async (storage: TenantStorage, id: string) =>
    (await readWhole(storage, STOCK_LIST)).records.find(({ record }) => record.id === id);
  /** A product's figures with its changes of the last days and the orders that hold its goods, as its page reads them. */
  const replyOf = async (
    request: FastifyRequest,
    id: string,
    kept: boolean,
    doc: Doc<Stock> | undefined,
  ) => {
    const sees = seesOrders(whoOf(request));
    return {
      ...figuresOf(kept, id, doc),
      moves: movesOfProduct(await recentMoves(request.storage, serverDay(dateNow())), id, sees),
      holds: holdsOfProduct(doc?.record.holds, sees),
    };
  };

  /** The figures of every product, whole, as the product list's copy is: the product list draws them as columns. */
  registerListCopy(app, 'stock', () => STOCK_LIST);

  app.get(productRoutes.stock(':id'), guarded(right('products.canView')), async (request) => {
    const id = idOf(request);
    const { storage } = request;
    const product = await productOf(storage, id);
    return replyOf(
      request,
      id,
      stockKept(await readSettingOn(storage, stockOn), product),
      await standing(storage, id),
    );
  });

  app.post(
    productRoutes.count(':id'),
    guarded(right('products.canEdit'), { audit: 'product.count', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const id = idOf(request);
      const body = parse(countRequestSchema, request.body);
      const { storage } = request;
      const product = await productOf(storage, id);
      if (!stockKept(await readSettingOn(storage, stockOn), product))
        throw new HttpError(400, 'Bad request', { details: STOCK_NOT_KEPT });
      // The counter is read before the write: a person whose record has gone since the sign-in counts nothing.
      const by = await actorOf(request);
      const at = now();
      const day = serverDay(dateNow());

      const [stock] = await changeAll(
        request,
        stockParts(
          { by, at, day },
          () => ({ kind: 'count' }),
          (list) => {
            const found = list.records.find(({ record }) => record.id === id);
            const was = figuresOf(true, id, found);
            if (was.version === body.version) {
              return {
                changes: [{ product: id, hand: body.counted - was.hand, held: 0 }],
                answer: was,
              };
            }
            // Saved since: it stands already where it holds what this count leaves.
            if (was.hand === body.counted) return { changes: [], answer: was };
            throw conflict(was);
          },
        ),
      );
      const [doc] = stock.put;
      if (!doc) {
        request.audit = []; // nothing was written
        return replyOf(request, id, true, await standing(storage, id));
      }
      const was = { code: product.code, name: product.name, hand: stock.answer.hand };
      entry.saved(
        { ...was, held: doc.record.held },
        { ...was, hand: doc.record.hand, held: doc.record.held },
      );
      return replyOf(request, id, true, doc);
    },
  );
  app.post(
    productRoutes.received(':id'),
    guarded(right('products.canEdit'), { audit: 'product.receive', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const id = idOf(request);
      const body = parse(receiveRequestSchema, request.body);
      const { storage } = request;
      const product = await productOf(storage, id);
      if (!stockKept(await readSettingOn(storage, stockOn), product))
        throw new HttpError(400, 'Bad request', { details: STOCK_NOT_KEPT });
      const by = await actorOf(request);
      const at = now();
      const day = serverDay(dateNow());

      // Looked for before the write: a press that lands meanwhile moves the version, which refuses this one.
      const before =
        body.id === undefined ? undefined : receivedBy(await recentMoves(storage, day), body.id);
      if (before) {
        const found = await standing(storage, id);
        if (!before.items.some((one) => one.product === id && one.hand === body.received))
          throw conflict(figuresOf(true, id, found));
        request.audit = []; // nothing was written
        return replyOf(request, id, true, found);
      }

      const [stock] = await changeAll(
        request,
        stockParts(
          { by, at, day },
          () => ({ kind: 'received' }),
          (list) => {
            const was = figuresOf(
              true,
              id,
              list.records.find(({ record }) => record.id === id),
            );
            if (was.version !== body.version) throw conflict(was);
            return { changes: [{ product: id, hand: body.received, held: 0 }], answer: was };
          },
          body.id,
        ),
      );
      const [doc] = stock.put;
      const was = { code: product.code, name: product.name, hand: stock.answer.hand };
      entry.saved(
        { ...was, held: doc.record.held },
        { ...was, hand: doc.record.hand, held: doc.record.held },
      );
      return replyOf(request, id, true, doc);
    },
  );
}
