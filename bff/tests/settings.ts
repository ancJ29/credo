import { type CStorageClient, recordKeys } from '@credo/shared';
import { newVersion } from '../src/ids';
import type { PartName } from '../src/records/settings';

/** A company's settings record as the store holds it, whole; none, an empty object. */
export async function rawSettings(storage: CStorageClient, tenantId: string) {
  const found = await storage.getRecord(recordKeys.tenant(tenantId).settings);
  return (found?.data ?? {}) as Record<string, { v: string; record: unknown }>;
}

/** One part of a company's settings record as stored, `{ v, record }`; undefined where it is not there. */
export async function partOf(
  storage: CStorageClient,
  tenantId: string,
  name: PartName,
): Promise<{ v: string; record: unknown } | undefined> {
  return (await rawSettings(storage, tenantId))[name];
}

/** A part put into a company's settings record at a version made now, whatever it held, the other
 * parts kept as they are; the record is made where there is none. Gives the version. */
export async function putPart(
  storage: CStorageClient,
  tenantId: string,
  name: PartName,
  record: unknown,
) {
  const key = recordKeys.tenant(tenantId).settings;
  const found = await storage.getRecord(key);
  const v = newVersion();
  const data = { ...((found?.data as object | undefined) ?? {}), [name]: { v, record } };
  await storage.putRecord(key, data, found?.tag ?? null);
  return v;
}
