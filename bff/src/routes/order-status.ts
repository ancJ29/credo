import {
  FLOW_KINDS,
  moveStatusRequestSchema,
  newFiledId,
  orderRoutes,
  type Order,
  receivedBackRequestSchema,
  returnProblem,
  returnRequestSchema,
  serverDay,
  statusOf,
  stockAfter,
  type StockChange,
  type StockItem,
  thousandthsOf,
  withReturn,
} from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { entered } from '../audit';
import { conflict, HttpError, parse } from '../errors';
import { entryOf, guarded, right, whoOf } from '../guard';
import { newId } from '../ids';
import { actorOf } from '../records/actor';
import { findFiled, listOf } from '../records/filed';
import { readFlow } from '../records/flow';
import { flowAct, stampOf } from '../records/flow-act';
import { PRODUCT_LIST } from '../records/lists';
import { STOCK_LIST, stockMovesOf } from '../records/stock';
import { changeAll, movedOf, mustFind, part, readWhole } from '../records/whole';
import { filedIdOf, type Deps } from './request';

/** The order's move to another status, one route, beside the order routes it leaves (`orders.ts`). */
export function registerOrderStatusRoutes(
  app: FastifyInstance,
  { now, dateNow }: Pick<Deps, 'now'> & { dateNow: () => number },
) {
  /** An order moved to another of the company's statuses inside its stage (`orders.canEdit`), over the version
   * read: the engine says whether the company's map allows it, and what the move sets off (a rule of the
   * company's on the delivery) is written with it. A move pressed again after its answer was lost, the order
   * already standing there, is answered as it stands. */
  app.post(
    orderRoutes.status(':id'),
    guarded(right('orders.canEdit'), { audit: 'order.status', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(moveStatusRequestSchema, request.body);
      const id = filedIdOf(request, 'orders');
      const held = await findFiled(request.storage, 'orders', id);
      const flow = await readFlow(request.storage);
      const link = held.record.request;
      const act = flowAct(
        flow,
        [
          ...(link ? [{ kind: 'request' as const, of: listOf('deliveries', link.id) }] : []),
          { kind: 'order', of: listOf('orders', id), pressed: id },
        ],
        (lookup) => {
          const found = mustFind(lookup(listOf('orders', id)), id);
          if (found.v !== body.version) {
            if (statusOf(FLOW_KINDS, flow, 'order', found.record) === body.status) return [];
            throw conflict(found);
          }
          return [{ kind: 'order', id, move: body.status }];
        },
        stampOf(whoOf(request), now(), dateNow()),
      );
      const done = await changeAll(request, act.parts, act.fresh);
      entry.flowed(act.flowed());
      const [withdrawn, saved] = link ? done : [null, done[0]];
      return {
        ...entered(request, entry, saved),
        request: withdrawn && movedOf(withdrawn),
      };
    },
  );

  /** The goods of an order that came back (its delivery or the order was cancelled while they were out) received
   * in the warehouse, by whoever may count stock, over the version read: one engine press that changes the order
   * in place, so the goods settle at the order's status and the change is filed. An order that asks for nothing
   * back is a 409 as it is now, unless the version moved and it is already as this act leaves it (pressed again). */
  app.post(
    orderRoutes.receivedBack(':id'),
    guarded(right('products.canEdit'), { audit: 'order.received-back', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(receivedBackRequestSchema, request.body);
      const id = filedIdOf(request, 'orders');
      const held = await findFiled(request.storage, 'orders', id);
      const link = held.record.request;
      const act = flowAct(
        await readFlow(request.storage),
        [
          ...(link ? [{ kind: 'request' as const, of: listOf('deliveries', link.id) }] : []),
          { kind: 'order', of: listOf('orders', id), pressed: id },
        ],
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
        stampOf(whoOf(request), now(), dateNow()),
      );
      const done = await changeAll(request, act.parts, act.fresh);
      entry.flowed(act.flowed());
      const [withdrawn, saved] = link ? done : [null, done[0]];
      return {
        ...entered(request, entry, saved),
        request: withdrawn && movedOf(withdrawn),
      };
    },
  );
  /** A customer's return of a fulfilled order, by whoever may edit orders, over the version read: the order stays
   * fulfilled and keeps the return; the good part of each product whose stock is kept raises what is in the warehouse,
   * and the change that says why is filed with it, in one write. No money moves. A return that asks for more than
   * is left to come back, or for a product twice, is a 400; an order that is not fulfilled, or saved since, a 409. */
  app.post(
    orderRoutes.return(':id'),
    guarded(right('orders.canEdit'), { audit: 'order.return', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(returnRequestSchema, request.body);
      const id = filedIdOf(request, 'orders');
      const { storage } = request;
      const kept = new Set(
        (await readWhole(storage, PRODUCT_LIST)).records
          .filter(({ record }) => record.stocked)
          .map(({ record }) => record.id),
      );
      const by = await actorOf(request);
      const at = now();
      const day = serverDay(dateNow());

      /** What the order part left, for the parts that write the stock and its change. */
      let saved: Order | null = null;
      let item: StockItem[] = [];
      const [order] = await changeAll(
        request,
        [
          part(listOf('orders', id), (list) => {
            saved = null;
            const found = mustFind(list, id);
            if (found.v !== body.version) throw conflict(found);
            const problem = returnProblem(found.record, body.lines);
            if (problem === 'not-fulfilled') throw conflict(found);
            if (problem) throw new HttpError(400, 'Bad request', { details: `return-${problem}` });
            saved = withReturn(found.record, { at, by, lines: body.lines });
            return { put: [saved], answer: found };
          }),
          part(STOCK_LIST, (list) => {
            item = [];
            const changes = body.lines.flatMap(({ productId, good }): StockChange[] =>
              kept.has(productId) && good > 0
                ? [
                    {
                      product: productId,
                      hand: thousandthsOf(good),
                      held: 0,
                      order: { id, number: saved!.number },
                    },
                  ]
                : [],
            );
            if (changes.length === 0) return { answer: undefined };
            const after = stockAfter(
              list.records.map(({ record }) => record),
              changes,
            );
            item = after.items;
            return { put: after.stock, answer: undefined };
          }),
          part(stockMovesOf(day), () => ({
            put:
              item.length > 0
                ? [
                    {
                      id: newFiledId('stockMoves', day, newId()),
                      cause: { kind: 'return' as const, id, number: saved!.number },
                      by,
                      at,
                      from: null,
                      to: null,
                      items: item,
                    },
                  ]
                : [],
            answer: undefined,
          })),
        ],
        () => {
          saved = null;
          item = [];
        },
      );
      return { ...entered(request, entry, order), request: null };
    },
  );
}
