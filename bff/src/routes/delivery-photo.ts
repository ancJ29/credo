import {
  ATTEMPTS,
  can,
  deliveryPhotoRecordSchema,
  deliveryRoutes,
  photoAddressRequestSchema,
  recordKeys,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { conflict, HttpError, parse } from '../errors';
import { entryOf, guarded, right, whoOf } from '../guard';
import { photoAddress, type PhotoStore } from '../photo-store';
import { parsed, type TenantStorage } from '../records/records';
import { findRequest } from '../records/deliveries';
import { forbidden, mustBeDriver } from './deliveries';
import { dayAndIdOf, type Deps } from './request';

/** The routes of a delivery's photo: the driver asks where to send it, the office and the driver
 * ask where to read it. The back end signs after its own checks and never touches the picture. */
export function registerDeliveryPhotoRoutes(
  app: FastifyInstance,
  { now, photoStore }: Pick<Deps, 'now'> & { photoStore: PhotoStore | null },
) {
  /** The request the route names with its version, or a 404. */
  async function mustFindRequest(request: FastifyRequest) {
    const { day, id } = dayAndIdOf(request);
    const found = await findRequest(request.storage, day, id);
    if (!found) throw new HttpError(404, 'Not found');
    return found;
  }

  /** The photo's record, its object's name, written over any an earlier try left: a record that moved
   * is read again, a few times. */
  async function writeName(storage: TenantStorage, day: string, id: string) {
    const key = recordKeys.tenant(storage.tenantId).deliveryPhoto(day, id);
    const name = recordKeys.tenant(storage.tenantId).deliveryPhotoObject(day, id);
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      const held = await storage.getRecord(key);
      if ((await storage.putRecord(key, { name }, held?.tag ?? null)) !== 'moved') return name;
    }
    throw new HttpError(503, 'Service unavailable');
  }

  app.post(
    deliveryRoutes.photoAddress(':day', ':id'),
    guarded(right('deliveries.canDeliver'), { audit: 'delivery.photo', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const { driverId } = mustBeDriver(request);
      const body = parse(photoAddressRequestSchema, request.body);
      if (body.type !== 'image/jpeg') {
        throw new HttpError(400, 'Bad request', { details: 'type: a JPEG alone' });
      }
      const found = await mustFindRequest(request);
      const { day, id, driver, state } = found.record;
      if (driver.id !== driverId) throw forbidden();
      if (state !== 'waiting') throw conflict(found);
      if (!photoStore) throw new HttpError(503, 'Service unavailable');
      const name = await writeName(request.storage, day, id);
      // The request as it stands, so the line can name its number: the memo holds neither the photo's
      // name nor its address.
      entry.saved(found.record, found.record);
      return { url: photoAddress(photoStore, name, now(), body) };
    },
  );

  // Whoever may see delivery requests, and the request's own driver: anyone else is a 403, and one
  // who may do neither is refused before anything is looked for.
  app.get(
    deliveryRoutes.photo(':day', ':id'),
    guarded(right('deliveries.canView', 'deliveries.canDeliver')),
    async (request) => {
      const who = whoOf(request);
      const office = can(who, 'deliveries.canView');
      const { record: found } = await mustFindRequest(request);
      if (!office && found.driver.id !== who.employeeId) throw forbidden();
      const stored =
        found.state === 'delivered'
          ? await request.storage.getRecord(
              recordKeys.tenant(request.tenantId).deliveryPhoto(found.day, found.id),
            )
          : null;
      if (!stored) throw new HttpError(404, 'Not found');
      const record = parsed(deliveryPhotoRecordSchema, 'a delivery photo', stored);
      if (!photoStore) throw new HttpError(503, 'Service unavailable');
      return { url: photoAddress(photoStore, record.name, now()) };
    },
  );
}
