import type { Employee } from '@credo/shared';
import { ROOT_NAME } from './clients';
import type { RecordStore } from './records';
import { readLiveEmployee, readSignIn } from './staff-records';

/** The person the root's record links to: the company owner, who is its first person. None for every
 * company made before the link, the demo and the data set: their root has no person. The link alone,
 * whether or not that person is still there. */
export async function readOwnerId(storage: RecordStore, tenantId: string): Promise<string | null> {
  const found = await readSignIn(storage, tenantId, ROOT_NAME);
  return found?.user.employeeId ?? null;
}

/** The owner's person where the root's record links one that is there (a locked one too, never a
 * deleted one): the root is drawn, signed and named by it. */
export async function readOwnerPerson(
  storage: RecordStore,
  tenantId: string,
  linked: string | null,
) {
  return linked ? await readLiveEmployee(storage, tenantId, linked) : null;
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

/** A person as an answer says them: `owner: true` only where it is true, so every other person's
 * answer keeps its bytes. */
export function asOwner(person: Employee, ownerId: string | null): Employee {
  return ownerId !== null && person.id === ownerId ? { ...person, owner: true } : person;
}
