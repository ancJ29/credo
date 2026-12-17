import { recordKeys, storedSignUpKeySchema, type StoredSignUpKey } from '@credo/shared';
import { parsed, type TenantStorage } from './records';

/** The key a company's sign-up left on its owner's phone: the hash of her secret, until when it
 * trades, and the root's generation it was made at. None where the company was made by credo, where
 * the request held no key, or where the one trade has been made. A record that does not parse is a
 * fault naming its kind, never the hash. */
export async function readSignUpKey(
  storage: TenantStorage,
): Promise<{ key: StoredSignUpKey; tag: string } | null> {
  const found = await storage.getRecord(recordKeys.tenant(storage.tenantId).signUpKey);
  return found
    ? { key: parsed(storedSignUpKeySchema, 'sign-up key', found), tag: found.tag }
    : null;
}

/** The key's one trade: its record removed over the tag it was read at. `moved` is another phone's
 * trade that got there first. */
export async function spendSignUpKey(storage: TenantStorage, tag: string) {
  return (await storage.removeRecord(recordKeys.tenant(storage.tenantId).signUpKey, tag)) ===
    'moved'
    ? 'moved'
    : 'spent';
}
