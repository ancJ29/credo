import { type CopyKind, type CopyName, copyPartsOf } from './wire';
import { can, type PermissionId, type PermissionLayer } from './permissions';
import type { StoredCustomers, StoredProducts } from './lists';
import type { StoredOrders } from './orders';
import type { DeliveriesCopyData, StoredClosedDays } from './reconciliations';
import type { StoredRounds } from './rounds';
import type { StoredStock } from './stock';

/** The copies that are a list, kept whole or by day, which a right may keep from a person: what is sent instead is the
 * list read as empty, or, of a kind sent in part (`sentInPart`), the person's own records. */
type WholeCopy = Exclude<CopyKind, 'staff' | 'list-fields'>;

/** What each of those lists holds, as far as its records name a driver. A kind of copy to come is added here, or the
 * table below does not take it. */
type Lists = {
  customers: StoredCustomers;
  products: StoredProducts;
  stock: StoredStock;
  rounds: StoredRounds;
  orders: StoredOrders;
  deliveries: DeliveriesCopyData;
  'closed-days': StoredClosedDays;
};

/** A right's line: who a list goes to, and whether anybody else is sent a part of it, their own records, which only a
 * list whose records name their driver may say. */
type ByRight = {
  readonly [K in WholeCopy]?: {
    readonly rights: readonly PermissionId[];
  } & (Lists[K] extends Driven ? { readonly part?: true } : { readonly part?: never });
};

/**
 * Who each kind of copy is sent to: a kind named here goes only to a person who holds one of its rights, the root
 * included by `can`; a kind not named goes to everybody signed in, as it always did. The one place that says it,
 * for the back end, the app and the fake. The stock's figures go with the right to see products, as a product's own stock
 * page asks. The customers go to who sees them, and to who sees or changes orders: an order's form, its give window and
 * a note's pin read the list. A day's orders go to who sees orders. A day's deliveries go whole to who sees delivery
 * notes, and to who sees orders, since an order's page and list say from the note where it stands; anybody else is sent
 * the notes they carry. A day's closed days, which hold each driver's cash, go whole to who sees delivery notes alone,
 * the right every page that reads every driver's asks; anybody else, who sees orders included, is sent the one that
 * names them as its driver.
 */
export const COPY_RIGHTS = {
  stock: { rights: ['products.canView'] },
  customers: { rights: ['customers.canView', 'orders.canView', 'orders.canEdit'] },
  orders: { rights: ['orders.canView'] },
  deliveries: { rights: ['deliveries.canView', 'orders.canView'], part: true },
  'closed-days': { rights: ['deliveries.canView'], part: true },
} as const satisfies ByRight;

/** The line of a copy's kind, none for a kind sent to everybody. */
const byRight = (name: CopyName | CopyKind) =>
  // a kind by itself reads as a name with no day
  (COPY_RIGHTS as ByRight)[copyPartsOf(name as CopyName).kind as WholeCopy];

/** What decides it: the root, and the rights a person holds. */
type Viewer = { root: boolean; permissions: PermissionLayer };

/** Whether a copy is sent to the person, whole: where its kind names no right, always. */
export function copySentTo(name: CopyName | CopyKind, user: Viewer): boolean {
  const rights = byRight(name)?.rights;
  return rights === undefined || rights.some((right) => can(user, right));
}

/** The letter a copy's version takes after a dot where its copy is read as empty, or in part, for the person, so a right
 * given or taken away makes the version held another and brings the list at the next ask. */
export const WITHHELD_MARK = 'w';

/** A copy's version as told to a person it is not sent to whole; a list no write has made (`''`) stays as it is. */
export const withheldVersion = (version: string) =>
  version === '' ? version : `${version}.${WITHHELD_MARK}`;

/** What a copy not sent to a person holds instead: a list with no record. */
export const WITHHELD_DATA: { records: never[] } = { records: [] };

/** Whether a person not sent a copy whole is sent a part of it, their own records (`COPY_RIGHTS`). */
export const sentInPart = (name: CopyName | CopyKind) => byRight(name)?.part === true;

/** A list kept by day of records that each name their driver, as far as its part asks of it. */
type Driven = {
  records: readonly { record: { driver: { id: string }; state?: string } }[];
  /** In a part of the notes alone: a note somebody else carries still waits, so the day may yet change. No name and
   * no number. */
  othersWait?: boolean;
};

/** What a person not sent a copy whole is sent in its place (`COPY_RIGHTS`). Of a day's deliveries and of its closed
 * days, the records that name them as the driver, and nothing else of the list: the notes' numbering counts the day's.
 * Of the notes, `othersWait` too where somebody else's still waits: one may be given to them, so their device asks
 * about the day again. A part cut again is the same part. Of any other kind the list read as empty. One rule for the
 * back end, the fake and the device, which cuts a day it kept whole. */
export function partSent<List>(
  name: CopyName | CopyKind,
  list: List,
  { person }: { person?: string | null },
): List {
  if (!sentInPart(name)) return WITHHELD_DATA as List;
  const { records, othersWait } = list as Driven;
  const theirs = ({ record }: Driven['records'][number]) => record.driver.id === person;
  // a closed day has no state: none of them waits
  const waits =
    othersWait === true || records.some((one) => !theirs(one) && one.record.state === 'waiting');
  return { records: records.filter(theirs), ...(waits ? { othersWait: true } : {}) } as List;
}
