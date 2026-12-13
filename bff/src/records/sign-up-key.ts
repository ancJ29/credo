import { recordKeys, storedSignUpKeySchema, type StoredSignUpKey } from '@credo/shared';
import { parsed, type RecordStore } from './records';

/** The key a company's sign-up left on its owner's phone: the hash of her secret, until when it
 * trades, and the root's generation it was made at. None where the company was made by credo, where
 * the request held no key, or where the one trade has been made. A record that does not parse is a
 * fault naming its kind, never the hash. */
export async function readSignUpKey(
  storage: RecordStore,
  tenantId: string,
): Promise<{ key: StoredSignUpKey; tag: string } | null> {
  const found = await storage.getRecord(recordKeys.tenant(tenantId).signUpKey);
  return found
    ? { key: parsed(storedSignUpKeySchema, 'sign-up key', found), tag: found.tag }
    : null;
}
