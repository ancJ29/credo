import { can, type PermissionLayer } from './permissions';
import { type Plain, walked, without } from './walked';

/** What decides it: the root, and the rights a person holds. */
type Viewer = { root: boolean; permissions: PermissionLayer };

/**
 * Whether a person is sent the personal items of the company's people (`PERSONAL_ITEMS`, `staff.ts`):
 * who holds `staff.canSeePersonal`, and the root. Anyone else is sent none, their own among them. The one
 * rule, for the back end and the fake.
 */
export const personalSentTo = (user: Viewer) => can(user, 'staff.canSeePersonal');

/** The letter the staff copy's version takes after a dot for who is not sent the personal items, so a right
 * given or taken away makes the version held another and brings the copy at the next ask. */
export const PERSONAL_MARK = 'p';

/** The staff copy's version as the one it is sent to is told it; a full sight adds no mark. */
export const personalVersion = (version: string, sent: boolean) =>
  sent ? version : `${version}.${PERSONAL_MARK}`;

/** A person's record, known by what it holds: a code, a name and the personal items. */
const bare = (record: Plain): Plain =>
  'personal' in record && 'code' in record && 'name' in record
    ? without(record, ['personal'])
    : record;

/**
 * What a person is sent of `value`: every person in it (however deep, in a copy, a write's answer or a
 * conflict's current record) without their personal items, where they are not sent them (`sent`,
 * {@link personalSentTo}). A full sight is sent `value` itself; for any other it is copied, never
 * changed.
 */
export function withoutPersonal<T>(value: T, sent: boolean): T {
  return sent ? value : (walked(value, bare) as T);
}
