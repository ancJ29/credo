import { type CopyKind, type HeldCopies, recordKeys } from '@credo/shared';
import type { TenantStorage } from './records';
import { CUSTOMER_LIST, PRODUCT_LIST } from './lists';
import { STAFF_LIST } from './staff-list';

/** What a kind of copy is made from, by the names the store gives tags of, and its version now from
 * those tags, in their order (`''` for a record not there), and the BFF's build. */
type Versioned = {
  names: (tenantId: string) => string[];
  version: (tags: string[], build: string) => string;
};
/** A list kept whole is one record, and its version the record's tag. */
const whole = (list: { key: (tenantId: string) => string }): Versioned => ({
  names: (tenantId) => [list.key(tenantId)],
  version: ([tag]) => tag,
});
/** The staff's copy is put together from the list, the sign-ins (who can sign in) and the setup's three
 * records, so its version is their tags side by side, the list's first. The build is its last part: the
 * answer is made by code, and a release sends it whole once. */
const VERSIONED: Record<CopyKind, Versioned> = {
  staff: {
    names: (tenantId) => {
      const keys = recordKeys.tenant(tenantId);
      return [
        STAFF_LIST.key(tenantId),
        keys.userPrefix,
        keys.staffSetup,
        keys.staffSwitches,
        keys.signInMethods,
      ];
    },
    version: (tags, build) => [...tags, build].join('.'),
  },
  customers: whole(CUSTOMER_LIST),
  products: whole(PRODUCT_LIST),
};

/** A copy's version now, its tags read in one call. They are read before the records the answer is made
 * of, so a write that lands while the answer is read moves a tag the version already passed: the version
 * sent is older than the data, and the next check brings the list again. */
export async function versionOf(storage: TenantStorage, kind: CopyKind, build: string) {
  const { names, version } = VERSIONED[kind];
  const tags = await storage.tags(names(storage.tenantId));
  return { version: version(tags, build), list: tags[0] };
}

/** The copies among `held` that no longer stand at the version held: every tag they are made from is
 * read in one call. */
export async function movedOf(
  storage: TenantStorage,
  held: HeldCopies,
  build: string,
): Promise<CopyKind[]> {
  const asked = (Object.keys(held) as CopyKind[]).map((kind) => ({
    kind,
    names: VERSIONED[kind].names(storage.tenantId),
  }));
  const tags = await storage.tags(asked.flatMap(({ names }) => names));
  return asked
    .filter(({ kind, names }) => {
      const now = VERSIONED[kind].version(tags.splice(0, names.length), build);
      return held[kind] !== now;
    })
    .map(({ kind }) => kind);
}
