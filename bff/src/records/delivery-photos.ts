import {
  ATTEMPTS,
  CStorageError,
  type DeliveryPhotoRecord,
  PROOF_ASKS_MAX,
  PROOF_MAX,
  photoLinkOf,
  storedDeliveryPhotoLinkSchema,
  PHOTO_RECORD_KIND,
  PHOTOS_FULL,
  type PhotoPlace,
  type PhotoSource,
  type PlaceMissing,
  type PhotoType,
  photoObjectKey,
  recordKeys,
  stamped,
  storedPhotoRecordSchema,
  type PhotoRecord,
} from '@credo/shared';
import { HttpError } from '../errors';
import { newId } from '../ids';
import type { Actor } from './actor';
import { type Change, parsed, rewrite, type TenantStorage } from './records';

/** A delivery's photo entries as its link keeps them, in the order kept, with the link's own tag; none where
 * no address was asked for. */
async function entriesOf(storage: TenantStorage, id: string) {
  const link = await storage.getRecord(recordKeys.tenant(storage.tenantId).deliveryPhoto(id));
  if (!link) return { link: null, entries: [] as DeliveryPhotoRecord[] };
  return {
    link,
    entries: photoLinkOf(parsed(storedDeliveryPhotoLinkSchema, 'a delivery photo', link)),
  };
}

/**
 * Settles which of a delivery's asked photos it keeps, to be read before it is delivered: false where none
 * was asked for, or where a named id is no entry of its link. `ids` are the photos kept, in order; none named
 * keeps the last `PROOF_MAX` asked. With `rewriteLink` the link is written to hold just those entries in that
 * order (no write where it already does); without it (a request no longer waiting) the link is left as it is and
 * only judged.
 */
export async function keepPhotos(
  storage: TenantStorage,
  id: string,
  ids: readonly string[] | undefined,
  rewriteLink: boolean,
) {
  const key = recordKeys.tenant(storage.tenantId).deliveryPhoto(id);
  return rewrite(
    storage,
    key,
    async () => {
      const { link, entries } = await entriesOf(storage, id);
      return { tag: link?.tag ?? null, entries };
    },
    ({ entries }): Change<boolean> => {
      if (entries.length === 0) return { answer: false };
      const kept =
        ids === undefined
          ? entries.slice(-PROOF_MAX)
          : ids.map((one) => entries.find(({ photo }) => photo === one));
      if (kept.includes(undefined)) return { answer: false };
      // a photo the report names was sent: it waits for no word of its arrival
      const wanted = (kept as DeliveryPhotoRecord[]).map((one) =>
        one.pending ? arrived(one) : one,
      );
      const same =
        wanted.length === entries.length && wanted.every((one, at) => one === entries[at]);
      if (!rewriteLink || same) return { answer: true };
      return { next: { photos: wanted }, answer: true };
    },
    'the photo link moved on each of its tries',
  );
}

/** An entry as it stands once its picture is known to have arrived. */
const arrived = ({ name, photo }: DeliveryPhotoRecord): DeliveryPhotoRecord => ({ name, photo });

/** Refuses a photo past `most` (none: no limit), counting the other photos that arrived. */
function mustFit(
  entries: readonly DeliveryPhotoRecord[],
  photoId: string,
  most: number | undefined,
) {
  const others = entries.filter((one) => !one.pending && one.photo !== photoId);
  if (most !== undefined && others.length >= most) {
    throw new HttpError(400, 'Bad request', { details: PHOTOS_FULL });
  }
}

/** Marks an asked photo's picture as arrived, so that the delivery shows it; said again, nothing is written.
 * A photo nobody asked for is a 400, one past `most` too. */
export async function confirmPhoto(
  storage: TenantStorage,
  id: string,
  photoId: string,
  most: number | undefined,
) {
  const key = recordKeys.tenant(storage.tenantId).deliveryPhoto(id);
  await rewrite(
    storage,
    key,
    async () => {
      const { link, entries } = await entriesOf(storage, id);
      return { tag: link?.tag ?? null, entries };
    },
    ({ entries }): Change<null> => {
      const found = entries.find((one) => one.photo === photoId);
      if (!found) {
        throw new HttpError(400, 'Bad request', { details: 'photo: no address was asked for' });
      }
      if (!found.pending) return { answer: null };
      mustFit(entries, photoId, most);
      return {
        next: { photos: entries.map((one) => (one === found ? arrived(one) : one)) },
        answer: null,
      };
    },
    'the photo link moved on each of its tries',
  );
}

/** A photo's own record; none where nothing is held under its id. */
async function photoRecordOf(storage: TenantStorage, photo: string) {
  const stored = await storage.getRecord(recordKeys.tenant(storage.tenantId).photo(photo));
  return stored ? parsed(storedPhotoRecordSchema, 'a photo', stored) : null;
}

