import {
  cancelPaymentRequestSchema,
  type DeliveryRequest,
  madeOn,
  noteIdsOf,
  type Order,
  orderRoutes,
  paymentProblem,
  paymentRequestSchema,
  serverDay,
  sharedOut,
  withPayment,
  withPaymentCancelled,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { entered } from '../audit';
import { conflict, HttpError, parse } from '../errors';
import { entryOf, guarded, right } from '../guard';
import { actorOf } from '../records/actor';
import { deliveriesOf, notesOf } from '../records/deliveries';
import { findFiled, listOf } from '../records/filed';
import { changeAll, type Doc, mustFind, part, type Step } from '../records/whole';
import { orderActSent } from './order-sent';
import { filedIdOf, paramsOf, type Deps } from './request';

/** A payment's write of an order, with the money shared over its delivery notes again (`sharedOut`), in the order's
 * own write: the order and the notes that change, all of them or none. `step` answers the order as it stands after,
 * or none where nothing is written. A note the order names that the lists read do not hold (from a day not read, or given
 * since its list was read) is a 409, and a list that moved is read again first. A list whose notes do not change must
 * stand too (`unwrittenStand`): every write that moves a note's money writes the order, so these two see it. */
async function paymentWrite(
  request: FastifyRequest,
  id: string,
  step: (found: Doc<Order>) => Order | undefined,
) {
  const { storage } = request;
  const held = await findFiled(storage, 'orders', id);
  const { days, closed } = await notesOf(storage, held.record);
  let changed: DeliveryRequest[] = [];
  const [saved] = await changeAll(
    request,
    [
      part(listOf('orders', id), (list, lookup): Step<Order, Doc<Order>> => {
        const found = mustFind(list, id);
        const next = step(found);
        if (next === undefined) return { answer: found };
        const ids = noteIdsOf(next);
        if (ids.some((noteId) => !days.includes(madeOn(noteId)!))) throw conflict(found);
        const notes = ids.map((noteId) => {
          const note = lookup(deliveriesOf(madeOn(noteId)!)).records.find(
            ({ record }) => record.id === noteId,
          );
          if (!note) throw conflict(found);
          return note.record;
        });
        changed = sharedOut(next, notes, closed);
        return { put: [next], answer: found };
      }),
      ...days.map((day) =>
        part(deliveriesOf(day), () => ({
          put: changed.filter((note) => madeOn(note.id) === day),
          answer: undefined,
        })),
      ),
    ],
    () => {
      changed = [];
    },
    { unwrittenStand: true },
  );
  return saved;
}

/** The payments taken against an order, two routes beside the order's others (`order-status.ts`): a payment recorded and one
 * cancelled, by whoever holds `payments.canEdit`. Each names its payment by id, never by the order's version, so two people
 * at once both land. */
export function registerOrderPaymentRoutes(
  app: FastifyInstance,
  { now, dateNow }: Pick<Deps, 'now'> & { dateNow: () => number },
) {
  /** A payment recorded against a confirmed or fulfilled order: its id is the page's, so a press again after a lost
   * answer is the same payment and is answered as it stands. A draft or cancelled order is a 409; an amount past what is
   * left, a day more than a day ahead of today or more than a week back, or an order already holding the most
   * payments, a 400. */
  app.post(
    orderRoutes.payments(':id'),
    guarded(right('payments.canEdit'), { audit: 'order.payment', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(paymentRequestSchema, request.body);
      const id = filedIdOf(request, 'orders');
      const by = await actorOf(request);
      const at = now();
      const today = serverDay(dateNow());
      return await orderActSent(request, async () => {
        const saved = await paymentWrite(request, id, (found) => {
          if ((found.record.payments ?? []).some((one) => one.id === body.id)) return undefined;
          const problem = paymentProblem(found.record, body, today);
          if (problem === 'not-open') throw conflict(found);
          if (problem) throw new HttpError(400, 'Bad request', { details: `payment-${problem}` });
          const { id: paymentId, note, ...rest } = body;
          return withPayment(found.record, {
            ...rest,
            id: paymentId,
            by,
            at,
            ...(note === undefined ? {} : { note }),
          });
        });
        return { ...entered(request, entry, saved), request: null };
      });
    },
  );

  /** A payment cancelled, with a reason where one is given: it stays on the order, struck, and counts no more. A payment
   * already cancelled is answered as it stands; one the order does not hold is a 404. */
  app.post(
    orderRoutes.paymentCancel(':id', ':paymentId'),
    guarded(right('payments.canEdit'), { audit: 'order.paymentCancel', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(cancelPaymentRequestSchema, request.body);
      const id = filedIdOf(request, 'orders');
      const { paymentId } = paramsOf(request);
      const by = await actorOf(request);
      const at = now();
      return await orderActSent(request, async () => {
        const saved = await paymentWrite(request, id, (found) => {
          const held = (found.record.payments ?? []).find((one) => one.id === paymentId);
          if (!held) throw new HttpError(404, 'Not found');
          if (held.cancelled) return undefined;
          return withPaymentCancelled(found.record, paymentId, {
            at,
            by,
            ...(body.reason === undefined ? {} : { reason: body.reason }),
          });
        });
        return { ...entered(request, entry, saved), request: null };
      });
    },
  );
}
