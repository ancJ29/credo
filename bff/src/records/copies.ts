import {
  byCode,
  type EmployeeDoc,
  normaliseSignInName,
  type PermissionId,
  type PersonViewer,
  personFor,
  PERMISSIONS,
  recordKeys,
  sha256Hex,
  storedUserSchema,
} from '@credo/shared';
import { pagesOf, type TenantStorage } from './records';
import { ROOT_NAME } from './clients';
import { asOwner } from './owner';
import { readLiveEmployees, readSetup } from './staff-records';

/** A setup as `readSetup` answers it. */
type SetupRead = Awaited<ReturnType<typeof readSetup>>;

/** What a viewer's answer depends on besides the records: the root flag and the permissions
 * resolved from their layers. */
export type Viewer = { root: boolean; permissions: Record<PermissionId, boolean> };

/**
 * The version of the staff copy a viewer would be sent now: the SHA-256 of every input the answer
 * is made from, which are the company's id, the tags of the `employee.` and `user.` lists, the setup record's own
 * tag and the switches' tag, the viewer's root flag and permissions, and the BFF's build. A copy
 * held under this version is whole and is not listed again.
 *
 * The tags are read before the records the answer is made of, so a write that lands while the
 * answer is read moves a tag the version already passed: the version sent is older than the data,
 * and the next check brings the list again. The setup is read here unless the caller has just read
 * it for the viewer, and is handed back, so the answer does not read it twice.
 */
export async function versionOf(
  storage: TenantStorage,
  viewer: Viewer,
  build: string,
  handed?: SetupRead,
) {
  const keys = recordKeys.tenant(storage.tenantId);
  const [employees, users] = await Promise.all([
    storage.listTag(keys.employeePrefix),
    storage.listTag(keys.userPrefix),
  ]);
  const setup = handed ?? (await readSetup(storage, storage.tenantId));
  const inputs = [
    storage.tenantId,
    employees,
    users,
    setup.version,
    setup.switchesVersion,
    setup.methodsVersion,
    viewer.root,
    PERMISSIONS.map((id) => viewer.permissions[id] === true),
    build,
  ];
  return { version: await sha256Hex(JSON.stringify(inputs)), setup };
}

/**
 * The version of a list's copy (the customers' or the products') a viewer would be sent now: the
 * SHA-256 of the company's id, the kind, the tag of the list and the BFF's build. The list is the
 * prefix the caller's answer lists, so the two name it once. Everyone who may see the list is sent
 * the same answer, so nothing of the viewer is in it. The tag is read before the records, as
 * `versionOf` reads its tags: a write that lands while the answer is read is sent at the next check.
 */
export async function listVersionOf(
  storage: TenantStorage,
  kind: 'customers' | 'products',
  prefix: string,
  build: string,
) {
  const tag = await storage.listTag(prefix);
  return sha256Hex(JSON.stringify([storage.tenantId, kind, tag, build]));
}

/**
 * Every person but a deleted one, those who left too, in code order, each with whether they can sign in: ready once a
 * sign-in record holding a password names them back. The sign-ins are listed once, not read one
 * person at a time. A person's record that does not parse is a fault; a sign-in that does not parse
 * is no sign-in, as `readSignIn` reads it. Each person goes through `personFor`, so the copy holds
 * what the viewer may be sent and nothing more.
 */
export async function staffPeople(
  storage: TenantStorage,
  viewer: PersonViewer,
): Promise<EmployeeDoc[]> {
  const keys = recordKeys.tenant(storage.tenantId);
  const people = await readLiveEmployees(storage);
  const signIns = new Map<string, { employeeId: string | null; ready: boolean }>();
  for await (const stored of pagesOf(storage, keys.userPrefix, undefined, 'sign-in')) {
    const user = storedUserSchema.safeParse(stored.data);
    if (user.success) {
      signIns.set(stored.key.slice(keys.userPrefix.length), {
        employeeId: user.data.employeeId,
        ready: !!user.data.passwordHash,
      });
    }
  }
  // The owner signs in by the root's record: hers is the one the root links, and ready where it holds a password.
  const root = signIns.get(ROOT_NAME);
  return people
    .map(({ employee: record, tag }) => {
      const owner = root?.employeeId === record.id;
      const held = owner ? root : signIns.get(normaliseSignInName(record.code));
      return {
        employee: asOwner(personFor(record, viewer), root?.employeeId ?? null),
        version: tag,
        signIn: {
          name: record.code,
          ready: (owner || held?.employeeId === record.id) && !!held?.ready,
        },
      };
    })
    .sort((a, b) => byCode(a.employee, b.employee));
}
