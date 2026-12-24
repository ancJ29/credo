import {
  type Order,
  orderRoutes,
  mayGoOutside,
  awaitsOutside,
  outsideSentAt,
  officeDelivers,
  officeDeliveredRequestSchema,
  awaitsOffice,
  DAY_CLOSED,
  outsideOrderRequestSchema,
  outsideDoneRequestSchema,
  sameValue,
} from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { entered } from '../audit';
import { conflict, forbidden, HttpError, parse } from '../errors';
import { entryOf, guarded, right, whoOf } from '../guard';
import { closedDayOf } from '../records/closed-days';
import { findFiled, listOf } from '../records/filed';
import { readFlow } from '../records/flow';
import { flowAct, stampOf } from '../records/flow-act';
import { changeAll, movedOf, mustFind } from '../records/whole';
import { filedIdOf, type Deps } from './request';

/** An order that leaves with no driver of the company's, or is marked delivered by the office (`order-status.ts`
 * holds the order's other acts). */
export function registerOrderOutsideRoutes(
  app: FastifyInstance,
  { now, dateNow }: Pick<Deps, 'now'> & { dateNow: () => number },
) {
  /** An order handed over with no company delivery ("Giao ngoài", `orders.canEdit`), over the version read, while it is
   * confirmed with no live delivery (`mayGoOutside`): at the counter it is fulfilled at once (one engine press `fulfil`);
   * with a carrier it is sent (the press `send`) and lands on "Đã gửi" where the company's flow holds it, else keeps its
   * step. No delivery is made. A version moved where the order already stands as asked is answered as it stands; any other
   * moved version, or an order not offered it, is a 409. */
  app.post(
    orderRoutes.outside(':id'),
    guarded(right('orders.canEdit'), { audit: 'order.outside', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(outsideOrderRequestSchema, request.body);
      const id = filedIdOf(request, 'orders');
      await findFiled(request.storage, 'orders', id);
      const flow = await readFlow(request.storage);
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
          if (!mayGoOutside(found.record)) throw conflict(found);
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
      );
      const [saved] = await changeAll(request, act.parts, act.fresh);
      entry.flowed(act.flowed());
      return { ...entered(request, entry, saved), request: null };
    },
  );

  /** An order sent with a carrier marked delivered (`orders.canEdit`), over the version read: one engine press `fulfil`,
   * with no driver and no delivery. A version moved where the order is already fulfilled so is answered as it stands;
   * any other moved version, or an order not waiting on a carrier, is a 409. */
  app.post(
    orderRoutes.outsideDone(':id'),
    guarded(right('orders.canEdit'), { audit: 'order.outside-done', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(outsideDoneRequestSchema, request.body);
      const id = filedIdOf(request, 'orders');
      await findFiled(request.storage, 'orders', id);
      const act = flowAct(
        await readFlow(request.storage),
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
      );
      const [saved] = await changeAll(request, act.parts, act.fresh);
      entry.flowed(act.flowed());
      return { ...entered(request, entry, saved), request: null };
    },
  );

  /** A waiting delivery note marked delivered in its driver's place (`orders.canEdit`), over the order's version read, where
   * the company lets the office (`officeDelivered`; else a 403 and nothing is written): one engine press `deliver` on the
   * note (delivered now, marked by this person), and the order follows by the company's rules, both in one write. A day
   * closed for its driver is refused as the driver's own press is. A note already delivered by the office, the version moved,
   * is answered as it stands; any other moved version, or an order with no waiting note, is a 409. */
  app.post(
    orderRoutes.delivered(':id'),
    guarded(right('orders.canEdit'), { audit: 'order.delivered', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(officeDeliveredRequestSchema, request.body);
      const id = filedIdOf(request, 'orders');
      const { storage } = request;
      const held = await findFiled(storage, 'orders', id);
      const flow = await readFlow(storage);
      if (!officeDelivers(flow)) throw forbidden();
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
      );
      const [moved, saved] = await changeAll(request, act.parts, act.fresh);
      entry.flowed(act.flowed());
      return { ...entered(request, entry, saved), request: movedOf(moved) };
    },
  );
}
