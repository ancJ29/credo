import {
  ATTEMPTS,
  CStorageError,
  type Order,
  PHOTO_ARRIVED,
  PHOTO_RECORD_KIND,
  photoObjectKey,
  type PhotoRecord,
  type PhotoType,
  PHOTOS_UNSENT,
  recordKeys,
  stamped,
  storedPhotoRecordSchema,
} from '@credo/shared';
import { HttpError } from '../errors';
import type { Actor } from './actor';
import { parsed, type TenantStorage } from './records';

/** A photo's record as it stands, with its tag; none where no address was ever asked under the id. A record of anything
 * but `orderId` is a 404: one order's photo is never another's. */
async function photoOf(storage: TenantStorage, orderId: string, id: string) {
  const held = await storage.getRecord(recordKeys.tenant(storage.tenantId).photo(id));
  if (!held) return { tag: null, record: null };
  const record = parsed(storedPhotoRecordSchema, 'a photo', held);
  if (record.of.id !== orderId) throw new HttpError(404, 'Not found');
  return { tag: held.tag, record };
}

/** What an order's photo is filed with. */
export type OrderPhotoFiling = {
  orderId: string;
  /** The id the order's message names. */
  id: string;
  env: string;
  code: string;
  /** The day in Vietnam, where the object is filed. */
  day: string;
  type: PhotoType;
  bytes: number;
  by: Actor;
  receivedAt: number;
};

/**
 * The record of a photo about to be sent, `pending` until the page says it arrived. One already there is written again
 * over what it was read as, under the key it has; one that arrived is given no new address (409),
 * though the one already given writes until it expires. `mayFile` is asked only
 * once the record is known to be this order's and not arrived, and throws where the order takes no photo of this id.
 * Gives the object's key.
 */
export async function filePhoto(
  storage: TenantStorage,
  filing: OrderPhotoFiling,
  mayFile: () => void,
) {
  const { orderId, id, env, code, day, type, bytes, by, receivedAt } = filing;
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const { tag, record } = await photoOf(storage, orderId, id);
    if (record && !record.pending) {
      throw new HttpError(409, 'Conflict', { details: PHOTO_ARRIVED });
    }
    mayFile();
    const key = record?.key ?? photoObjectKey({ env, code, kind: 'order', day, id, type });
    const next: PhotoRecord = {
      id,
      kind: 'order',
      of: { kind: 'orders', id: orderId },
      key,
      type,
      bytes,
      by,
      takenAt: receivedAt,
      receivedAt,
      pending: true,
    };
    const put = await storage.putRecords([
      {
        key: recordKeys.tenant(storage.tenantId).photo(id),
        data: stamped(PHOTO_RECORD_KIND, next),
        ifTag: tag,
      },
    ]);
    if (put !== 'moved') return key;
  }
  throw new CStorageError(412, 'the photo record moved on each of its tries');
}

/** Marks an asked photo's picture as arrived; said again, nothing is written. One nobody asked for is a 400. */
export async function markArrived(storage: TenantStorage, orderId: string, id: string) {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const { tag, record } = await photoOf(storage, orderId, id);
    if (!record) {
      throw new HttpError(400, 'Bad request', { details: 'photo: no address was asked for' });
    }
    if (!record.pending) return;
    const { pending: _was, ...arrived } = record;
    const put = await storage.putRecords([
      {
        key: recordKeys.tenant(storage.tenantId).photo(id),
        data: stamped(PHOTO_RECORD_KIND, arrived),
        ifTag: tag,
      },
    ]);
    if (put !== 'moved') return;
  }
  throw new CStorageError(412, 'the photo record moved on each of its tries');
}

/** Those of `ids` that arrived and are photos of this order, each with its object's key, in the order named. */
export async function arrivedPhotos(
  storage: TenantStorage,
  orderId: string,
  ids: readonly string[],
) {
  const keys = recordKeys.tenant(storage.tenantId);
  const found = await Promise.all(
    ids.map(async (id) => {
      const held = await storage.getRecord(keys.photo(id));
      const record = held ? parsed(storedPhotoRecordSchema, 'a photo', held) : null;
      return record && record.of.id === orderId && !record.pending
        ? [{ id, name: record.key }]
        : [];
    }),
  );
  return found.flat();
}

/** An order naming a photo that has not arrived is never confirmed: whoever prepares it would miss a picture. */
export async function mustHaveArrived(storage: TenantStorage, order: Order) {
  const ids = order.message?.photos ?? [];
  if ((await arrivedPhotos(storage, order.id, ids)).length < ids.length) {
    throw new HttpError(400, 'Bad request', { details: PHOTOS_UNSENT });
  }
}
