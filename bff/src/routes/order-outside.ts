import {
  type Order,
  orderRoutes,
  mayGoOutside,
  awaitsOutside,
  givesNow,
  outsideSentAt,
  officeDeliveredRequestSchema,
  awaitsOffice,
  DAY_CLOSED,
  outsideOrderRequestSchema,
  outsideDoneRequestSchema,
  sameValue,
  mendCarrierRequestSchema,
} from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { entered } from '../audit';
import { conflict, HttpError, parse } from '../errors';
import { entryOf, guarded, step, whoOf } from '../guard';
import { mustBegin, mustPress } from '../records/asked';
import { closedDayOf } from '../records/closed-days';
import { findFiled, listOf } from '../records/filed';
import { readFlowAndPresses } from '../records/flow';
import { flowAct, stampOf } from '../records/flow-act';
import { change, changeAll, movedOf, mustFind, saveOver } from '../records/whole';
import { filedIdOf, type Deps } from './request';

/** An order that leaves with no driver of the company's, or is marked delivered by the office (`order-status.ts`
 * holds the order's other acts). */
export function registerOrderOutsideRoutes(
  app: FastifyInstance,
  { now, dateNow }: Pick<Deps, 'now'> & { dateNow: () => number },
) {
  /** An order handed over with no company delivery ("Giao ngoài"; who the list of the step it lands on names, else `orders.canEdit`), over the version read, while it is
   * confirmed with no live delivery (`mayGoOutside`): at the counter it is fulfilled at once (one engine press `fulfil`);
   * with a carrier it is sent (the press `send`) and lands on "Đã gửi" where the company's flow holds it, else keeps its
   * step. No delivery is made. A version moved where the order already stands as asked is answered as it stands; any other
   * moved version, or an order not offered it, is a 409. */
  app.post(
    orderRoutes.outside(':id'),
    guarded(step('orders.canEdit', 'orders.canView'), { audit: 'order.outside', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(outsideOrderRequestSchema, request.body);
      const id = filedIdOf(request, 'orders');
      const rules = await readFlowAndPresses(request.storage);
      const { flow } = rules;
      const press = { press: 'outside', how: body.outside.how } as const;
      const passing = mustBegin(whoOf(request), rules, press);
      const held = await findFiled(request.storage, 'orders', id);
      const asked = passing(held.v === body.version ? held.record : undefined);
      // no delivery list is read: an order with a delivery is a 409 before the engine looks at its link
      const act = flowAct(
        flow,
        [{ kind: 'order', of: listOf('orders', id), pressed: id }],
        (lookup) => {
          const found = mustFind(lookup(listOf('orders', id)), id);
          if (found.v !== body.version) {
            if (sameValue(found.record.outside, body.outside)) return [];
            throw conflict(found);
          }
          if (!mayGoOutside(found.record) || !givesNow(flow, found.record)) throw conflict(found);
          const { dropped: _dropped, ...rest } = found.record;
          const next: Order = { ...rest, outside: body.outside };
          const sentAt = outsideSentAt(flow);
          return [
            body.outside.how === 'counter'
              ? { kind: 'order', id, button: 'fulfil', next }
              : {
                  kind: 'order',
                  id,
                  button: 'send',
                  next,
                  ...(sentAt === undefined ? {} : { status: sentAt }),
                },
          ];
        },
        stampOf(whoOf(request), now(), dateNow()),
        asked,
      );
      const [saved] = await changeAll(request, act.parts, act.fresh);
      entry.flowed(act.flowed());
      return { ...entered(request, entry, saved), request: null };
    },
  );

  /** The carrier's name and tracking code of an order sent with a carrier and not delivered yet, put right: by
   * whoever may send with a carrier, asked as the send asks it, over the version read. No step, stock or money
   * moves. A record that already stands as asked is answered as it stands with nothing written; else a moved
   * version, or an order not waiting on a carrier, is a 409. */
  app.post(
    orderRoutes.carrier(':id'),
    guarded(step('orders.canEdit', 'orders.canView'), { audit: 'order.carrier', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(mendCarrierRequestSchema, request.body);
      const id = filedIdOf(request, 'orders');
      const rules = await readFlowAndPresses(request.storage);
      const passing = mustBegin(whoOf(request), rules, { press: 'outside', how: 'carrier' });
      const held = await findFiled(request.storage, 'orders', id);
      passing(held.v === body.version ? held.record : undefined);
      const saved = await change(request, listOf('orders', id), (list) => {
        const found = mustFind(list, id);
        if (sameValue(found.record.outside, body.outside)) return { answer: found };
        if (!awaitsOutside(found.record)) throw conflict(found);
        return saveOver(list, id, body.version, (order) => ({ ...order, outside: body.outside }));
      });
      return { ...entered(request, entry, saved), request: null };
    },
  );

  /** An order sent with a carrier marked delivered (who the list of "fulfilled" names, else `orders.canEdit`), over
   * the version read: one engine press `fulfil`,
   * with no driver and no delivery. A version moved where the order is already fulfilled so is answered as it stands;
   * any other moved version, or an order not waiting on a carrier, is a 409. */
  app.post(
    orderRoutes.outsideDone(':id'),
    guarded(step('orders.canEdit', 'orders.canView'), {
      audit: 'order.outside-done',
      target: ':id',
    }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(outsideDoneRequestSchema, request.body);
      const id = filedIdOf(request, 'orders');
      const rules = await readFlowAndPresses(request.storage);
      const asked = mustPress(whoOf(request), rules, { press: 'outsideDone' });
      await findFiled(request.storage, 'orders', id);
      const act = flowAct(
        rules.flow,
        [{ kind: 'order', of: listOf('orders', id), pressed: id }],
        (lookup) => {
          const found = mustFind(lookup(listOf('orders', id)), id);
          if (found.v !== body.version) {
            if (found.record.state === 'fulfilled' && found.record.outside?.how === 'carrier') {
              return [];
            }
            throw conflict(found);
          }
          if (!awaitsOutside(found.record)) throw conflict(found);
          return [{ kind: 'order', id, button: 'fulfil', next: found.record }];
        },
        stampOf(whoOf(request), now(), dateNow()),
        asked,
      );
      const [saved] = await changeAll(request, act.parts, act.fresh);
      entry.flowed(act.flowed());
      return { ...entered(request, entry, saved), request: null };
    },
  );

  /** A waiting delivery note marked delivered in its driver's place, over the order's version read: by who the list
   * of the note's "delivered" names, and by nobody where the company set none (a 403 and nothing is written, the note
   * being its driver's alone). One engine press `deliver` on the
   * note (delivered now, marked by this person), and the order follows by the company's rules, both in one write. A day
   * closed for its driver is refused as the driver's own press is. A note already delivered by the office, the version moved,
   * is answered as it stands; any other moved version, or an order with no waiting note, is a 409. */
  app.post(
    orderRoutes.delivered(':id'),
    guarded(step('orders.canEdit', 'orders.canView'), { audit: 'order.delivered', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(officeDeliveredRequestSchema, request.body);
      const id = filedIdOf(request, 'orders');
      const { storage } = request;
      const held = await findFiled(storage, 'orders', id);
      const rules = await readFlowAndPresses(storage);
      const { flow } = rules;
      const asked = mustPress(whoOf(request), rules, { press: 'delivered' });
      const link = held.record.request;
      if (!link) throw conflict(held);
      const note = (await findFiled(storage, 'deliveries', link.id)).record;
      // a day closed for the driver is delivered by nobody; the office moves the note or cancels it
      if (note.state === 'waiting' && (await closedDayOf(storage, note.day, note.driver.id))) {
        throw new HttpError(400, 'Bad request', { details: DAY_CLOSED });
      }
      const who = whoOf(request);
      const act = flowAct(
        flow,
        [
          { kind: 'request', of: listOf('deliveries', link.id), pressed: link.id },
          { kind: 'order', of: listOf('orders', id), pressed: id },
        ],
        (lookup) => {
          const found = mustFind(lookup(listOf('orders', id)), id);
          const live = mustFind(lookup(listOf('deliveries', link.id)), link.id);
          if (found.v !== body.version) {
            if (live.record.state === 'delivered' && live.record.markedBy !== undefined) return [];
            throw conflict(found);
          }
          if (!awaitsOffice(found.record)) throw conflict(found);
          return [
            {
              kind: 'request',
              id: link.id,
              button: 'deliver',
              next: {
                ...live.record,
                state: 'delivered',
                deliveredAt: now(),
                markedBy: { id: who.employeeId ?? null, name: who.name },
              },
            },
          ];
        },
        stampOf(who, now(), dateNow()),
        asked,
      );
      const [moved, saved] = await changeAll(request, act.parts, act.fresh);
      entry.flowed(act.flowed());
      return { ...entered(request, entry, saved), request: movedOf(moved) };
    },
  );
}
