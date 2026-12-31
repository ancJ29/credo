import {
  GROUP_FIELDS,
  isHexColour,
  markLettersAreDrawn,
  languagesAreValid,
  reconcileOn,
  sameValue as sameShared,
  type SettingsShown,
  stockOn,
  type TenantConfig,
  type UserView,
} from '@credo/shared';
import {
  IconAddressBook,
  IconBox,
  IconBuilding,
  IconArrowsSplit,
  IconClipboardList,
  IconCoin,
  IconBuildingWarehouse,
  IconCash,
  IconLanguage,
  IconTruckDelivery,
  IconUsers,
} from '@tabler/icons-react';
import type { TFunction } from 'i18next';
import type { ComponentType } from 'react';
import { paletteOfColour } from './design-system/palettes';
import type { GroupPageProps } from './groupPage';
import { LANGUAGE_NAMES } from './i18n';
import type { PageProps } from './page';
import { settingsAddress } from './settingsAddress';
import { BrandingPage } from './parts/BrandingPage';
import { FlowSettings } from './parts/FlowSettings';
import { DeliverySettings, OrderSettings } from './parts/DocumentSetupPage';
import { CustomerSettings, ProductSettings } from './parts/ListSetupPage';
import { LanguagesPage } from './parts/LanguagesPage';
import { PricesPage, ReconcilePage, StockPage } from './parts/PricesPage';
import { StaffSettings } from './parts/StaffSettings';
import { StockSteps } from './parts/StockSteps';

/** The fields of the stored settings a group saves, each with the word that names it in the save bar. */
export const FIELD_WORDS = {
  name: 'settings.name',
  formattedName: 'settings.formattedName',
  description: 'settings.description',
  markLetters: 'settings.markLetters',
  colour: 'settings.colourBrand',
  whiteHeader: 'settings.whiteHeader',
  whiteMenu: 'settings.whiteMenu',
  menuIcons: 'settings.menuIcons',
  languages: 'settings.languages',
  defaultLanguage: 'settings.defaultLanguage',
  prices: 'settings.prices.switch',
  stock: 'settings.stock.switch',
  reconcile: 'settings.reconcile.switch',
  failReasons: 'reasons.failReasons',
  cancelReasons: 'reasons.cancelReasons',
  quantityPicks: 'quantityPicks.title',
  shopPlace: 'shop.title',
  placeFromPhoto: 'photoPlace.setting',
  speakToType: 'speakSetting.title',
  changeDriver: 'driverChange.setting',
  owedLate: 'orderRules.owedLate',
  repackOnCorrect: 'orderRules.repackOnCorrect',
  usualPlaces: 'orderRules.usualPlaces',
  orderMemos: 'orderRules.orderMemos',
  deliverTomorrow: 'orderRules.deliverTomorrow',
  orderByMessage: 'orderRules.orderByMessage',
  speakMessage: 'orderRules.speakMessage',
  rowGoods: 'orderRules.rowGoods',
  changedMark: 'changedMark.setting',
  deliverySlip: 'slip.setting',
  customerTracking: 'track.setting',
} as const satisfies Record<keyof TenantConfig, string>;

/** How long the "Saved" mark stays by a page's title after a save. */
export const SAVED_SHOWN_MS = 4000;

type Field = keyof typeof FIELD_WORDS;

type Common = {
  /** The last part of the group's address and of its words (`settings.group.<id>`). */
  id: string;
  /** The heading of the landing the group sits under. */
  section: 'company' | 'people' | 'orders' | 'products';
  /** The last part of the operator's address of this section, under `/operator/clients/<code>/`. */
  operator: string;
  icon: typeof IconBox;
};

/** A group that holds real settings: the fields it saves, its page, its card's line, and what makes its values savable. */
type ReadyGroup = Common & {
  status: 'ready';
  /** The group's page: what the form draws under its title. */
  page: ComponentType<GroupPageProps>;
  /** A part under the page that keeps a record of its own and saves itself; none for who has no such page. */
  under?: ComponentType<PageProps>;
  fields: readonly Field[];
  /** The card's live line: what is set now. */
  summary: (config: TenantConfig, t: TFunction) => string;
  /** The colour a card draws beside its line, if the group has one. */
  swatch?: (config: TenantConfig) => string;
  /** The word of what is missing before the values may be saved, or none. */
  problem: (
    draft: TenantConfig,
  ) =>
    | 'settings.nameRequired'
    | 'settings.colourRequired'
    | 'settings.languagesRequired'
    | 'settings.markLettersNone'
    | null;
};

/** A group that keeps a record of its own, not the company's settings: its page saves itself, on its own version, and only those `allowed` see its card or its page. */
type ApartGroup = Common & {
  status: 'apart';
  page: ComponentType<PageProps>;
  allowed: (user: UserView) => boolean;
};

