import {
  closeDayRequestSchema,
  type DeliveryRequest,
  driverDay,
  gapOf,
  idSchema,
  type Reconciliation,
  reconciliationRoutes,
  sameIds,
} from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { declare, personOf } from '../audit';
import { conflict, HttpError, parse } from '../errors';
import { cancelledRequest, closedDay, deliveriesOf } from '../records/deliveries';
import { freeOrders } from '../records/orders';
import { readEmployee } from '../records/staff-list';
import { change, type Step, type Whole } from '../records/whole';
import { dayOf, type Deps, paramsOf } from './request';

const notFound = () => new HttpError(404, 'Not found');

/** The drivers' days closed. A day is closed once per driver: the delivered requests it covers are
 * summed here from the day's list, never taken from the page, and the page names the requests it showed
 * so that a day which moved since closes nothing (409). One closed already over the same requests and cash
 * is the close pressed again after its answer was lost, and is answered as it stands. One write of the
 * day's list closes it: the driver's requests still waiting are cancelled in it and the closed day added.
 * Their orders are freed after it, one write an order day, as the request's own cancel does: a stop
 * between leaves orders that name a cancelled request, which read as having none. */
export function registerReconciliationRoutes(app: FastifyInstance, deps: Deps) {
  const { now, forClient, signedIn, mustCan } = deps;

  app.post(
    reconciliationRoutes.close(':day', ':driverId'),
    { ...forClient, config: { audit: 'reconciliation.close' } },
    async (request) => {
      const who = await signedIn(request);
      const entry = declare(request, personOf(who), paramsOf(request).driverId);
      mustCan(who, 'deliveries.canEdit');
      const body = parse(closeDayRequestSchema, request.body);
      const day = dayOf(request);
      const { driverId } = paramsOf(request);
      if (!idSchema.safeParse(driverId).success) throw notFound();
      // The closer is read before the write: a person whose record has gone since the sign-in closes
      // nothing (the root alone has no record), so the day is never signed with the root's shape and
      // another's name.
      const person = who.employeeId ? await readEmployee(request.storage, who.employeeId) : null;
      if (who.employeeId && !person) throw new HttpError(401, 'Unauthorized');
      type Closing = { closed: Reconciliation; waiting: DeliveryRequest[] | null };
      const closing = (list: Whole<DeliveryRequest>): Step<DeliveryRequest, Closing> => {
        const requests = list.records.map(({ record }) => record);
        const driver = requests.find((one) => one.driver.id === driverId)?.driver;
        if (!driver) throw notFound();
        const figures = driverDay(requests, driverId);
        const shown = {
          delivered: figures.delivered.map(({ id }) => id),
          waiting: figures.waiting.map(({ id }) => id),
        };
        const already = closedDay(list, driverId) ?? null;
        if (
          already?.handedIn === body.handedIn &&
          sameIds(
            body.delivered,
            already.requests.map(({ id }) => id),
          )
        ) {
          return { answer: { closed: already, waiting: null } };
        }
        // A day closed otherwise, or another set of requests than the page showed, closes nothing.
        if (
          already ||
          !sameIds(body.delivered, shown.delivered) ||
          !sameIds(body.waiting, shown.waiting)
        ) {
          throw conflict({ ...shown, reconciliation: already });
        }
        if (figures.tooLarge) {
          throw new HttpError(400, 'Bad request', {
            details: 'a day that adds up to the most or less',
          });
        }
        const closed: Reconciliation = {
          day,
          driver,
          requests: figures.delivered.map(({ id, number, total }) => ({ id, number, total })),
          toCollect: figures.toCollect,
          handedIn: body.handedIn,
          difference: gapOf(figures.toCollect, body.handedIn),
          closedBy: person
            ? { id: person.id, code: person.code, name: person.name }
            : { id: null, code: null, name: who.name },
          closedAt: now(),
        };
        return {
          put: figures.waiting.map(cancelledRequest),
          close: closed,
          answer: { closed, waiting: figures.waiting },
        };
      };
      const { closed, waiting } = (await change(request, deliveriesOf(day), closing)).answer;
      if (!waiting) {
        request.audit = []; // nothing was written
        return closed;
      }
      // The cancelled waiting requests ride in the memo, each with its state before and after: the
      // close cancels them and frees their orders, and no other entry names them.
      const cancelled = (state: string) => waiting.map(({ id }) => ({ id, state }));
      entry.saved(
        { cancelled: cancelled('waiting') },
        { ...closed, cancelled: cancelled('cancelled') },
      );
      await freeOrders(request, waiting);
      return closed;
    },
  );
}
