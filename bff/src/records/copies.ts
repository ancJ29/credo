import {
  type CopiesReply,
  type CopyKind,
  type CopyName,
  copyPartsOf,
  copySentTo,
  type DayCopy,
  type HeldCopies,
  markedVersion,
  orderFieldsSentTo,
  orderFieldsVersion,
  partSent,
  personalSentTo,
  personalVersion,
  type PriceSight,
  priceSightOf,
  recordKeys,
  sentInPart,
  WITHHELD_DATA,
  withheldVersion,
} from '@credo/shared';
import type { Who } from '../routes/request';
import { closedDaysOf } from './closed-days';
import { deliveriesOf } from './deliveries';
import type { TenantStorage } from './records';
import { readListFields } from './list-setup';
import { CUSTOMER_LIST, PRODUCT_LIST } from './lists';
import { ordersOf } from './orders';
import { ROUND_LIST } from './rounds';
import { STOCK_LIST } from './stock';
import { STAFF_LIST, staffPeople } from './staff-list';
import { readSetup } from './staff-records';
import { READ_TOGETHER, readWhole, sizeOf, type WholeList } from './whole';

/** The setup's read, once for a copy's version and its data: where the call has read it already (the
 * guard's own for a staff member) that one, else one read of the settings record. */
type SetupOf = () => Promise<Awaited<ReturnType<typeof readSetup>>>;

/** Who a copy is read for, where its data differs by the reader (`list-fields`). */
type Reader = Parameters<typeof readListFields>[1];
/** What a kind of copy is made from, by the names the store gives tags of; its version now from those
 * tags, in their order (`''` for a record not there), the BFF's build and, for the staff's, the setup
 * read; and its data at them. */
type Versioned = {
  names: (tenantId: string) => string[];
  version: (tags: string[], build: string, setup: SetupOf) => string | Promise<string>;
  data: (storage: TenantStorage, tags: string[], setup: SetupOf, reader: Reader) => Promise<object>;
  /** Whether the list holds money, so that its version tells who is sent every price from who is not. */
  priced?: true;
  /** Whether the list holds people's personal items, so that its version tells who is sent them from who is not. */
  personal?: true;
  /** Whether the list holds orders, so that its version tells who is sent their own fields from who is not. */
  ordered?: true;
};
/** A list kept whole is one record, and its version the record's tag. */
const whole = <R extends { id: string }>(list: WholeList<R>, priced?: true): Versioned => ({
  names: (tenantId) => [list.key(tenantId)],
  version: ([tag]) => tag,
  data: async (storage, [tag]) => await readWhole(storage, list, tag),
  ...(priced ? { priced } : {}),
});
/** The staff's copy is put together from the list, the sign-ins (who can sign in) and the setup, so its
 * version is the tags of the list and of the sign-ins and the versions of the setup, the switches and
 * the methods side by side, the list's first; the three versions come from the one read of the settings
 * record that the data is made from. The build is its last part: the answer is made by code, and a
 * release sends it whole once. */
const STAFF: Versioned = {
  personal: true,
  names: (tenantId) => [STAFF_LIST.key(tenantId), recordKeys.tenant(tenantId).userPrefix],
  version: async (tags, build, setup) => {
    const { version, versions } = await setup();
    return [...tags, version, versions.switches, versions.methods, build].join('.');
  },
  data: async (storage, [tag], setup) => {
    const [{ setup: served }, people] = await Promise.all([setup(), staffPeople(storage, tag)]);
    return { setup: served, people };
  },
};
/** The own fields of the lists, for everybody who signs in: made from the settings record alone, so its
 * version is that record's tag (a colour saved sends it again, a few KB) and its data one read of it; the
 * lists of who presses are read for `reader`, the person asking.
 * A part that does not parse fails this copy alone. */
const LIST_FIELDS: Versioned = {
  names: (tenantId) => [recordKeys.tenant(tenantId).settings],
  version: ([tag]) => tag,
  data: async (storage, _tags, _setup, reader) => await readListFields(storage, reader),
};
const WHOLE = {
  staff: STAFF,
  customers: whole(CUSTOMER_LIST),
  products: whole(PRODUCT_LIST, true),
  stock: whole(STOCK_LIST),
  'list-fields': LIST_FIELDS,
  rounds: whole(ROUND_LIST),
};
const DAYS: Record<DayCopy, (day: string) => Versioned> = {
  orders: (day) => ({ ...whole(ordersOf(day), true), ordered: true }),
  deliveries: (day) => whole(deliveriesOf(day), true),
  'closed-days': (day) => whole(closedDaysOf(day), true),
};
/** What a copy is made from, by its name: a list whole, or one day of a list kept by day. */
function versionedOf(name: CopyName): Versioned {
  const { kind, day } = copyPartsOf(name);
  return day === undefined ? WHOLE[kind] : DAYS[kind](day);
}

/** A setup read once, as the call needs it: the one handed, or one read of the settings record. */
function setupOnce(
  storage: TenantStorage,
  handed?: Awaited<ReturnType<typeof readSetup>>,
): SetupOf {
  let read: ReturnType<SetupOf> | undefined;
  return () => (read ??= handed ? Promise.resolve(handed) : readSetup(storage));
}

