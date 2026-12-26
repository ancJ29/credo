import { filedKindOf } from './ids';
import { can, type PermissionLayer } from './permissions';
import { type Plain, walked } from './walked';

/** What decides it: the root, and the rights a person holds. */
type Viewer = { root: boolean; permissions: PermissionLayer };

/**
 * Whether a person is sent the values of an order's own fields: who holds any right to orders, and the
 * root. Anyone else (a driver) reads only those a company ticked "on the note", on the delivery note
 * itself. The one rule, for the back end and the fake.
 */
export const orderFieldsSentTo = (user: Viewer) =>
  can(user, 'orders.canView') ||
  can(user, 'orders.canCreate') ||
  can(user, 'orders.canEdit') ||
  can(user, 'orders.canDelete');

/** The letter a day's orders' version takes after a dot for who is not sent their own fields, so that a
 * right given later brings the values. */
export const ORDER_FIELDS_MARK = 'f';

/** A day's orders' version as the one it is sent to is told it; a full sight adds no mark, and a day no
 * write has made (`''`) stays as it is. */
export const orderFieldsVersion = (version: string, sent: boolean) =>
  sent || version === '' ? version : `${version}.${ORDER_FIELDS_MARK}`;

/** An order's record, known by its filed id and its lines, its own values emptied where it holds some. */
const bare = (record: Plain): Plain => {
  const { id, lines, extra } = record;
  const held = typeof extra === 'object' && extra !== null && Object.keys(extra).length > 0;
  return typeof id === 'string' && filedKindOf(id) === 'orders' && Array.isArray(lines) && held
    ? { ...record, extra: {} }
    : record;
};

/**
 * What a person is sent of `value`: every order in it (however deep, in a copy, a write's answer or a
 * conflict's current record) without the values of its own fields, where they are not sent them
 * (`sent`, {@link orderFieldsSentTo}). A full sight is sent `value` itself.
 */
export function withoutOrderFields<T>(value: T, sent: boolean): T {
  return sent ? value : (walked(value, bare) as T);
}
