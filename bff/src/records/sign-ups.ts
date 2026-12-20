import {
  type CStorageClient,
  KEPT_CODES,
  recordKeys,
  type StoredSignUp,
  storedSignUpSchema,
} from '@credo/shared';
import { every } from './records';

/** A company's sign-up waiting for an operator: one record under its code, beside the client index
 * and never a company, so no company route reaches it. These are its reads and its one write. */

/** Whether a code is spoken for: kept back for the app's own address, a company's, one whose
 * deletion is unfinished, or one a request already waits on. Any of these refuses a new request and
 * the operator's own add alike. */
export async function codeIsHeld(
  storage: CStorageClient,
  code: string,
  /** False for the approval of the very request that waits on the code. */
  waiting = true,
): Promise<boolean> {
  if (KEPT_CODES.includes(code)) return true;
  if (await storage.getRecord(recordKeys.client(code))) return true;
  if (await storage.getRecord(recordKeys.clientDeletion(code))) return true;
  return waiting && (await storage.getRecord(recordKeys.signUp(code))) !== null;
}

/** How many requests wait: every record under the prefix, never a short count. */
export async function countSignUps(storage: CStorageClient): Promise<number> {
  const all = await every(storage, recordKeys.signUpPrefix, storedSignUpSchema, 'sign-up');
  return all.length;
}

/** A request, written only where none sits under its code: `moved` is a rival that got there first,
 * so two sign-ups of one code leave one. */
export async function addSignUp(
  storage: CStorageClient,
  code: string,
  request: StoredSignUp,
): Promise<'sent' | 'taken'> {
  return (await storage.putRecord(recordKeys.signUp(code), request, null)) === 'moved'
    ? 'taken'
    : 'sent';
}

/** Whether the request under a code is this very one: it parses and holds the same company name, owner's
 * name and phone. The same boxes pressed twice send the same three. */
export async function sentBefore(
  storage: CStorageClient,
  code: string,
  sent: { name: string; contactName: string; contactPhone: string },
): Promise<boolean> {
  const held = await storage.getRecord(recordKeys.signUp(code));
  const read = held ? storedSignUpSchema.safeParse(held.data) : null;
  return (
    read?.success === true &&
    read.data.name === sent.name &&
    read.data.contactName === sent.contactName &&
    read.data.contactPhone === sent.contactPhone
  );
}
