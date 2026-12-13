import { recordKeys, storedOwnerPhoneSchema } from '@credo/shared';
import { parsed, type RecordStore } from './records';

/** The phone number of a company that signed itself up, as its owner's sign-in name: the digits
 * the approval kept, or none for a company credo made (and for a request whose number was not a
 * real phone). A record that does not parse is a fault naming its kind, never the number. */
export async function readOwnerPhone(
  storage: RecordStore,
  tenantId: string,
): Promise<string | null> {
  const found = await storage.getRecord(recordKeys.tenant(tenantId).ownerPhone);
  return found ? parsed(storedOwnerPhoneSchema, 'owner phone', found).phone : null;
}
