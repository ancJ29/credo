import {
  clientCodeSchema,
  type CStorageClient,
  HOME_BOX,
  newestFirst,
  type OwnerPhoneReply,
  recordKeys,
  storedClientSchema,
  storedOwnerPhoneSchema,
} from '@credo/shared';
import { every, parsed, type TenantStorage, tenantStorage } from './records';

/** The phone number of a company's owner, as her sign-in name: the digits kept as the company was
 * made, or none for one made without (and for a request whose number was not a real phone). A
 * record that does not parse is a fault naming its kind, never the number. */
export async function readOwnerPhone(storage: TenantStorage): Promise<string | null> {
  const found = await storage.getRecord(recordKeys.tenant(storage.tenantId).ownerPhone);
  return found ? parsed(storedOwnerPhoneSchema, 'owner phone', found).phone : null;
}

/** How many companies' records are read at once. */
const READ_AT_ONCE = 20;

/**
 * The companies whose owner signs in by `phone`, newest first: the index is read, then each
 * company's own record on the box its line names, moving or not. No index of phones is kept, so
 * there is no second copy of a personal number to keep true. A company that cannot be read (a box
 * that is silent or not held, a record that does not parse) makes `whole` false and is told to
 * `unread` by its id; only the index failing is an error.
 */
export async function companiesOfPhone(
  storage: CStorageClient,
  storageOn: (box: string) => CStorageClient | undefined,
  phone: string,
  unread: (id: string) => void,
): Promise<OwnerPhoneReply> {
  const listed = (
    await every(storage, recordKeys.clientPrefix, storedClientSchema, 'client index')
  ).map(({ key, record: { id, name, box, madeAt } }) => ({
    id,
    name,
    box,
    code: clientCodeSchema.parse(key.slice(recordKeys.clientPrefix.length)),
    madeAt: madeAt ?? null,
    link: '',
  }));
  listed.sort(newestFirst);
  let whole = true;
  const holds = async ({ id, box = HOME_BOX }: (typeof listed)[number]) => {
    try {
      const held = storageOn(box);
      if (!held) throw new Error('a box that is not held');
      return (await readOwnerPhone(tenantStorage(held, id))) === phone;
    } catch {
      whole = false;
      unread(id);
      return false;
    }
  };
  const companies: OwnerPhoneReply['companies'] = [];
  for (let from = 0; from < listed.length; from += READ_AT_ONCE) {
    const some = listed.slice(from, from + READ_AT_ONCE);
    const held = await Promise.all(some.map(holds));
    companies.push(...some.filter((_, at) => held[at]).map(({ code, name }) => ({ code, name })));
  }
  return { companies, whole };
}
