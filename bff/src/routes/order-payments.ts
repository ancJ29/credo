import {
  cancelPaymentRequestSchema,
  orderRoutes,
  paymentProblem,
  paymentRequestSchema,
  serverDay,
  withPayment,
  withPaymentCancelled,
} from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { entered } from '../audit';
import { conflict, HttpError, parse } from '../errors';
import { entryOf, guarded, right } from '../guard';
import { actorOf } from '../records/actor';
import { listOf } from '../records/filed';
import { change, mustFind } from '../records/whole';
import { filedIdOf, paramsOf, type Deps } from './request';

/** The payments taken against an order, two routes beside the order's others (`order-status.ts`): a payment recorded and one
 * cancelled, by whoever holds `payments.canEdit`. Each names its payment by id, never by the order's version, so two people
 * at once both land. */
export function registerOrderPaymentRoutes(
  app: FastifyInstance,
  { now, dateNow }: Pick<Deps, 'now'> & { dateNow: () => number },
) {
  /** A payment recorded against a confirmed or fulfilled order: its id is the page's, so a press again after a lost
   * answer is the same payment and is answered as it stands. A draft or cancelled order is a 409; an amount past what is
   * left, a day ahead of today or more than a week back, or an order already holding the most payments, a 400. */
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
      const saved = await change(request, listOf('orders', id), (list) => {
        const found = mustFind(list, id);
        if ((found.record.payments ?? []).some((one) => one.id === body.id)) {
          return { answer: found };
        }
        const problem = paymentProblem(found.record, body, today);
        if (problem === 'not-open') throw conflict(found);
        if (problem) throw new HttpError(400, 'Bad request', { details: `payment-${problem}` });
        const { id: paymentId, note, ...rest } = body;
        const next = withPayment(found.record, {
          ...rest,
          id: paymentId,
          by,
          at,
          ...(note === undefined ? {} : { note }),
        });
        return { put: [next], answer: found };
      });
      return { ...entered(request, entry, saved), request: null };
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
      const saved = await change(request, listOf('orders', id), (list) => {
        const found = mustFind(list, id);
        const held = (found.record.payments ?? []).find((one) => one.id === paymentId);
        if (!held) throw new HttpError(404, 'Not found');
        if (held.cancelled) return { answer: found };
        const next = withPaymentCancelled(found.record, paymentId, {
          at,
          by,
          ...(body.reason === undefined ? {} : { reason: body.reason }),
        });
        return { put: [next], answer: found };
      });
      return { ...entered(request, entry, saved), request: null };
    },
  );
}