/** The eleven sections of the company's settings, in the order and the four headings the landing draws them (`SECTIONS`): the one list the landing and the routes read. */
export const GROUPS = [
  {
    id: 'branding',
    section: 'company',
    operator: 'branding',
    icon: IconBuilding,
    status: 'ready',
    page: BrandingPage,
    fields: GROUP_FIELDS.branding,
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
        : !isHexColour(draft.colour)
          ? 'settings.colourRequired'
          : draft.markLetters !== undefined && !markLettersAreDrawn(draft.markLetters)
            ? 'settings.markLettersNone'
            : null,
  },
  {
    id: 'languages',
    section: 'company',
    operator: 'languages',
    icon: IconLanguage,
    status: 'ready',
    page: LanguagesPage,
    fields: GROUP_FIELDS.languages,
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
    id: 'staff',
    section: 'people',
    operator: 'staff-setup',
    icon: IconUsers,
    status: 'apart',
    page: StaffSettings,
    // Units carry permissions, which only the root gives.
    allowed: (user) => user.root,
  },
  {
    id: 'customers',
    section: 'people',
    operator: 'customer-setup',
    icon: IconAddressBook,
    status: 'apart',
    page: CustomerSettings,
    // The own fields of the customers are set by the root alone, as the staff's are.
    allowed: (user) => user.root,
  },
  {
    id: 'orders',
    section: 'orders',
    operator: 'order-setup',
    icon: IconClipboardList,
    status: 'apart',
    page: OrderSettings,
    // How an order's code is made is set by the root alone, as the staff's code is.
    allowed: (user) => user.root,
  },
  {
    id: 'deliveries',
    section: 'orders',
    operator: 'delivery-setup',
    icon: IconTruckDelivery,
    status: 'apart',
    page: DeliverySettings,
    // How a delivery request's code is made is set by the root alone, as the staff's code is.
    allowed: (user) => user.root,
  },
  {
    id: 'reconcile',
    section: 'orders',
    operator: 'reconcile',
    icon: IconCash,
    status: 'ready',
    page: ReconcilePage,
    fields: ['reconcile'],
    summary: (config, t) =>
      t(reconcileOn(config) ? 'settings.reconcile.on' : 'settings.reconcile.off'),
    problem: () => null,
  },
  {
    id: 'flow',
    section: 'orders',
    operator: 'flow',
    icon: IconArrowsSplit,
    status: 'apart',
    page: FlowSettings,
    // The company's map of statuses is read by the root alone, as the lists' own fields are set.
    allowed: (user) => user.root,
  },
  {
    id: 'products',
    section: 'products',
    operator: 'product-setup',
    icon: IconBox,
    status: 'apart',
    page: ProductSettings,
    // The own fields of the products are set by the root alone, as the customers' are.
    allowed: (user) => user.root,
  },
  {
    id: 'prices',
    section: 'products',
    operator: 'prices',
    icon: IconCoin,
    status: 'ready',
    page: PricesPage,
    fields: ['prices'],
    summary: (config, t) =>
      t(
        config.prices === undefined
          ? 'settings.prices.unset'
          : config.prices
            ? 'settings.prices.required'
            : 'settings.prices.optional',
      ),
    problem: () => null,
  },
  {
    id: 'stock',
    section: 'products',
    operator: 'stock',
    icon: IconBuildingWarehouse,
    status: 'ready',
    page: StockPage,
    under: StockSteps,
    fields: ['stock'],
    summary: (config, t) => t(stockOn(config) ? 'settings.stock.on' : 'settings.stock.off'),
    problem: () => null,
  },
] as const satisfies readonly (ReadyGroup | ApartGroup)[];

export type SettingsGroup = (typeof GROUPS)[number];
export type GroupId = SettingsGroup['id'];
/** A group that holds real settings. */
export type SavedGroup = Extract<SettingsGroup, { status: 'ready' }>;

/** The four headings of the landing, in order, with the word of each. */
export const SECTIONS = [
  { section: 'company', word: 'settings.groupsCompany' },
  { section: 'people', word: 'settings.groupsPeople' },
  { section: 'orders', word: 'settings.groupsOrders' },
  { section: 'products', word: 'settings.groupsProducts' },
] as const;

/** The group an address names, a trailing slash allowed, or `undefined` for none or an unknown one. */
export const groupAt = (pathname: string): SettingsGroup | undefined =>
  GROUPS.find((group) => pathname.replace(/\/$/, '') === settingsAddress(group.id));

/** A group that keeps its own record. */
type ApartGroupOf = Extract<SettingsGroup, { status: 'apart' }>;

/** Whether a group keeps its own record. */
export const isApart = (group: SettingsGroup): group is ApartGroupOf => group.status === 'apart';

/** The groups open for a person, in the landing's order: those the root's ticks leave on (none given leaves every group on), and a group that keeps its own record only where `user` is allowed it. */
export const openGroups = (shown?: SettingsShown, user?: UserView): SettingsGroup[] =>
  GROUPS.filter(
    (group) =>
      shown?.[group.id] !== false &&
      (!isApart(group) || (user !== undefined && group.allowed(user))),
  );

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

/** Whether two values of a field are the same: a list is the same in any order, as the checkboxes may reorder the languages, and a record's keys in any order. */
export const sameValue = (a: unknown, b: unknown): boolean => {
  const sorted = (value: unknown) =>
    Array.isArray(value) ? [...(value as unknown[])].sort() : value;
  return sameShared(sorted(a), sorted(b));
};

/** The fields of a group that differ between the stored settings and the draft; none for a group that keeps its own record. */
export const changedFields = (
  group: SettingsGroup,
  stored: TenantConfig,
  draft: TenantConfig,
): readonly Field[] =>
  isSaved(group) ? group.fields.filter((field) => !sameValue(stored[field], draft[field])) : [];

/** Whether this group's fields differ between the stored settings and the draft. */
export const isDirty = (group: SettingsGroup, stored: TenantConfig, draft: TenantConfig): boolean =>
  changedFields(group, stored, draft).length > 0;
