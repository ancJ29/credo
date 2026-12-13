import {
  byCode,
  type CopyKind,
  type EmployeeDoc,
  type HeldCopies,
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
import { CUSTOMER_LIST, PRODUCT_LIST } from './lists';
import { asOwner } from './owner';
import { readLiveEmployees, readSetup } from './staff-records';

/** A setup as `readSetup` answers it. */
type SetupRead = Awaited<ReturnType<typeof readSetup>>;

/** What a viewer's answer depends on besides the records: the root flag and the permissions
 * resolved from their layers. */
export type Viewer = { root: boolean; permissions: Record<PermissionId, boolean> };

/** What the staff copy is made from, by the names the store gives tags of: the two lists, then the
 * setup's three records. */
const staffNames = (tenantId: string) => {
  const keys = recordKeys.tenant(tenantId);
  return [
    keys.employeePrefix,
    keys.userPrefix,
    keys.staffSetup,
    keys.staffSwitches,
    keys.signInMethods,
  ];
};

/** The staff copy's version from the tags of `staffNames`, in their order (`''` for a record not
 * there): the SHA-256 of every input the answer is made from, which are the company's id, those tags,
 * the viewer's root flag and permissions, and the BFF's build. */
const staffVersion = (tags: string[], tenantId: string, viewer: Viewer, build: string) =>
  sha256Hex(
    JSON.stringify([
      tenantId,
      ...tags,
      viewer.root,
      PERMISSIONS.map((id) => viewer.permissions[id] === true),
      build,
    ]),
  );

/**
 * The version of the staff copy a viewer would be sent now (`staffVersion`). A copy held under it is
 * whole and is not listed again.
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
  const lists = await storage.tags(staffNames(storage.tenantId).slice(0, 2));
  const setup = handed ?? (await readSetup(storage));
  const tags = [...lists, setup.version, setup.switchesVersion ?? '', setup.methodsVersion ?? ''];
  return { version: await staffVersion(tags, storage.tenantId, viewer, build), setup };
}

/** What a kind of copy is made from, by the names the store gives tags of, and its version now from
 * those tags, in their order. */
type Versioned = {
  names: (tenantId: string) => string[];
  version: (...from: Parameters<typeof staffVersion>) => string | Promise<string>;
};
/** A list kept whole is one record, and its version the record's tag. */
const whole = (list: { key: (tenantId: string) => string }): Versioned => ({
  names: (tenantId) => [list.key(tenantId)],
  version: ([tag]) => tag,
});
const VERSIONED: Record<CopyKind, Versioned> = {
  staff: { names: staffNames, version: staffVersion },
  customers: whole(CUSTOMER_LIST),
  products: whole(PRODUCT_LIST),
};

/** The copies among `held` that no longer stand at the version held, for this viewer: every tag they
 * are made from is read in one call. */
export async function movedOf(
  storage: TenantStorage,
  held: HeldCopies,
  viewer: Viewer,
  build: string,
): Promise<CopyKind[]> {
  const { tenantId } = storage;
  const asked = (Object.keys(held) as CopyKind[]).map((kind) => ({
    kind,
    names: VERSIONED[kind].names(tenantId),
  }));
  const tags = await storage.tags(asked.flatMap(({ names }) => names));
  const moved: CopyKind[] = [];
  for (const { kind, names } of asked) {
    const own = tags.splice(0, names.length);
    const now = await VERSIONED[kind].version(own, tenantId, viewer, build);
    if (held[kind] !== now) moved.push(kind);
  }
  return moved;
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
