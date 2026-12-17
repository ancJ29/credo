import {
  type ConfigDoc,
  type PictureKind,
  recordKeys,
  type SavePictureRequest,
  storedPictureSchema,
} from '@credo/shared';
import { conflict } from '../errors';
import { parsed, type TenantStorage } from './records';

/** A picture as stored: the bytes as a data URL, and the phone-app icon's smaller size beside it. */
export type PictureRecord = { picture: string; small?: string };

/** The picture record of a kind with the tag it is at, or none; the record is as stored and not
 * yet read by its schema (the caller's `storedPictureOf` does that). */
export async function readPicture(storage: TenantStorage, kind: PictureKind) {
  return await storage.getRecord(recordKeys.tenant(storage.tenantId).picture(kind));
}

/** One picture written over the tag read (`null`: create only): `saved`, or `moved` where the tag
 * is no longer the record's. */
async function writePicture(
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
  return parsed(storedPictureSchema, 'a picture', { data });
}

/**
 * One picture's save or removal, the steps after the caller's checks, for the company's own route
 * and the operator's: the kind and the body are parsed and judged by the caller (a 404, a 400), then
 * one write or removal over the tag read; a tag that has moved is a 409 holding the settings as
 * they are now, and nothing is written.
 */
export async function savePicture(
  storage: TenantStorage,
  code: string,
  kind: PictureKind,
  body: SavePictureRequest,
  readConfig: (storage: TenantStorage, code: string) => Promise<ConfigDoc | null>,
) {
  const moved =
    body.picture !== null
      ? (await writePicture(
          storage,
          kind,
          { picture: body.picture, ...(body.small === undefined ? {} : { small: body.small }) },
          body.version,
        )) === 'moved'
      : body.version === null
        ? (await readPicture(storage, kind)) !== null
        : (await removePicture(storage, kind, body.version)) === 'moved';
  if (moved) throw conflict(await readConfig(storage, code));
}
