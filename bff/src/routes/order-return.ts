import {
  type Order,
  orderRoutes,
  receivedBackRequestSchema,
  returnProblem,
  returnRequestSchema,
  serverDay,
  stockKept,
  type StockChange,
  thousandthsOf,
  withReturn,
  stockOn,
} from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { entered } from '../audit';
import { conflict, HttpError, parse } from '../errors';
import { entryOf, guarded, right } from '../guard';
import { readSettingOn } from '../records/config';
import { actorOf } from '../records/actor';
import { byItself } from '../records/asked';
import { findFiled, listOf } from '../records/filed';
import { PRODUCT_LIST } from '../records/lists';
import { stockParts } from '../records/stock';
import { changeAll, mustFind, part, readWhole } from '../records/whole';
import { orderActSent } from './order-sent';
import { pressOrder } from './press-order';
import { filedIdOf, type Deps } from './request';

/** Goods that come back from an order: received in the warehouse, or returned by the customer (`order-status.ts`
 * holds the order's other acts). */
export function registerOrderReturnRoutes(
  app: FastifyInstance,
  { now, dateNow }: Pick<Deps, 'now'> & { dateNow: () => number },
) {
  /** The goods of an order that came back (its delivery or the order was cancelled while they were out) received
   * in the warehouse, by whoever may count stock, over the version read: one engine press that changes the order
   * in place, so the goods settle at the order's status and the change is filed. An order that asks for nothing
   * back is a 409 as it is now, unless the version moved and it is already as this act leaves it (pressed again). */
  app.post(
    orderRoutes.receivedBack(':id'),
    guarded(right('products.canEdit'), { audit: 'order.received-back', target: ':id' }),
    async (request) => {
      const body = parse(receivedBackRequestSchema, request.body);
      const id = filedIdOf(request, 'orders');
      const held = await findFiled(request.storage, 'orders', id);
      return await orderActSent(request, () =>
        pressOrder(
          request,
          held.record,
          (lookup) => {
            const found = mustFind(lookup(listOf('orders', id)), id);
            if (found.record.returning !== true) {
              if (found.v !== body.version) return [];
              throw conflict(found);
            }
            if (found.v !== body.version) throw conflict(found);
            const { returning: _back, ...next } = found.record;
            return [{ kind: 'order', id, touch: next }];
          },
          { now, dateNow },
          byItself(),
        ),
      );
    },
  );

  /** A customer's return of a fulfilled order, by whoever may edit orders, over the version read: the order stays
   * fulfilled and keeps the return; the good part of each product whose stock is kept raises what is in the warehouse,
   * and the change that says why is filed with it, in one write. No money moves. The return's id is the page's, so a
   * press again after a lost answer is the same return and is answered as it stands, whatever the version. A return
   * with no id, as a page from before the id sends, is judged by its version alone. A return
   * that asks for more than is left to come back, or for a product twice, is a 400; an order that is not fulfilled,
   * or saved since, a 409. */
  app.post(
    orderRoutes.return(':id'),
    guarded(right('orders.canEdit'), { audit: 'order.return', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(returnRequestSchema, request.body);
      const id = filedIdOf(request, 'orders');
      const { storage } = request;
      const keeps = await readSettingOn(storage, stockOn);
      const kept = new Set(
        (await readWhole(storage, PRODUCT_LIST)).records
          .filter(({ record }) => stockKept(keeps, record))
          .map(({ record }) => record.id),
      );
      const by = await actorOf(request);
      const at = now();
      const day = serverDay(dateNow());

      /** What the order part left, for the parts that write the stock and its change. */
      let saved!: Order;
      /** Whether the order, as this try read it, already keeps this return. */
      let again = false;
      const [order] = await changeAll(request, [
        part(listOf('orders', id), (list) => {
          const found = mustFind(list, id);
          again =
            body.id !== undefined &&
            (found.record.returns?.some((one) => one.id === body.id) ?? false);
          if (again) return { answer: found };
          if (found.v !== body.version) throw conflict(found);
          const problem = returnProblem(found.record, body.lines);
          if (problem === 'not-fulfilled') throw conflict(found);
          if (problem) throw new HttpError(400, 'Bad request', { details: `return-${problem}` });
          saved = withReturn(found.record, {
            ...(body.id !== undefined && { id: body.id }),
            at,
            by,
            lines: body.lines,
          });
          return { put: [saved], answer: found };
        }),
        ...stockParts(
          { by, at, day },
          () => ({ kind: 'return', id, number: saved.number }),
          () => ({
            changes: (again ? [] : body.lines).flatMap(({ productId, good }): StockChange[] =>
              kept.has(productId) && good > 0
                ? [
                    {
                      product: productId,
                      hand: thousandthsOf(good),
                      held: 0,
                      order: { id, number: saved.number },
                    },
                  ]
                : [],
            ),
            answer: undefined,
          }),
        ),
      ]);
      return { ...entered(request, entry, order), request: null };
    },
  );
}
