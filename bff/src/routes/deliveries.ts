import {
  ATTEMPTS,
  can,
  cancelRequestSchema,
  dayCopy,
  type DeliveryRequest,
  deliverSentRequestSchema,
  deliveryRoutes,
  filledFrom,
  orderSchema,
  recordKeys,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { declare, personOf } from '../audit';
import { conflict, HttpError, parse } from '../errors';
import { cancelledRequest, deliveriesOf, freeOrder } from '../records/deliveries';
import { CUSTOMER_LIST } from '../records/lists';
import { parsed, type TenantStorage } from '../records/records';
import { change, mustFind, readWhole, saveOver, type Step, type Whole } from '../records/whole';
import { registerListCopy } from './copies';
import { dayAndIdOf, dayOf, type Deps, paramsOf } from './request';

export const forbidden = () => new HttpError(403, 'Forbidden');

/** The signed-in driver: allowed to deliver, and a person (a root with no person holds none, so it is a
 * 403; the owner is a root with one, and delivers). */
export async function mustBeDriver(
  { signedIn, mustCan }: Pick<Deps, 'signedIn' | 'mustCan'>,
  request: FastifyRequest,
) {
  const who = await signedIn(request);
  mustCan(who, 'deliveries.canDeliver');
  if (!who.employeeId) throw forbidden();
  return { driverId: who.employeeId, who };
}

/** A waiting request taken to what `next` makes of it, over the version read (`saveOver`): one that no
 * longer waits is a 409 as it is now, unless it already stands as this act leaves it. */
function settled(
  list: Whole<DeliveryRequest>,
  id: string,
  version: string,
  next: (found: DeliveryRequest) => DeliveryRequest,
) {
  const found = mustFind(list, id);
  if (found.v === version && found.record.state !== 'waiting') throw conflict(found);
  return saveOver(list, id, version, next);
}

/** The delivery requests' routes: a day's copy, the same for everybody of the company, and a request
 * delivered by its own driver or cancelled by the office. Each act writes the request first and then its
 * order, so a stop between leaves an order that reads as it should (`asShown`, `orders.ts`), and the act
 * pressed again writes the order. */
export function registerDeliveryRoutes(app: FastifyInstance, deps: Deps) {
  const { now, forClient, signedIn, mustCan } = deps;

  registerListCopy(app, deps, dayCopy('deliveries', ':day'), (request) =>
    deliveriesOf(dayOf(request)),
  );

  /** One request changed in its day's list, and the request's entry: none where nothing was written. */
  async function settle(
    request: FastifyRequest,
    entry: ReturnType<typeof declare>,
    step: (
      list: Whole<DeliveryRequest>,
    ) => Step<DeliveryRequest, Whole<DeliveryRequest>['records'][0]>,
  ) {
    const { answer, put, copy } = await change(
      request,
      deliveriesOf(dayAndIdOf(request).day),
      step,
    );
    const [doc = answer] = put;
    if (doc === answer) request.audit = [];
    else entry.saved(answer.record, doc.record);
    return { ...doc, copy };
  }

  app.post(
    deliveryRoutes.deliver(':day', ':id'),
    { ...forClient, config: { audit: 'delivery.deliver' } },
    async (request) => {
      const { driverId, who } = await mustBeDriver(deps, request);
      const entry = declare(request, personOf(who), paramsOf(request).id);
      const body = parse(deliverSentRequestSchema, request.body);
      const { day, id } = dayAndIdOf(request);
      const { storage } = request;
      // The photo was asked for first, a record of its name: none, and no picture was sent, so the
      // request stays waiting. A driver who may see and change customers fixes where the delivery went:
      // its copy's empty phone and address are filled from the customer's record as it is now. Any other
      // driver's is written as is.
      const photo = await storage.getRecord(
        recordKeys.tenant(storage.tenantId).deliveryPhoto(day, id),
      );
      const fills = can(who, 'customers.canView') && can(who, 'customers.canEdit');
      const customers = fills ? (await readWhole(storage, CUSTOMER_LIST)).records : [];
      const saved = await settle(request, entry, (list) => {
        if (mustFind(list, id).record.driver.id !== driverId) throw forbidden();
        const step = settled(list, id, body.version, (found) => ({
          ...found,
          customer: filledFrom(
            found.customer,
            customers.find(({ record }) => record.id === found.customer.id)?.record,
          ),
          state: 'delivered',
          deliveredAt: found.deliveredAt ?? now(),
        }));
        if (!photo) {
          throw new HttpError(400, 'Bad request', { details: 'photo: no address was asked for' });
        }
        return step;
      });
      await fulfilOrder(storage, saved.record);
      return saved;
    },
  );

  app.post(
    deliveryRoutes.cancel(':day', ':id'),
    { ...forClient, config: { audit: 'delivery.cancel' } },
    async (request) => {
      const who = await signedIn(request);
      const entry = declare(request, personOf(who), paramsOf(request).id);
      mustCan(who, 'deliveries.canDelete');
      const body = parse(cancelRequestSchema, request.body);
      const { id } = dayAndIdOf(request);
      const saved = await settle(request, entry, (list) =>
        settled(list, id, body.version, cancelledRequest),
      );
      await freeOrder(request.storage, saved.record);
      return saved;
    },
  );
}

/** The order of a delivered request fulfilled while it is confirmed and still names this request, read
 * again when it moved; after a few tries it is left, and still reads fulfilled. */
async function fulfilOrder(storage: TenantStorage, { id, order }: DeliveryRequest) {
  const key = recordKeys.tenant(storage.tenantId).order(order.day, order.id);
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const found = await storage.getRecord(key);
    if (!found) return;
    const named = parsed(orderSchema, 'an order', found);
    if (named.state !== 'confirmed' || named.request?.id !== id) return;
    const put = await storage.putRecord(key, { ...named, state: 'fulfilled' }, found.tag);
    if (put !== 'moved') return;
  }
}
