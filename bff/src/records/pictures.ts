import { recordKeys, type PictureKind } from '@credo/shared';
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
export async function removePicture(storage: TenantStorage, kind: PictureKind, tag: string) {
  return await storage.removeRecord(recordKeys.tenant(storage.tenantId).picture(kind), tag);
}
