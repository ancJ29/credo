import { FLOW_KINDS, moveStatusRequestSchema, orderRoutes, statusOf } from '@credo/shared';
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
}
