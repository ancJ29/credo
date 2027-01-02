import {
  can,
  DAY_CLOSED,
  deliveryRoutes,
  photoAddressRequestSchema,
  photoSentRequestSchema,
  PROOF_MAX,
  vietnamDay,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { forbidden, HttpError, parse } from '../errors';
import { actorOf } from '../records/actor';
import { entryOf, guarded, right, whoOf } from '../guard';
import { photoAddress, type PhotoStore } from '../photo-store';
import { closedDayOf } from '../records/closed-days';
import { findRequest } from '../records/deliveries';
import { confirmPhoto, readPhotos, writePhoto } from '../records/delivery-photos';
import { photoSources } from '../records/photo-age';
import { mustBeDriver } from './deliveries';
import { codeOf, filedIdOf, type Deps } from './request';

const DAY_MS = 24 * 60 * 60 * 1000;
const AHEAD_MS = 5 * 60 * 1000;

/** The time the phone gave the picture, kept only from a day before the back end's own time to five minutes
 * after it (a phone's clock may be wrong); otherwise the back end's own time. */
function takenWithin(takenAt: number | undefined, receivedAt: number) {
  return takenAt !== undefined && takenAt >= receivedAt - DAY_MS && takenAt <= receivedAt + AHEAD_MS
    ? takenAt
    : receivedAt;
}

/** The routes of a delivery's photo: its driver asks where to send it, while the delivery waits, once it is
 * cancelled (what they met at the door, often sent after they reported it) or delivered (until that day is
 * closed for them), and says once it arrived; the office and the driver ask where to read it. The back end signs after its own checks and never touches the picture. */
export function registerDeliveryPhotoRoutes(
  app: FastifyInstance,
  {
    now,
    dateNow,
    photoStore,
    envName,
  }: Pick<Deps, 'now'> & {
    /** The clock the day a photo is filed under is read from (`TODAY_FIXED_TIME` where a stack holds it). */
    dateNow: () => number;
    photoStore: PhotoStore | null;
    envName: string;
  },
) {
  /** The request the route names with its version, or a 404. */
  async function mustFindRequest(request: FastifyRequest) {
    const found = await findRequest(request.storage, filedIdOf(request, 'deliveries'));
    if (!found) throw new HttpError(404, 'Not found');
    return found;
  }

  /** The most photos a delivery in this state holds: none while it waits, where the report names the ones kept. */
  const mostOf = (state: string) => (state === 'waiting' ? undefined : PROOF_MAX);

  app.post(
    deliveryRoutes.photoAddress(':id'),
    guarded(right('deliveries.canDeliver'), { audit: 'delivery.photo', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const { driverId } = mustBeDriver(request);
      const body = parse(photoAddressRequestSchema, request.body);
      const found = await mustFindRequest(request);
      const { id, driver, state, day } = found.record;
      if (driver.id !== driverId) throw forbidden();
      // A delivered one takes what was forgotten until its day is closed for its driver.
      if (state === 'delivered' && (await closedDayOf(request.storage, day, driverId))) {
        throw new HttpError(400, 'Bad request', { details: DAY_CLOSED });
      }
      if (!photoStore) throw new HttpError(503, 'Service unavailable');
      const receivedAt = now();
      // Who took it is the session's person, as their record says now, never anything the phone sent.
      const name = await writePhoto(request.storage, {
        requestId: id,
        photoId: body.id,
        env: envName,
        code: codeOf(request),
        day: vietnamDay(dateNow()),
        type: body.type,
        bytes: body.bytes,
        by: await actorOf(request),
        takenAt: takenWithin(body.takenAt, receivedAt),
        receivedAt,
        source: body.source,
        place: body.place,
        placeWords: body.placeWords,
        placeMissing: body.placeMissing,
        confirm: body.confirm === true,
        most: mostOf(state),
      });
      // The request as it stands, so the line can name its number: the memo holds neither the photo's
      // name nor its address.
      entry.saved(found.record, found.record);
      return { url: photoAddress(photoStore, name, now(), body) };
    },
  );

  // The driver's word that an asked photo's picture arrived. It changes which photos are shown and nothing
  // else; the ask before it is what the history keeps.
  app.post(
    deliveryRoutes.photoSent(':id'),
    guarded(right('deliveries.canDeliver'), {
      exempt: 'marks a photo whose ask is already entered as arrived',
    }),
    async (request) => {
      const { driverId } = mustBeDriver(request);
      const body = parse(photoSentRequestSchema, request.body);
      const { record } = await mustFindRequest(request);
      if (record.driver.id !== driverId) throw forbidden();
      await confirmPhoto(request.storage, record.id, body.id, mostOf(record.state));
      return {};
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
      const photos = found.state === 'waiting' ? null : await readPhotos(request.storage, found.id);
      // one that no longer waits and was never photographed has none; a waiting one shows none at all
      if (!photos && found.state === 'waiting') throw new HttpError(404, 'Not found');
      const closed =
        found.state === 'delivered' &&
        found.driver.id === who.employeeId &&
        (await closedDayOf(request.storage, found.day, found.driver.id)) !== undefined;
      if (photos && !photoStore) throw new HttpError(503, 'Service unavailable');
      return {
        photos: await photoSources(
          request.storage,
          photoStore,
          (photos ?? []).map(({ name, receivedAt, taken }) => ({
            name,
            receivedAt,
            ...(taken ? { taken } : {}),
          })),
          { today: vietnamDay(dateNow()), now: now() },
        ),
        ...(closed ? { closed: true as const } : {}),
      };
    },
  );
}
