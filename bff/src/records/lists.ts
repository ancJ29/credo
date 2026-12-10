import { recordKeys } from '@credo/shared';
import type { TenantStorage } from './records';

/** Whether the company's customers still hold one by this id. */
export async function holdsCustomer(storage: TenantStorage, id: string) {
  return (await storage.getRecord(recordKeys.tenant(storage.tenantId).customer(id))) !== null;
}

/** Whether the company's products still hold one by this id. */
export async function holdsProduct(storage: TenantStorage, id: string) {
  return (await storage.getRecord(recordKeys.tenant(storage.tenantId).product(id))) !== null;
}

/** A list's record removed for good over the version read, its code free again: `removed`, or
 * `moved` where the record has changed since. */
export async function removeListRecord(storage: TenantStorage, key: string, version: string) {
  return await storage.removeRecord(key, version);
}
