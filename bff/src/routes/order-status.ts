import {
  FLOW_KINDS,
  moveStatusRequestSchema,
  orderRoutes,
  receivedBackRequestSchema,
  statusOf,
} from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { entered } from '../audit';
import { conflict, parse } from '../errors';
import { entryOf, guarded, right, whoOf } from '../guard';
import { findFiled, listOf } from '../records/filed';
import { readFlow } from '../records/flow';
import { flowAct, stampOf } from '../records/flow-act';
import { changeAll, movedOf, mustFind } from '../records/whole';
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
}
