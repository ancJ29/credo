import {
  can,
  correctable,
  deliveryRoutes,
  type Order,
  orderPhotoAddressRequestSchema,
  orderRoutes,
  photoSentRequestSchema,
  vietnamDay,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { forbidden, HttpError, parse } from '../errors';
import { entryOf, guarded, right, whoOf } from '../guard';
import { photoAddress, type PhotoStore } from '../photo-store';
import { actorOf } from '../records/actor';
import { findRequest } from '../records/deliveries';
import { findFiled } from '../records/filed';
import { arrivedPhotos, filePhoto, markArrived } from '../records/order-photos';
import { photoSources } from '../records/photo-age';
import type { TenantStorage } from '../records/records';
import { mustTakeMessage } from '../records/orders';
import { codeOf, filedIdOf, type Deps } from './request';

/** Whether this person may send a photo of this order, as it stands now: a draft's by whoever may edit orders or made
 * it (`madeBy`), a confirmed one's, while it may still be corrected, by whoever may edit orders. Refuses the others, and
 * answers what holds the photo's id to the order: a draft names it first, a correction names it after. */
async function mustSendPhoto(request: FastifyRequest, order: Order) {
  const who = whoOf(request);
  const edits = can(who, 'orders.canEdit');
  if (order.state === 'draft') {
    if (!edits && !(who.employeeId && order.madeBy === who.employeeId)) throw forbidden();
    return (id: string) => {
      if (!order.message?.photos?.includes(id)) {
        throw new HttpError(400, 'Bad request', { details: 'a photo the draft names' });
      }
    };
  }
  if (!edits) throw forbidden();
  const link = order.request;
  const live = link ? (await findRequest(request.storage, link.id))?.record : undefined;
  if (!correctable(order, live)) {
    throw new HttpError(400, 'Bad request', { details: 'an order that may still be corrected' });
  }
  return () => undefined;
}

/** The routes of the photos of what a customer sent: whoever writes an order asks where to send each one its draft or
 * its correction names and says once it arrived; whoever may read the order, or the note that carries its message, asks where to read them.
 * The back end signs after its own checks and never touches the picture. An address lives five minutes and is logged and
 * kept nowhere; whoever was given one may write over its object until it ends, the photo's arrival notwithstanding. */
export function registerOrderPhotoRoutes(
  app: FastifyInstance,
  {
    now,
    dateNow,
    photoStore,
    envName,
  }: Pick<Deps, 'now'> & {
    dateNow: () => number;
    photoStore: PhotoStore | null;
    envName: string;
  },
) {
  const writes = right('orders.canCreate', 'orders.canEdit');

  /** Where the arrived ones among `ids` are read from; no store is needed where there is none to sign. */
  async function read(storage: TenantStorage, orderId: string, ids: readonly string[]) {
    const arrived = await arrivedPhotos(storage, orderId, ids);
    if (arrived.length > 0 && !photoStore) throw new HttpError(503, 'Service unavailable');
    const at = { today: vietnamDay(dateNow()), now: now() };
    return { photos: await photoSources(storage, photoStore, arrived, at) };
  }

  app.post(
    orderRoutes.photoAddress(':id'),
    guarded(writes, { audit: 'order.photo', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(orderPhotoAddressRequestSchema, request.body);
      const id = filedIdOf(request, 'orders');
      const { record: order } = await findFiled(request.storage, 'orders', id);
      const mustName = await mustSendPhoto(request, order);
      // An order that holds no message takes its first photo only where the company takes orders by one.
      if (!order.message) {
        await mustTakeMessage(request.storage, { message: { photos: [body.id] } }, order);
      }
      if (!photoStore) throw new HttpError(503, 'Service unavailable');
      const name = await filePhoto(
        request.storage,
        {
          orderId: order.id,
          id: body.id,
          env: envName,
          code: codeOf(request),
          day: vietnamDay(dateNow()),
          type: body.type,
          bytes: body.bytes,
          by: await actorOf(request),
          receivedAt: now(),
        },
        // A draft takes only a photo it names; a correction's is named by its save, which holds the most there may be.
        () => mustName(body.id),
      );
      entry.saved(order, order);
      return { url: photoAddress(photoStore, name, now(), body) };
    },
  );

  app.post(
    orderRoutes.photoSent(':id'),
    guarded(writes, { exempt: 'marks a photo whose ask is already entered as arrived' }),
    async (request) => {
      const body = parse(photoSentRequestSchema, request.body);
      const id = filedIdOf(request, 'orders');
      const { record: order } = await findFiled(request.storage, 'orders', id);
      (await mustSendPhoto(request, order))(body.id);
      await markArrived(request.storage, id, body.id);
      return {};
    },
  );

  app.get(orderRoutes.photos(':id'), guarded(right('orders.canView')), async (request) => {
    const id = filedIdOf(request, 'orders');
    const { record } = await findFiled(request.storage, 'orders', id);
    return read(request.storage, record.id, record.message?.photos ?? []);
  });

  /** A note's photos are read as the note is: by the office, or by the driver it is given to now. */
  async function notePhotos(request: FastifyRequest) {
    const who = whoOf(request);
    const found = await findRequest(request.storage, filedIdOf(request, 'deliveries'));
    if (!found) throw new HttpError(404, 'Not found');
    const { record } = found;
    if (!can(who, 'deliveries.canView') && record.driver.id !== who.employeeId) throw forbidden();
    // a note given with lines holds no message, and names none
    return read(request.storage, record.order.id, record.message?.photos ?? []);
  }

  app.get(
    deliveryRoutes.messagePhotos(':id'),
    guarded(right('deliveries.canView', 'deliveries.canDeliver')),
    notePhotos,
  );
}
