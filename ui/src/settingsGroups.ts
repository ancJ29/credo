import { isHexColour, languagesAreValid, type TenantConfig, type UserView } from '@credo/shared';
import {
  IconAddressBook,
  IconBox,
  IconBuilding,
  IconClipboardList,
  IconFileSettings,
  IconLanguage,
  IconTruckDelivery,
  IconUsers,
} from '@tabler/icons-react';
import type { TFunction } from 'i18next';
import type { ComponentType } from 'react';
import { paletteOfColour } from './design-system/palettes';
import type { GroupPageProps, WholePageProps } from './groupPage';
import { LANGUAGE_NAMES } from './i18n';
import type { PageProps } from './page';
import { BrandingPage } from './parts/BrandingPage';
import { LanguagesPage } from './parts/LanguagesPage';
import { SettingsFile } from './parts/SettingsFile';
import { StaffSettings } from './parts/StaffSettings';

/** The fields of the stored settings a group saves, each with the word that names it in the save bar. */
export const FIELD_WORDS = {
  name: 'settings.name',
  formattedName: 'settings.formattedName',
  description: 'settings.description',
  colour: 'settings.colourBrand',
  whiteHeader: 'settings.whiteHeader',
  whiteMenu: 'settings.whiteMenu',
  menuIcons: 'settings.menuIcons',
  languages: 'settings.languages',
  defaultLanguage: 'settings.defaultLanguage',
} as const satisfies Record<keyof TenantConfig, string>;

/** How long the "Saved" mark stays by a page's title after a save. */
export const SAVED_SHOWN_MS = 4000;

type Field = keyof typeof FIELD_WORDS;

type Common = {
  /** The last part of the group's address and of its words (`settings.group.<id>`). */
  id: string;
  /** The heading of the landing the group sits under. */
  section: 'company' | 'business';
  icon: typeof IconBox;
  /** Whether the card says what the group is for, in the word `settings.group.<id>.purpose`. */
  purpose?: true;
};

/** A group that holds real settings: the fields it saves, its page, its card's line, and what makes its values savable. */
type ReadyGroup = Common & {
  status: 'ready';
  /** The group's page: what the form draws under its title. */
  page: ComponentType<GroupPageProps>;
  fields: readonly Field[];
  /** The card's live line: what is set now. */
  summary: (config: TenantConfig, t: TFunction) => string;
  /** The colour a card draws beside its line, if the group has one. */
  swatch?: (config: TenantConfig) => string;
  /** The word of what is missing before the values may be saved, or none. */
  problem: (
    draft: TenantConfig,
  ) => 'settings.nameRequired' | 'settings.colourRequired' | 'settings.languagesRequired' | null;
};

/** A group that keeps a record of its own, not the company's settings: its page saves itself, on its own version, and only those `allowed` see its card or its page. */
type ApartGroup = Common & {
  status: 'apart';
  page: ComponentType<PageProps>;
  allowed: (user: UserView) => boolean;
};

/** A group that takes the company's settings whole, as a file: its page is given the stored settings and the company's code, and holds nothing to save by the form's bar. */
type WholeGroup = Common & {
  status: 'whole';
  page: ComponentType<WholePageProps>;
};

/** A group still to come: its card and its page say so. */
type ComingGroup = Common & { status: 'coming' };

