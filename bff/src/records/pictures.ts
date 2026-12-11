import {
  type ConfigDoc,
  pictureIsValid,
  pictureKindSchema,
  type PictureKind,
  recordKeys,
  savePictureRequestSchema,
  storedPictureSchema,
} from '@credo/shared';
import { HttpError, parse } from '../errors';
import type { TenantStorage } from './records';

/** A picture as stored: the bytes as a data URL, and the phone-app icon's smaller size beside it. */
export type PictureRecord = { picture: string; small?: string };

/** The picture record of a kind with the tag it is at, or none; the record is as stored and not
 * yet read by its schema (the caller's `storedPictureOf` does that). */
export async function readPicture(storage: TenantStorage, kind: PictureKind) {
  return await storage.getRecord(recordKeys.tenant(storage.tenantId).picture(kind));
}

/** One picture written over the tag read (`null`: create only): `saved`, or `moved` where the tag
 * is no longer the record's. */
export async function writePicture(
  storage: TenantStorage,
  kind: PictureKind,
  stored: PictureRecord,
  tag: string | null,
) {
  return await storage.putRecord(recordKeys.tenant(storage.tenantId).picture(kind), stored, tag);
}

/** One picture removed over the tag read: `removed`, or `moved` where the tag is no longer the
 * record's. */
async function removePicture(storage: TenantStorage, kind: PictureKind, tag: string) {
  return await storage.removeRecord(recordKeys.tenant(storage.tenantId).picture(kind), tag);
}

/** A stored picture record's picture as the record holds it; one that does not parse is a fault of the back end, named by its kind and never by its key. The read of the company's own route and of the operator's copy. */
export function storedPictureOf(data: unknown) {
  const stored = storedPictureSchema.safeParse(data);
  if (!stored.success) throw new Error('a picture record does not parse');
  return stored.data;
}

/**
 * One picture's save or removal, the steps after the caller's check, for the company's own route
 * and the operator's: the kind (404 if unknown), the body (400), the picture's own check (an icon
 * is a PNG of its kind's side, the phone-app icon with its smaller size beside it; a size beside
 * a removal is refused), then one write or removal over the tag read; a tag that has moved is a
 * 409 holding the settings as they are now, and nothing is written.
 */
export async function savePicture(
  storage: TenantStorage,
  code: string,
  kindParam: string | undefined,
  rawBody: unknown,
  readConfig: (storage: TenantStorage, code: string) => Promise<ConfigDoc | null>,
) {
  const kind = pictureKindSchema.safeParse(kindParam);
  if (!kind.success) throw new HttpError(404, 'Not found');
  const body = parse(savePictureRequestSchema, rawBody);
  if (
    body.picture === null
      ? body.small !== undefined
      : !pictureIsValid(kind.data, body.picture, body.small)
  )
    throw new HttpError(400, 'Bad request');
  const moved =
    body.picture !== null
      ? (await writePicture(
          storage,
          kind.data,
          { picture: body.picture, ...(body.small === undefined ? {} : { small: body.small }) },
          body.version,
        )) === 'moved'
      : body.version === null
        ? (await readPicture(storage, kind.data)) !== null
        : (await removePicture(storage, kind.data, body.version)) === 'moved';
  if (moved) throw new HttpError(409, 'Conflict', { current: await readConfig(storage, code) });
}
