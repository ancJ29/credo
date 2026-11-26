import { isHexColour, languagesAreValid, type TenantConfig } from '@credo/shared';
import {
  IconBox,
  IconBuilding,
  IconClipboardList,
  IconLanguage,
  IconTruckDelivery,
  IconUsers,
  IconAddressBook,
} from '@tabler/icons-react';

/** The groups of the company's settings, in the order the list draws them. */
export const GROUP_IDS = [
  'branding',
  'languages',
  'staff',
  'orders',
  'deliveries',
  'customers',
  'products',
] as const;

export type GroupId = (typeof GROUP_IDS)[number];

/** The two headings of the list, and the groups under each. */
export const SECTIONS = [
  { word: 'settings.groupsCompany', groups: ['branding', 'languages'] },
  {
    word: 'settings.groupsOperations',
    groups: ['staff', 'orders', 'deliveries', 'customers', 'products'],
  },
] as const satisfies readonly { word: string; groups: readonly GroupId[] }[];

/** The group a bare `/settings` opens beside the list. */
export const FIRST_GROUP: GroupId = 'branding';

/** A group that holds real settings: the fields of the stored settings it saves. */
export const SAVED_FIELDS = {
  branding: [
    'name',
    'formattedName',
    'description',
    'colour',
    'whiteHeader',
    'whiteMenu',
    'menuIcons',
  ],
  languages: ['languages', 'defaultLanguage'],
} as const satisfies Partial<Record<GroupId, readonly (keyof TenantConfig)[]>>;

/** A group that holds real settings. */
export type SavedGroup = keyof typeof SAVED_FIELDS;

/** The planned cards of a group still to come, by the word each is under (`settings.group.<id>.<card>`). */
export const PLANNED = {
  staff: ['roles', 'details', 'fields', 'code'],
  orders: ['code', 'statuses', 'defaults'],
  deliveries: ['statuses', 'windows', 'drivers'],
  customers: ['fields', 'code'],
  products: ['units', 'categories', 'fields'],
} as const satisfies Partial<Record<GroupId, readonly string[]>>;

export const ICONS = {
  branding: IconBuilding,
  languages: IconLanguage,
  staff: IconUsers,
  orders: IconClipboardList,
  deliveries: IconTruckDelivery,
  customers: IconAddressBook,
  products: IconBox,
} as const satisfies Record<GroupId, typeof IconBox>;

/** The group an address names, or `undefined` for none or an unknown one. */
export const groupAt = (pathname: string): GroupId | undefined =>
  GROUP_IDS.find((id) => pathname === `/settings/${id}`);

/** Whether a group holds real settings, with the type narrowed to the ones that do. */
export const isSaved = (id: GroupId): id is SavedGroup => id in SAVED_FIELDS;

/** The stored settings with this group's fields taken from `draft`: what a group's save sends. */
export function withGroup(stored: TenantConfig, draft: TenantConfig, id: SavedGroup): TenantConfig {
  const next: Record<string, unknown> = { ...stored };
  for (const field of SAVED_FIELDS[id]) next[field] = draft[field];
  return next as TenantConfig;
}

/** Whether this group's fields differ between the stored settings and the draft. */
export const isDirty = (id: GroupId, stored: TenantConfig, draft: TenantConfig): boolean =>
  isSaved(id) &&
  SAVED_FIELDS[id].some((field) => JSON.stringify(stored[field]) !== JSON.stringify(draft[field]));

/** Whether a group's values may be saved: a name and a colour for Branding, a language for Languages. */
export const groupIsValid = (id: SavedGroup, draft: TenantConfig): boolean =>
  id === 'branding'
    ? draft.name.trim() !== '' && isHexColour(draft.colour)
    : languagesAreValid(draft);
