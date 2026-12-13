import { isDeleted } from '@credo/shared';
import { forbidden } from '../errors';
import { ROOT_NAME } from './clients';
import type { TenantStorage } from './records';
import { readEmployee } from './staff-list';
import { readSignIn } from './staff-records';

/** The person the root's record links to: the company owner, who is its first person. None for every
 * company made before the link, the demo and the data set: their root has no person. The link alone,
 * whether or not that person is still there. */
export async function readOwnerId(storage: TenantStorage): Promise<string | null> {
  const found = await readSignIn(storage, ROOT_NAME);
  return found?.user.employeeId ?? null;
}

/** The owner is nobody's to lock out or to take over: her lock, delete, password, QR code, invitation
 * and passkeys are a 403 for everybody, the root herself too. The server's, whatever a screen draws. */
export async function mustNotBeOwner(storage: TenantStorage, id: string) {
  if ((await readOwnerId(storage)) === id) throw forbidden();
}

/** The owner's person where the root's record links one that is there (a locked one too, never a
 * deleted one): the root is drawn, signed and named by it. */
export async function readOwnerPerson(storage: TenantStorage, linked: string | null) {
  const person = linked ? await readEmployee(storage, linked) : null;
  return person && !isDeleted(person) ? person : null;
}

/** The user handle a person's passkeys sit under: the company's own id for a root, with a person or
 * without one, so her passkeys do not move when she becomes a person; the person's id for anyone
 * else. The one home of what five places each wrote as `employeeId ?? company id`. */
export function passkeyHandle(
  who: { root: boolean; employeeId?: string | null },
  tenantId: string,
) {
  return who.root ? tenantId : (who.employeeId ?? tenantId);
}
