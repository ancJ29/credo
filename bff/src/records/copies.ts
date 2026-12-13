import {
  type CopyName,
  copyPartsOf,
  type DayCopy,
  type HeldCopies,
  recordKeys,
} from '@credo/shared';
import { deliveriesOf } from './deliveries';
import type { TenantStorage } from './records';
import { CUSTOMER_LIST, PRODUCT_LIST } from './lists';
import { ordersOf } from './orders';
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
const STAFF: Versioned = {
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
};
const WHOLE = { staff: STAFF, customers: whole(CUSTOMER_LIST), products: whole(PRODUCT_LIST) };
const DAYS: Record<DayCopy, (day: string) => { key: (tenantId: string) => string }> = {
  orders: ordersOf,
  deliveries: deliveriesOf,
};
/** What a copy is made from, by its name: a list whole, or one day of a list kept by day. */
function versionedOf(name: CopyName): Versioned {
  const { kind, day } = copyPartsOf(name);
  return day === undefined ? WHOLE[kind] : whole(DAYS[kind](day));
}

/** A copy's version now, its tags read in one call. They are read before the records the answer is made
 * of, so a write that lands while the answer is read moves a tag the version already passed: the version
 * sent is older than the data, and the next check brings the list again. */
export async function versionOf(storage: TenantStorage, name: CopyName, build: string) {
  const { names, version } = versionedOf(name);
  const tags = await storage.tags(names(storage.tenantId));
  return { version: version(tags, build), list: tags[0] };
}

/** The copies among `held` that no longer stand at the version held: every tag they are made from is
 * read in one call. */
export async function movedOf(
  storage: TenantStorage,
  held: HeldCopies,
  build: string,
): Promise<CopyName[]> {
  const asked = (Object.keys(held) as CopyName[]).map((name) => {
    const { names, version } = versionedOf(name);
    return { name, names: names(storage.tenantId), version };
  });
  const tags = await storage.tags(asked.flatMap(({ names }) => names));
  return asked
    .filter(
      ({ name, names, version }) => held[name] !== version(tags.splice(0, names.length), build),
    )
    .map(({ name }) => name);
}