/** The records of these photos, by their ids, those not held left out. */
export async function keptRecords(storage: TenantStorage, photos: readonly string[]) {
  const records = [];
  for (const photo of photos) records.push(await photoRecordOf(storage, photo));
  return records.filter((record) => record !== null);
}

/** The names of a delivery's photo objects as its link keeps them, in order, each with who took the photo and
 * when, at which point and when it came, where the link names a record of the photo (a link from before the record has none).
 * None where no address was asked for. */
export async function readPhotos(storage: TenantStorage, id: string) {
  const { entries } = await entriesOf(storage, id);
  if (entries.length === 0) return null;
  const read = [];
  // An address asked for whose picture was never said to have arrived would be drawn as a broken picture.
  for (const { name, photo } of entries.filter((one) => !one.pending)) {
    const record = photo ? await photoRecordOf(storage, photo) : null;
    // Of the place only its point is answered; a record with no source is a file's.
    const place = record?.place && { lat: record.place.lat, lng: record.place.lng };
    read.push({
      name,
      receivedAt: record?.receivedAt,
      taken: record
        ? {
            by: record.by.name,
            at: record.takenAt,
            source: record.source ?? ('file' as const),
            ...(place ? { place } : {}),
          }
        : null,
    });
  }
  return read;
}

/** What a delivery's photo is filed with: where it is kept (the environment, the company's code and the
 * day in Vietnam), what it is and who sent it, and when. */
export type PhotoFiling = {
  requestId: string;
  /** The photo's own id where the phone made one (the same id again overwrites that photo); none, a new one. */
  photoId: string | undefined;
  env: string;
  code: string;
  day: string;
  type: PhotoType;
  bytes: number;
  by: Actor;
  /** The phone's clock; the back end's `receivedAt` where the page sent none. */
  takenAt: number | undefined;
  receivedAt: number;
  /** How the picture was made, and where (or why not), as the page said; kept as sent. */
  source: PhotoSource | undefined;
  place: PhotoPlace | undefined;
  /** The place in words, as the page's lookup gave them; only beside a place. */
  placeWords: string | undefined;
  placeMissing: PlaceMissing | undefined;
  /** The page says afterwards that the picture arrived: the photo is shown only then. */
  confirm?: boolean;
  /** The most photos the delivery may hold, counting those that arrived; none while it waits. */
  most?: number | undefined;
};

/**
 * The photo's own record and the delivery's link to its object, written together over what each was read
 * as, so that both stand or neither. The photo's id is the phone's own where it sent one: the same id again
 * overwrites that photo's record and entry (a send cut half way and pressed again is never a second copy), an
 * id held by another delivery's photo a 409; without one the photo gets a new id. A delivery asks for at most
 * `PROOF_ASKS_MAX` addresses (a 400). A record that moved is read again, a few times (503). Gives the object's key.
 */
export async function writePhoto(storage: TenantStorage, filing: PhotoFiling) {
  const keys = recordKeys.tenant(storage.tenantId);
  const {
    requestId,
    photoId,
    env,
    code,
    day,
    type,
    bytes,
    by,
    takenAt,
    receivedAt,
    confirm,
    most,
    ...how
  } = filing;
  const id = photoId ?? newId();
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const { link, entries } = await entriesOf(storage, requestId);
    const held = await storage.getRecord(keys.photo(id));
    const filed = held ? parsed(storedPhotoRecordSchema, 'a photo', held) : null;
    if (filed && filed.of.id !== requestId) throw new HttpError(409, 'Conflict');
    // a photo already filed keeps the name it was first filed by, whatever the day it is asked again
    const key = filed?.key ?? photoObjectKey({ env, code, kind: 'delivery', day, id, type });
    const at = entries.findIndex((one) => one.photo === id);
    if (at < 0 && entries.length >= PROOF_ASKS_MAX) {
      throw new HttpError(400, 'Bad request', { details: 'photo: too many' });
    }
    mustFit(entries, id, most);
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
      ...(how.place && how.placeWords ? { placeWords: how.placeWords } : {}),
      ...(how.placeMissing ? { placeMissing: how.placeMissing } : {}),
    };
    // a photo that arrived stays shown while it is sent again
    const pending = confirm === true && (at < 0 || entries[at].pending === true);
    const entry: DeliveryPhotoRecord = {
      name: key,
      photo: id,
      ...(pending ? { pending: true as const } : {}),
    };
    const photos = at < 0 ? [...entries, entry] : entries.map((one, i) => (i === at ? entry : one));
    const put = await storage.putRecords([
      { key: keys.photo(id), data: stamped(PHOTO_RECORD_KIND, record), ifTag: held?.tag ?? null },
      { key: keys.deliveryPhoto(requestId), data: { photos }, ifTag: link?.tag ?? null },
    ]);
    if (put !== 'moved') return key;
  }
  throw new CStorageError(412, 'the photo record moved on each of its tries');
}