/** What a person may be sent, all of it at once: a right added is a fact here, which no caller can leave out. */
export type Sent = {
  /** How much of the money. */
  sight: PriceSight;
  /** Whether a copy of this name is sent: who each kind goes to (`COPY_RIGHTS`), read for them. */
  copy: (name: CopyName | CopyKind) => boolean;
  /** What a copy not sent whole holds in its place (`partSent`): of a kind sent in part the person's own records,
   * of any other the list read as empty, and `read` is not called. */
  part: <List>(name: CopyName, read: () => Promise<List>) => Promise<List>;
  /** Whether people's personal items are. */
  personal: boolean;
  /** Whether an order's own fields are. */
  fields: boolean;
  /** Who is asking, where a copy's data differs by the reader. */
  reader: Reader;
};

/** {@link Sent} for the person calling. */
export const sentTo = (who: Who): Sent => ({
  sight: priceSightOf(who),
  copy: (name) => copySentTo(name, who),
  part: async <List>(name: CopyName, read: () => Promise<List>) =>
    partSent(name, sentInPart(name) ? await read() : (WITHHELD_DATA as List), {
      person: who.employeeId,
    }),
  personal: personalSentTo(who),
  fields: orderFieldsSentTo(who),
  reader: who,
});

/** The version a copy is told under to the person asking, and whether its list is withheld from them: a list
 * that holds money (`priced`) is told by a version that names their sight, one that holds personal items
 * (`personal`) by one that says whether they are sent them, one that holds orders (`ordered`) by one that says
 * whether their own fields are, and a copy kept from them by one that says so. */
export function toldVersion(
  version: string,
  {
    name,
    priced = false,
    personal = false,
    ordered = false,
  }: { name: CopyName; priced?: boolean; personal?: boolean; ordered?: boolean },
  sent: Sent,
) {
  const priceMarked = priced ? markedVersion(version, sent.sight) : version;
  const money = ordered ? orderFieldsVersion(priceMarked, sent.fields) : priceMarked;
  const marked = personal ? personalVersion(money, sent.personal) : money;
  const withheld = !sent.copy(name);
  return { version: withheld ? withheldVersion(marked) : marked, withheld };
}

/** A copy as it stands: its version now, and what reads its data. Its tags are read before the records
 * the data is made of, so a write that lands while these are read moves a tag the version already
 * passed: the version sent is older than the data, and the next check brings the copy again. The
 * staff's setup is read once for both, or is the one `handed` (a staff member's, which the guard read). */
export async function copyNow(
  storage: TenantStorage,
  name: CopyName,
  build: string,
  handed?: Awaited<ReturnType<typeof readSetup>>,
  reader: Reader = null,
) {
  const { names, version, data } = versionedOf(name);
  const setup = setupOnce(storage, handed);
  const tags = await storage.tags(names(storage.tenantId));
  return {
    version: await version(tags, build, setup),
    data: () => data(storage, tags, setup, reader),
  };
}

/** The most text of copies one answer holds: what a Lambda may send is 6 MB, and the text is sealed and
 * written in base64 even where it is not made smaller first. */
export const ANSWER_MAX_BYTES = 3 * 1024 * 1024;

/** The copies among `held` that no longer stand at the version held, each with its version now and its
 * data, as {@link copyNow} reads one: every tag they are made from is read in one call, and only the
 * lists that moved are read. They go in in the order asked until the next would pass the most an answer
 * holds; that one and those after it are `left`, by name. The first always goes in, whatever its size. One
 * that cannot be read stops no other: it is in `faults`, with why. `sent` is what the person asking may be
 * sent. The staff's setup is read once for its version and its data, or is the one `handed`. */
export async function movedOf(
  storage: TenantStorage,
  held: HeldCopies,
  build: string,
  sent: Sent,
  handed?: Awaited<ReturnType<typeof readSetup>>,
): Promise<Pick<CopiesReply, 'moved' | 'left'> & { faults: Map<CopyName, unknown> }> {
  const asked = (Object.keys(held) as CopyName[]).map((name) => {
    const versioned = versionedOf(name);
    return { name, names: versioned.names(storage.tenantId), versioned };
  });
  const all = await storage.tags(asked.flatMap(({ names }) => names));
  const setup = setupOnce(storage, handed);
  const faults = new Map<CopyName, unknown>();
  const tagged = asked.map(({ name, names, versioned }) => ({
    name,
    versioned,
    tags: all.splice(0, names.length),
  }));
  // A version that cannot be worked out (the staff's, where the settings cannot be read) stops no other.
  const versions = await Promise.allSettled(
    tagged.map(async ({ versioned, tags }) => await versioned.version(tags, build, setup)),
  );
  const behind = tagged.flatMap(({ name, versioned, tags }, n) => {
    const version = versions[n];
    if (version.status === 'rejected') {
      faults.set(name, version.reason);
      return [];
    }
    const { priced, personal, ordered } = versioned;
    const told = toldVersion(version.value, { name, priced, personal, ordered }, sent);
    return held[name] === told.version
      ? []
      : [
          {
            name,
            version: told.version,
            // A copy kept from the person is read as empty or in part, and of no part is the list read.
            data: async () => {
              const read = async () => await versioned.data(storage, tags, setup, sent.reader);
              return told.withheld ? await sent.part(name, read) : await read();
            },
          },
        ];
  });

  const moved: CopiesReply['moved'] = {};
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
