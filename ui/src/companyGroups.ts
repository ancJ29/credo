import {
  type ClientListItem,
  HOME_BOX,
  type SettingsShown,
  SHOWN_GROUPS,
  type SignInMethods,
  type StaffSwitches,
} from '@credo/shared';
import {
  IconAddressBook,
  IconBox,
  IconBuilding,
  IconEye,
  IconArrowsSplit,
  IconFileSettings,
  IconKey,
  IconLanguage,
  IconLock,
  IconSitemap,
  IconServer,
  IconTrash,
  IconUsers,
} from '@tabler/icons-react';
import type { TFunction } from 'i18next';

/** The groups of what credo sets for one company, in the order its page draws them: the one list the page, the list's menu and the back links read. `id` is the last part of the group's address; `danger` is the delete. */
export const COMPANY_GROUPS = [
  {
    id: 'settings-shown',
    section: 'brand',
    icon: IconEye,
    name: 'operator.shown',
    purpose: 'operator.shownPurpose',
  },
  {
    id: 'branding',
    section: 'brand',
    icon: IconBuilding,
    name: 'settings.group.branding.name',
  },
  {
    id: 'languages',
    section: 'brand',
    icon: IconLanguage,
    name: 'settings.group.languages.name',
  },
  {
    id: 'settings-file',
    section: 'brand',
    icon: IconFileSettings,
    name: 'operator.settingsFile',
    purpose: 'operator.settingsFilePurpose',
  },
  {
    id: 'flow',
    section: 'brand',
    icon: IconArrowsSplit,
    name: 'settings.group.flow.name',
    purpose: 'settings.group.flow.purpose',
  },
  {
    id: 'sign-in-methods',
    section: 'signIn',
    icon: IconLock,
    name: 'operator.methodsButton',
  },
  {
    id: 'root-password',
    section: 'signIn',
    icon: IconKey,
    name: 'operator.rootPassword',
    purpose: 'operator.rootPurpose',
  },
  {
    id: 'staff-setup',
    section: 'staff',
    icon: IconSitemap,
    name: 'operator.staffSetup',
    purpose: 'settings.group.staff.purpose',
  },
  {
    id: 'staff',
    section: 'staff',
    icon: IconUsers,
    name: 'operator.staffSwitches',
  },
  {
    id: 'customer-setup',
    section: 'lists',
    icon: IconAddressBook,
    name: 'settings.group.customers.name',
    purpose: 'settings.group.customers.purpose',
  },
  {
    id: 'product-setup',
    section: 'lists',
    icon: IconBox,
    name: 'settings.group.products.name',
    purpose: 'settings.group.products.purpose',
  },
  {
    id: 'move',
    section: 'storage',
    icon: IconServer,
    name: 'operator.box',
  },
  {
    id: 'delete',
    section: 'danger',
    icon: IconTrash,
    name: 'operator.deleteCompany',
    purpose: 'operator.deletePurpose',
    danger: true,
  },
] as const;

export type CompanyGroup = (typeof COMPANY_GROUPS)[number];
export type CompanyGroupId = CompanyGroup['id'];

/** The six headings of a company's page, in order, with the word of each. */
export const COMPANY_SECTIONS = [
  { section: 'brand', word: 'operator.sectionBrand' },
  { section: 'signIn', word: 'operator.sectionSignIn' },
  { section: 'staff', word: 'operator.sectionStaff' },
  { section: 'lists', word: 'operator.sectionLists' },
  { section: 'storage', word: 'operator.sectionStorage' },
  { section: 'danger', word: 'operator.sectionDanger' },
] as const;

/** The address of a company's page, or of one group of it: the one place it is made. */
export const companyAddress = (code: string, id?: CompanyGroupId): string =>
  id ? `/operator/clients/${code}/${id}` : `/operator/clients/${code}`;

/** The groups of the company's Settings credo may hide, each with the word that names it and the line under it, in the order the page draws them. */
export const SHOWN_WORDS = [
  ['branding', 'settings.group.branding.name', 'operator.brandingPurpose'],
  ['languages', 'settings.group.languages.name', 'operator.languagesPurpose'],
  ['staff', 'settings.group.staff.name', 'settings.group.staff.purpose'],
  ['customers', 'settings.group.customers.name', 'settings.group.customers.purpose'],
  ['products', 'settings.group.products.name', 'settings.group.products.purpose'],
] as const satisfies readonly (readonly [(typeof SHOWN_GROUPS)[number], string, string])[];

/** The four sign-in methods, each with the word that names it and, where it has one, the line under it, in the order the page draws them. */
export const METHOD_WORDS = [
  ['code', 'operator.methodCode', 'operator.methodCodeLine'],
  ['email', 'operator.methodEmail', 'operator.methodEmailLine'],
  ['qr', 'operator.methodQr', 'operator.methodQrLine'],
  ['passkey', 'operator.methodPasskey', null],
] as const satisfies readonly (readonly [keyof SignInMethods, string, string | null])[];

/** The staff record's items, each with the word that names it, in the order the page draws them. */
export const SWITCH_WORDS = [
  ['shortName', 'setup.fieldShortName'],
  ['avatar', 'setup.fieldPhoto'],
  ['personalPhone', 'setup.fieldPersonalPhone'],
  ['idCard', 'setup.fieldIdCard'],
  ['licence', 'setup.fieldLicence'],
  ['birthDate', 'setup.fieldBirthDate'],
  ['startDate', 'setup.fieldStartDate'],
  ['address', 'setup.fieldAddress'],
] as const satisfies readonly (readonly [keyof StaffSwitches, string])[];

/** A name that is never broken across lines: its spaces are no-break spaces. */
const whole = (name: string): string => name.replaceAll(' ', ' ');

/** The ones that are on, each name whole, a comma and a space between them: a line breaks only there. */
const namesOn = (names: readonly string[]): string => names.map(whole).join(', ');

/** The sign-in methods that are on, named. */
export const methodsLine = (methods: SignInMethods, t: TFunction): string =>
  namesOn(METHOD_WORDS.filter(([key]) => methods[key]).map(([, word]) => t(word)));

/** The groups of its Settings the company is shown, named, or the word that none is. */
export const shownLine = (shown: SettingsShown, t: TFunction): string => {
  const on = SHOWN_WORDS.filter(([key]) => shown[key]).map(([, word]) => t(word));
  return on.length === 0 ? t('operator.shownNone') : namesOn(on);
};

/** The staff record's items that are on, named, or the word that none is. */
export const switchesLine = (switches: StaffSwitches, t: TFunction): string => {
  const on = SWITCH_WORDS.filter(([key]) => switches[key]).map(([, word]) => t(word));
  return on.length === 0 ? t('operator.switchesNone') : namesOn(on);
};

/** The company's server, and the move under way if there is one. */
export const storageLine = (client: ClientListItem, t: TFunction): string => {
  const box = client.box ?? HOME_BOX;
  if (client.move?.form === 'copying') {
    return t('operator.boxCopying', { box, to: client.move.box });
  }
  if (client.move?.form === 'sweeping') {
    return t('operator.boxSweeping', { box, from: client.move.box });
  }
  return box;
};
