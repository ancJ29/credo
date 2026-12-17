import { can, deliveryRoutes, photoAddressRequestSchema } from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { conflict, forbidden, HttpError, parse } from '../errors';
import { entryOf, guarded, right, whoOf } from '../guard';
import { photoAddress, type PhotoStore } from '../photo-store';
import { findRequest } from '../records/deliveries';
import { readPhotoName, writePhotoName } from '../records/delivery-photos';
import { mustBeDriver } from './deliveries';
import { filedIdOf, type Deps } from './request';

/** The routes of a delivery's photo: the driver asks where to send it, the office and the driver
 * ask where to read it. The back end signs after its own checks and never touches the picture. */
export function registerDeliveryPhotoRoutes(
  app: FastifyInstance,
  { now, photoStore }: Pick<Deps, 'now'> & { photoStore: PhotoStore | null },
) {
  /** The request the route names with its version, or a 404. */
  async function mustFindRequest(request: FastifyRequest) {
    const found = await findRequest(request.storage, filedIdOf(request, 'deliveries'));
    if (!found) throw new HttpError(404, 'Not found');
    return found;
  }

  app.post(
    deliveryRoutes.photoAddress(':id'),
    guarded(right('deliveries.canDeliver'), { audit: 'delivery.photo', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const { driverId } = mustBeDriver(request);
      const body = parse(photoAddressRequestSchema, request.body);
      if (body.type !== 'image/jpeg') {
        throw new HttpError(400, 'Bad request', { details: 'type: a JPEG alone' });
      }
      const found = await mustFindRequest(request);
      const { id, driver, state } = found.record;
      if (driver.id !== driverId) throw forbidden();
      if (state !== 'waiting') throw conflict(found);
      if (!photoStore) throw new HttpError(503, 'Service unavailable');
      const name = await writePhotoName(request.storage, id);
      // The request as it stands, so the line can name its number: the memo holds neither the photo's
      // name nor its address.
      entry.saved(found.record, found.record);
      return { url: photoAddress(photoStore, name, now(), body) };
    },
  );

  // Whoever may see delivery requests, and the request's own driver: anyone else is a 403, and one
  // who may do neither is refused before anything is looked for.
  app.get(
    deliveryRoutes.photo(':id'),
    guarded(right('deliveries.canView', 'deliveries.canDeliver')),
    async (request) => {
      const who = whoOf(request);
      const office = can(who, 'deliveries.canView');
      const { record: found } = await mustFindRequest(request);
      if (!office && found.driver.id !== who.employeeId) throw forbidden();
      const name =
        found.state === 'delivered' ? await readPhotoName(request.storage, found.id) : null;
      if (!name) throw new HttpError(404, 'Not found');
      if (!photoStore) throw new HttpError(503, 'Service unavailable');
      return { url: photoAddress(photoStore, name, now()) };
    },
  );
}
