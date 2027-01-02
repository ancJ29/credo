import {
  answerLands,
  answersOf,
  answerShortRequestSchema,
  countOrderRequestSchema,
  mayCount,
  type Order,
  orderRoutes,
  sameGoods,
  shortWithin,
  withoutShort,
} from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { conflict, HttpError, parse } from '../errors';
import { guarded, right, step, whoOf } from '../guard';
import { mustBegin } from '../records/asked';
import { findFiled, listOf } from '../records/filed';
import { readFlowAndPresses } from '../records/flow';
import { mustFind } from '../records/whole';
import { pressOrder } from './press-order';
import { filedIdOf, type Deps } from './request';

/** An order's goods counted at the company's counting step, and the customer's answer to what is short: each one
 * press over the version read, written on the order alone, its step moved with it (no way of the company's map is
 * asked: `goods-count.ts` says where each may be made). */
export function registerOrderCountRoutes(
  app: FastifyInstance,
  { now, dateNow }: Pick<Deps, 'now'> & { dateNow: () => number },
) {
  /** The count: the step it lands on (all there: the next; something short: the one beside) is asked as the move it
   * replaces. One pressed again over an older version, the same shortage stored, is answered as it stands. */
  app.post(
    orderRoutes.count(':id'),
    guarded(step('orders.canEdit', 'orders.canView'), { audit: 'order.count', target: ':id' }),
    async (request) => {
      const body = parse(countOrderRequestSchema, request.body);
      const rules = await readFlowAndPresses(request.storage);
      const id = filedIdOf(request, 'orders');
      const held = await findFiled(request.storage, 'orders', id);
      const count = rules.flow.kinds['order']?.count;
      // a company that counts nothing: the setting came off since the page was read
      if (!count) throw conflict(held);
      const to = body.short.length === 0 ? count.next : count.short;
      const who = whoOf(request);
      const asked = mustBegin(who, rules, { press: 'move', kind: 'order', to })(
        held.v === body.version ? held.record : undefined,
      );
      return pressOrder(
        request,
        held.record,
        (lookup, flow) => {
          const found = mustFind(lookup(listOf('orders', id)), id);
          if (found.v !== body.version) {
            const stored = found.record.count;
            if (stored && sameGoods(stored.short, body.short)) return [];
            throw conflict(found);
          }
          if (!mayCount(flow, found.record)) throw conflict(found);
          if (!shortWithin(found.record, body.short)) {
            throw new HttpError(400, 'Bad request', {
              details: 'a shortage within what is left to deliver',
            });
          }
          const counted: Order = {
            ...found.record,
            count: { at: now(), by: { id: who.employeeId, name: who.name }, short: body.short },
          };
          return [{ kind: 'order', id, touch: counted, to: { status: to } }];
        },
        { now, dateNow },
        asked,
        rules.flow,
      );
    },
  );

  /** The customer's answer to a shortage (`orders.canEdit`, and the step it leads to): give what is there, wait for
   * all, or go without the rest, which lowers the order's own lines. The same answer pressed again over an older
   * version is answered as it stands. */
  app.post(
    orderRoutes.short(':id'),
    guarded(right('orders.canEdit'), { audit: 'order.short', target: ':id' }),
    async (request) => {
      const body = parse(answerShortRequestSchema, request.body);
      const rules = await readFlowAndPresses(request.storage);
      const id = filedIdOf(request, 'orders');
      const held = await findFiled(request.storage, 'orders', id);
      const kind = rules.flow.kinds['order'];
      if (!kind?.count || (body.answer === 'wait' && kind.rest === undefined)) throw conflict(held);
      const to = answerLands(rules.flow, body.answer);
      const asked = mustBegin(whoOf(request), rules, { press: 'move', kind: 'order', to })(
        held.v === body.version ? held.record : undefined,
      );
      return pressOrder(
        request,
        held.record,
        (lookup, flow) => {
          const found = mustFind(lookup(listOf('orders', id)), id);
          const order = found.record;
          if (found.v !== body.version) {
            if (order.count?.answer === body.answer) return [];
            throw conflict(found);
          }
          if (!answersOf(flow, order).includes(body.answer)) throw conflict(found);
          const answered: Order =
            body.answer === 'drop'
              ? withoutShort(flow, order)
              : { ...order, count: { ...order.count!, answer: body.answer } };
          return [{ kind: 'order', id, touch: answered, to: { status: to } }];
        },
        { now, dateNow },
        asked,
        rules.flow,
      );
    },
  );
}
