import {
  type ClientListItem,
  HOME_BOX,
  type SignInMethods,
  type StaffSwitches,
} from '@credo/shared';
import {
  IconEye,
  IconFileSettings,
  IconKey,
  IconLock,
  IconServer,
  IconTrash,
  IconUsers,
} from '@tabler/icons-react';
import type { TFunction } from 'i18next';
import type { SettingsGroup } from './settingsGroups';

/** The row above the eleven sections: which of them the company's root may set. Its page is the ticks. */
export const ROOT_ROW = { id: 'settings-shown', icon: IconEye, name: 'operator.shown' } as const;

/** The staff record's items: no row of the company's page, the one row inside Nhân viên that opens them. */
export const STAFF_ROW = { id: 'staff', icon: IconUsers, name: 'operator.staffSwitches' } as const;

/** The two groups of the operator's own rows, in order, each with the word of its label. */
export const OPERATOR_GROUPS = [
  { group: 'signIn', word: 'operator.sectionSignIn' },
  { group: 'storage', word: 'operator.sectionStorage' },
] as const;

/** The operator's own rows under "Quản trị viên", in the order the page draws them, each in one of `OPERATOR_GROUPS`. */
export const OPERATOR_ROWS = [
  { id: 'sign-in-methods', group: 'signIn', icon: IconLock, name: 'operator.methodsButton' },
  { id: 'root-password', group: 'signIn', icon: IconKey, name: 'operator.rootPassword' },
  { id: 'settings-file', group: 'storage', icon: IconFileSettings, name: 'operator.settingsFile' },
  { id: 'move', group: 'storage', icon: IconServer, name: 'operator.box' },
] as const;

/** The delete, last on the page and in the danger tone, with the line under its name. */
export const DELETE_ROW = {
  id: 'delete',
  icon: IconTrash,
  name: 'operator.deleteCompany',
  purpose: 'operator.deletePurpose',
} as const;

/** The last part of the address of every page of a company's settings: the eleven sections' (each entry of `GROUPS` names its own), the ticks, the operator's own rows, the delete, and the staff record's items (opened from Nhân viên, no row of the company page). */
export type CompanyGroupId =
  | SettingsGroup['operator']
  | typeof ROOT_ROW.id
  | (typeof OPERATOR_ROWS)[number]['id']
  | typeof DELETE_ROW.id
  | typeof STAFF_ROW.id;

/** The address of a company's page, or of one group of it: the one place it is made. */
export const companyAddress = (code: string, id?: CompanyGroupId): string =>
  id ? `/operator/clients/${code}/${id}` : `/operator/clients/${code}`;

/** The four sign-in methods, each with the word that names it, in the order the page draws them. */
export const METHOD_WORDS = [
  ['code', 'operator.methodCode'],
  ['email', 'operator.methodEmail'],
  ['qr', 'operator.methodQr'],
  ['passkey', 'operator.methodPasskey'],
] as const satisfies readonly (readonly [keyof SignInMethods, string])[];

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
export const namesOn = (names: readonly string[]): string => names.map(whole).join(', ');

/** The sign-in methods that are on, named. */
export const methodsLine = (methods: SignInMethods, t: TFunction): string =>
  namesOn(METHOD_WORDS.filter(([key]) => methods[key]).map(([, word]) => t(word)));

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
