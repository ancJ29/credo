import { type CopyKind, type CopyName, copyPartsOf } from './wire';
import { can, type PermissionId, type PermissionLayer } from './permissions';

/** The copies that are a list, kept whole or by day, which a right may keep from a person: what is sent instead is the list read as empty. */
type WholeCopy = Exclude<CopyKind, 'staff' | 'list-fields'>;

/**
 * Who each kind of copy is sent to: a kind named here goes only to a person who holds one of its rights, the root
 * included by `can`; a kind not named goes to everybody signed in, as it always did. The one place that says it,
 * for the back end, the app and the fake. The stock's figures go with the right to see products, as a product's own stock
 * page asks. The customers go to who sees them, and to who sees or changes orders: an order's form, its give window and
 * a note's pin read the list. A day's orders go to who sees orders.
 */
export const COPY_RIGHTS: Readonly<Partial<Record<WholeCopy, readonly PermissionId[]>>> = {
  stock: ['products.canView'],
  customers: ['customers.canView', 'orders.canView', 'orders.canEdit'],
  orders: ['orders.canView'],
};

/** What decides it: the root, and the rights a person holds. */
type Viewer = { root: boolean; permissions: PermissionLayer };

/** Whether a copy is sent to the person, whole: where its kind names no right, always. */
export function copySentTo(name: CopyName | CopyKind, user: Viewer): boolean {
  // a kind by itself reads as a name with no day
  const rights = COPY_RIGHTS[copyPartsOf(name as CopyName).kind as WholeCopy];
  return rights === undefined || rights.some((right) => can(user, right));
}

/** The letter a copy's version takes after a dot where its copy is read as empty for the person, so a right given or
 * taken away makes the version held another and brings the list at the next ask. */
export const WITHHELD_MARK = 'w';

/** A copy's version as told to a person it is not sent to; a list no write has made (`''`) stays as it is. */
export const withheldVersion = (version: string) =>
  version === '' ? version : `${version}.${WITHHELD_MARK}`;

/** What a copy not sent to a person holds instead: a list with no record. */
export const WITHHELD_DATA: { records: never[] } = { records: [] };
