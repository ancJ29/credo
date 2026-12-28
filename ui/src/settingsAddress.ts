import type { GroupId } from './settingsGroups';

/** The address of Settings, or of one group in it: the one place it is made, apart from
 * `settingsGroups` so that a page that only links to Settings downloads none of its pages. */
export const settingsAddress = (id?: GroupId): string => (id ? `/settings/${id}` : '/settings');