/** The groups of the company's settings, in the order the landing draws them: the one list the landing, the routes and the coming page read. */
export const GROUPS = [
  {
    id: 'branding',
    section: 'company',
    icon: IconBuilding,
    status: 'ready',
    page: BrandingPage,
    fields: [
      'name',
      'formattedName',
      'description',
      'colour',
      'whiteHeader',
      'whiteMenu',
      'menuIcons',
    ],
    summary: (config, t) => {
      const palette = paletteOfColour(config.colour);
      return t('settings.summaryBranding', {
        name: config.name,
        colour: palette ? t(`settings.palettes.${palette.name}`) : config.colour,
      });
    },
    swatch: (config) => config.colour,
    problem: (draft) =>
      draft.name.trim() === ''
        ? 'settings.nameRequired'
        : isHexColour(draft.colour)
          ? null
          : 'settings.colourRequired',
  },
  {
    id: 'languages',
    section: 'company',
    icon: IconLanguage,
    status: 'ready',
    page: LanguagesPage,
    fields: ['languages', 'defaultLanguage'],
    summary: (config, t) =>
      config.languages
        .map((language) =>
          language === config.defaultLanguage
            ? t('settings.summaryDefault', { name: LANGUAGE_NAMES[language] })
            : LANGUAGE_NAMES[language],
        )
        .join(', '),
    problem: (draft) => (languagesAreValid(draft) ? null : 'settings.languagesRequired'),
  },
  {
    id: 'file',
    section: 'company',
    icon: IconFileSettings,
    status: 'whole',
    page: SettingsFile,
    purpose: true,
  },
  {
    id: 'staff',
    section: 'business',
    icon: IconUsers,
    purpose: true,
    status: 'apart',
    page: StaffSettings,
    // Units carry permissions, which only the root gives.
    allowed: (user) => user.root,
  },
  { id: 'orders', section: 'business', icon: IconClipboardList, status: 'coming' },
  { id: 'deliveries', section: 'business', icon: IconTruckDelivery, status: 'coming' },
  { id: 'customers', section: 'business', icon: IconAddressBook, status: 'coming' },
  { id: 'products', section: 'business', icon: IconBox, status: 'coming' },
] as const satisfies readonly (ReadyGroup | ApartGroup | WholeGroup | ComingGroup)[];

export type SettingsGroup = (typeof GROUPS)[number];
export type GroupId = SettingsGroup['id'];
/** A group that holds real settings. */
export type SavedGroup = Extract<SettingsGroup, { status: 'ready' }>;

/** The two headings of the landing, with the word of each. */
export const SECTIONS = [
  { section: 'company', word: 'settings.groupsCompany' },
  { section: 'business', word: 'settings.groupsOperations' },
] as const;

/** The address of Settings, or of one group in it: the one place it is made. */
export const settingsAddress = (id?: GroupId): string => (id ? `/settings/${id}` : '/settings');

/** The group an address names, a trailing slash allowed, or `undefined` for none or an unknown one. */
export const groupAt = (pathname: string): SettingsGroup | undefined =>
  GROUPS.find((group) => pathname.replace(/\/$/, '') === settingsAddress(group.id));

/** A group that keeps its own record. */
type ApartGroupOf = Extract<SettingsGroup, { status: 'apart' }>;

/** Whether a group keeps its own record. */
export const isApart = (group: SettingsGroup): group is ApartGroupOf => group.status === 'apart';

/** A group that takes the settings whole. */
type WholeGroupOf = Extract<SettingsGroup, { status: 'whole' }>;

/** Whether a group takes the settings whole. */
export const isWhole = (group: SettingsGroup): group is WholeGroupOf => group.status === 'whole';

/** Whether a group holds real settings. */
export const isSaved = (group: SettingsGroup): group is SavedGroup => group.status === 'ready';

/** The stored settings with this group's fields taken from `draft`: what a group's save sends. */
export function withGroup(
  stored: TenantConfig,
  draft: TenantConfig,
  group: SavedGroup,
): TenantConfig {
  const next: Record<string, unknown> = { ...stored };
  for (const field of group.fields) next[field] = draft[field];
  return next as TenantConfig;
}

/** Whether two values of a field are the same: a list is the same in any order, as the checkboxes may reorder the languages. */
export const sameValue = (a: unknown, b: unknown): boolean => {
  const key = (value: unknown) =>
    JSON.stringify(Array.isArray(value) ? [...(value as unknown[])].sort() : value);
  return key(a) === key(b);
};

/** The fields of a group that differ between the stored settings and the draft; none for a group still to come. */
export const changedFields = (
  group: SettingsGroup,
  stored: TenantConfig,
  draft: TenantConfig,
): readonly Field[] =>
  isSaved(group) ? group.fields.filter((field) => !sameValue(stored[field], draft[field])) : [];

/** Whether this group's fields differ between the stored settings and the draft. */
export const isDirty = (group: SettingsGroup, stored: TenantConfig, draft: TenantConfig): boolean =>
  changedFields(group, stored, draft).length > 0;
