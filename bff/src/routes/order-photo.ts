import {
  can,
  deliveryRoutes,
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
import type { TenantStorage } from '../records/records';
import { codeOf, filedIdOf, type Deps } from './request';

/** The routes of the photos of what a customer sent: whoever writes an order asks where to send each one its draft names
 * and says once it arrived; whoever may read the order, or the note that carries its message, asks where to read them.
 * The back end signs after its own checks and never touches the picture. An address lives five minutes and is logged and
 * kept nowhere. */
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

  /** The addresses the arrived ones among `ids` are read from; no store is needed where there is none to sign. */
  async function read(storage: TenantStorage, orderId: string, ids: readonly string[]) {
    const arrived = await arrivedPhotos(storage, orderId, ids);
    if (arrived.length > 0 && !photoStore) throw new HttpError(503, 'Service unavailable');
    return {
      photos: arrived.map(({ id, name }) => ({ id, url: photoAddress(photoStore!, name, now()) })),
    };
  }

  app.post(
    orderRoutes.photoAddress(':id'),
    guarded(writes, { audit: 'order.photo', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(orderPhotoAddressRequestSchema, request.body);
      const id = filedIdOf(request, 'orders');
      const { record: order } = await findFiled(request.storage, 'orders', id);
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
        // Only a photo the draft names, so no order gathers more than its message may hold.
        () => {
          if (order.state !== 'draft' || !order.message?.photos?.includes(body.id)) {
            throw new HttpError(400, 'Bad request', { details: 'a photo the draft names' });
          }
        },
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
      await findFiled(request.storage, 'orders', id);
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
