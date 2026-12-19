import {
  ATTEMPTS,
  CStorageError,
  deliveryPhotoRecordSchema,
  PHOTO_RECORD_KIND,
  type PhotoPlace,
  type PhotoSource,
  type PlaceMissing,
  type PhotoType,
  photoObjectKey,
  recordKeys,
  stamped,
  storedOf,
  storedPhotoRecordSchema,
  type PhotoRecord,
} from '@credo/shared';
import { newId } from '../ids';
import type { Actor } from './actor';
import { parsed, type TenantStorage } from './records';

/** The link as it is read back: a field a later version added is kept, so a way back still shows the photo. */
const storedLinkSchema = storedOf(deliveryPhotoRecordSchema);

/** Whether a delivery has had a photo's address asked for: its link to the photo's object is there. */
export async function hasPhotoRecord(storage: TenantStorage, id: string) {
  return (await storage.getRecord(recordKeys.tenant(storage.tenantId).deliveryPhoto(id))) !== null;
}

/** The name of a delivery's photo object as its link keeps it, with who took the photo and when where the
 * link names a record of the photo (a link from before the record has none). None where no address was asked
 * for. */
export async function readPhoto(storage: TenantStorage, id: string) {
  const keys = recordKeys.tenant(storage.tenantId);
  const link = await storage.getRecord(keys.deliveryPhoto(id));
  if (!link) return null;
  const { name, photo } = parsed(storedLinkSchema, 'a delivery photo', link);
  const stored = photo ? await storage.getRecord(keys.photo(photo)) : null;
  const record = stored ? parsed(storedPhotoRecordSchema, 'a photo', stored) : null;
  // The place is in the record and in no answer; a record with no source is a file's.
  return {
    name,
    taken: record
      ? { by: record.by.name, at: record.takenAt, source: record.source ?? ('file' as const) }
      : null,
  };
}

/** What a delivery's photo is filed with: where it is kept (the environment, the company's code and the
 * day in Vietnam), what it is and who sent it, and when. */
export type PhotoFiling = {
  requestId: string;
  env: string;
  code: string;
  day: string;
  type: PhotoType;
  bytes: number;
  by: Actor;
  /** The phone's clock; the back end's `receivedAt` where the page sent none. */
  takenAt: number | undefined;
  receivedAt: number;
  /** How the picture was made, and where (or why not), as the page said; kept as sent, shown to no one. */
  source: PhotoSource | undefined;
  place: PhotoPlace | undefined;
  placeMissing: PlaceMissing | undefined;
};

/**
 * The photo's own record and the delivery's link to its object, written together over what each was read
 * as, so that both stand or neither. A retry on the day the link's photo was filed keeps the photo's id
 * (the same object, the record taking the newest shot); on another day, or with no photo before it, the
 * photo gets a new id. A record that moved is read again, a few times (503). Gives the object's key.
 */
export async function writePhoto(storage: TenantStorage, filing: PhotoFiling) {
  const keys = recordKeys.tenant(storage.tenantId);
  const { requestId, env, code, day, type, bytes, by, takenAt, receivedAt, ...how } = filing;
  const objectOf = (id: string) => photoObjectKey({ env, code, kind: 'delivery', day, id, type });
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const link = await storage.getRecord(keys.deliveryPhoto(requestId));
    const before = link ? parsed(storedLinkSchema, 'a delivery photo', link) : null;
    const prior = before?.photo;
    const id = prior !== undefined && objectOf(prior) === before?.name ? prior : newId();
    const same = id === prior;
    const key = objectOf(id);
    const held = same ? await storage.getRecord(keys.photo(id)) : null;
    const record: PhotoRecord = {
      id,
      kind: 'delivery',
      of: { kind: 'deliveries', id: requestId },
      key,
      type,
      bytes,
      by,
      takenAt: takenAt ?? receivedAt,
      receivedAt,
      ...(how.source ? { source: how.source } : {}),
      ...(how.place ? { place: how.place } : {}),
      ...(how.placeMissing ? { placeMissing: how.placeMissing } : {}),
    };
    const put = await storage.putRecords([
      { key: keys.photo(id), data: stamped(PHOTO_RECORD_KIND, record), ifTag: held?.tag ?? null },
      {
        key: keys.deliveryPhoto(requestId),
        data: { name: key, photo: id },
        ifTag: link?.tag ?? null,
      },
    ]);
    if (put !== 'moved') return key;
  }
  throw new CStorageError(412, 'the photo record moved on each of its tries');
}
