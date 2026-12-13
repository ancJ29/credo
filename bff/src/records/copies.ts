import {
  type CopiesReply,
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
import { STAFF_LIST, staffPeople } from './staff-list';
import { readSetup } from './staff-records';
import { readWhole, sizeOf, type WholeList } from './whole';

/** What a kind of copy is made from, by the names the store gives tags of; its version now from those
 * tags, in their order (`''` for a record not there), and the BFF's build; and its data at them. */
type Versioned = {
  names: (tenantId: string) => string[];
  version: (tags: string[], build: string) => string;
  data: (storage: TenantStorage, tags: string[]) => Promise<object>;
};
/** A list kept whole is one record, and its version the record's tag. */
const whole = <R extends { id: string }>(list: WholeList<R>): Versioned => ({
  names: (tenantId) => [list.key(tenantId)],
  version: ([tag]) => tag,
  data: async (storage, [tag]) => await readWhole(storage, list, tag),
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
  data: async (storage, [tag]) => {
    const [{ setup }, people] = await Promise.all([readSetup(storage), staffPeople(storage, tag)]);
    return { setup, people };
  },
};
const WHOLE = { staff: STAFF, customers: whole(CUSTOMER_LIST), products: whole(PRODUCT_LIST) };
const DAYS: Record<DayCopy, (day: string) => Versioned> = {
  orders: (day) => whole(ordersOf(day)),
  deliveries: (day) => whole(deliveriesOf(day)),
};
/** What a copy is made from, by its name: a list whole, or one day of a list kept by day. */
function versionedOf(name: CopyName): Versioned {
  const { kind, day } = copyPartsOf(name);
  return day === undefined ? WHOLE[kind] : DAYS[kind](day);
}

/** A copy as it stands: its version now, and what reads its data. Its tags are read before the records
 * the data is made of, so a write that lands while these are read moves a tag the version already
 * passed: the version sent is older than the data, and the next check brings the copy again. */
export async function copyNow(storage: TenantStorage, name: CopyName, build: string) {
  const { names, version, data } = versionedOf(name);
  const tags = await storage.tags(names(storage.tenantId));
  return { version: version(tags, build), data: () => data(storage, tags) };
}

/** The most text of copies one answer holds: what a Lambda may send is 6 MB, and the text is sealed and
 * written in base64 even where it is not made smaller first. */
export const ANSWER_MAX_BYTES = 3 * 1024 * 1024;
/** How many copies are read from the store side by side. */
const READ_TOGETHER = 8;

/** The copies among `held` that no longer stand at the version held, each with its version now and its
 * data, as {@link copyNow} reads one: every tag they are made from is read in one call, and only the
 * lists that moved are read. They go in in the order asked until the next would pass the most an answer
 * holds; that one and those after it are `left`, by name. The first always goes in, whatever its size. One
 * that cannot be read stops no other: it is in `faults`, with why. */
export async function movedOf(
  storage: TenantStorage,
  held: HeldCopies,
  build: string,
): Promise<Pick<CopiesReply, 'moved' | 'left'> & { faults: Map<CopyName, unknown> }> {
  const asked = (Object.keys(held) as CopyName[]).map((name) => {
    const versioned = versionedOf(name);
    return { name, names: versioned.names(storage.tenantId), versioned };
  });
  const all = await storage.tags(asked.flatMap(({ names }) => names));
  const behind = asked
    .map(({ name, names, versioned }) => {
      const tags = all.splice(0, names.length);
      return {
        name,
        version: versioned.version(tags, build),
        data: () => versioned.data(storage, tags),
      };
    })
    .filter(({ name, version }) => held[name] !== version);

  const moved: CopiesReply['moved'] = {};
  const faults = new Map<CopyName, unknown>();
  let bytes = 0;
  for (let at = 0; at < behind.length; at += READ_TOGETHER) {
    const some = behind.slice(at, at + READ_TOGETHER);
    const read = await Promise.allSettled(some.map(({ data }) => data()));
    for (const [n, one] of read.entries()) {
      if (one.status === 'rejected') faults.set(some[n].name, one.reason);
    }
    for (const [n, one] of read.entries()) {
      if (one.status === 'rejected') continue;
      const size = sizeOf(one.value);
      if (bytes > 0 && bytes + size > ANSWER_MAX_BYTES) {
        const rest = behind.slice(at + n).map(({ name }) => name);
        return { moved, left: rest.filter((name) => !faults.has(name)), faults };
      }
      bytes += size;
      const { name, version } = some[n];
      moved[name] = { version, data: one.value };
    }
  }
  return { moved, left: [], faults };
}
