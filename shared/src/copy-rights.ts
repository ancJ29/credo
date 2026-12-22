import { type CopyKind, type CopyName, copyPartsOf } from './wire';
import { can, type PermissionId, type PermissionLayer } from './permissions';

/** The copies that are a list kept whole, which a right may keep from a person: what is sent instead is the list read as empty. */
type WholeCopy = Exclude<CopyKind, 'staff' | 'list-fields'>;

/**
 * Who each kind of copy is sent to: a kind named here goes only to a person who holds the right, the root
 * included by `can`; a kind not named goes to everybody signed in, as it always did. The one place that says it,
 * for the back end and the fake. The stock's figures go with the right to see products, as a product's own stock page asks.
 */
export const COPY_RIGHTS: Readonly<Partial<Record<WholeCopy, PermissionId>>> = {
  stock: 'products.canView',
};

/** What decides it: the root, and the rights a person holds. */
type Viewer = { root: boolean; permissions: PermissionLayer };

/** Whether a copy is sent to the person, whole: where its kind names no right, always. */
export function copySentTo(name: CopyName, user: Viewer): boolean {
  const right = COPY_RIGHTS[copyPartsOf(name).kind as WholeCopy];
  return right === undefined || can(user, right);
}

/** The letter a copy's version takes after a dot where its copy is read as empty for the person, so a right given or
 * taken away makes the version held another and brings the list at the next ask. */
export const WITHHELD_MARK = 'w';

/** A copy's version as told to a person it is not sent to; a list no write has made (`''`) stays as it is. */
export const withheldVersion = (version: string) =>
  version === '' ? version : `${version}.${WITHHELD_MARK}`;

/** The copy's version as told to this person: marked where it is read as empty for them, else as it is. */
export const versionSentTo = (name: CopyName, version: string, user: Viewer) =>
  copySentTo(name, user) ? version : withheldVersion(version);

/** What a copy not sent to a person holds instead: a list with no record. */
export const WITHHELD_DATA: { records: never[] } = { records: [] };
