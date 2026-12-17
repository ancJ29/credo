import { deliveryPhotoRecordSchema, recordKeys } from '@credo/shared';
import { parsed, rewrite, type TenantStorage } from './records';

/** Whether a delivery has had a photo's address asked for: its record of the photo's name is there. */
export async function hasPhotoRecord(storage: TenantStorage, id: string) {
  return (await storage.getRecord(recordKeys.tenant(storage.tenantId).deliveryPhoto(id))) !== null;
}

/** The name of a delivery's photo object as its record keeps it, or none where no address was asked for. */
export async function readPhotoName(storage: TenantStorage, id: string) {
  const stored = await storage.getRecord(recordKeys.tenant(storage.tenantId).deliveryPhoto(id));
  return stored ? parsed(deliveryPhotoRecordSchema, 'a delivery photo', stored).name : null;
}

/** The photo's record, its object's name, written over any an earlier try left: a record that moved
 * is read again, a few times (503). */
export async function writePhotoName(storage: TenantStorage, id: string) {
  const key = recordKeys.tenant(storage.tenantId).deliveryPhoto(id);
  const name = recordKeys.tenant(storage.tenantId).deliveryPhotoObject(id);
  return await rewrite(
    storage,
    key,
    () => storage.getRecord(key),
    () => ({ next: { name }, answer: name }),
    'the photo record moved on each of its tries',
  );
}
