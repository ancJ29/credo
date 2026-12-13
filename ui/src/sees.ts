import {
  can,
  dayIsValid,
  driversOf,
  type Employee,
  type EmployeeDoc,
  type Language,
  PERSONAL_ITEMS,
  type PersonalItem,
  type StaffFields,
  type StaffSetup,
  staffConfig,
  type UserView,
} from '@credo/shared';
import type { ParseKeys, TFunction } from 'i18next';
import { useMemo } from 'react';
import { type CopyData, useCopy } from './copies';
import { shownDay } from './day';
import type { PageProps } from './page';
import { idShown, licenceMark } from './staffNames';

/** What of the staff a person is drawn, the one place that says it: every device of a company holds the
 * same staff copy, whole, and a screen draws what the person's rights and the company's switches allow.
 * The server checks every write by itself. */

/** Whether a user is drawn the personal items: the right, and the company keeping any. */
export const seesPersonal = (user: UserView, fields: Required<StaffFields>) =>
  can(user, 'staff.canSeePersonal') && PERSONAL_ITEMS.some((item) => fields[item]);

/** A person as this user is drawn them: the short name and the second phone only while the company keeps
 * them, and the personal items only to who holds the right, those switched on. */
export function personSeen(
  { employee, ...doc }: EmployeeDoc,
  user: UserView,
  setup: Partial<StaffSetup>,
): EmployeeDoc {
  const { fields } = staffConfig(setup);
  const { personal = {}, shortName, extra, ...rest } = employee;
  const { personalPhone, ...others } = extra;
  const items = seesPersonal(user, fields)
    ? PERSONAL_ITEMS.filter((item) => fields[item] && personal[item] !== undefined)
    : [];
  return {
    ...doc,
    employee: {
      ...rest,
      ...(fields.shortName && shortName !== undefined ? { shortName } : {}),
      ...(items.length > 0
        ? { personal: Object.fromEntries(items.map((item) => [item, personal[item]])) }
        : {}),
      extra: fields.personalPhone && personalPhone !== undefined ? extra : others,
    },
  };
}

/** The staff's copy, its people as this user is drawn them: the list, a person's page and its edit, the
 * quick view and the search all take them from here, and no page reads the copy itself. */
export function useStaff(page: PageProps) {
  const copy = useCopy('staff', page);
  const { user } = page;
  const held: CopyData['staff'] | null = copy.data;
  const data = useMemo(
    () => held && { ...held, people: held.people.map((doc) => personSeen(doc, user, held.setup)) },
    [held, user],
  );
  return { ...copy, data };
}

/** The people the office may name as a driver, worked out from the staff's copy by the function the server
 * asks before it writes one on an order. */
export function useDrivers(page: PageProps) {
  const copy = useStaff(page);
  const { data } = copy;
  const drivers = useMemo(
    () =>
      data
        ? driversOf(
            data.setup,
            data.people.map(({ employee }) => employee),
          )
        : [],
    [data],
  );
  return { status: copy.status, reload: copy.reload, drivers };
}

/** A person's personal items as the boxes of a form and the columns of a file hold them: for each, the
 * item it is of, whose switch keeps it, and its word. One more item is one more box here. */
export const PERSONAL_BOXES = {
  idCard: { item: 'idCard', word: 'fields.idCard' },
  licenceNumber: { item: 'licence', word: 'fields.licenceNumber' },
  licenceClass: { item: 'licence', word: 'fields.licenceClass' },
  licenceExpires: { item: 'licence', word: 'fields.licenceExpires' },
  birthDate: { item: 'birthDate', word: 'fields.birthDate' },
  startDate: { item: 'startDate', word: 'fields.startDate' },
  address: { item: 'address', word: 'fields.address' },
} as const satisfies Record<string, { item: PersonalItem; word: ParseKeys }>;
/** The word of each item where it is named whole: a licence is one, whatever its boxes. */
export const PERSONAL_WORDS = {
  idCard: PERSONAL_BOXES.idCard.word,
  licence: 'setup.fieldLicence',
  startDate: PERSONAL_BOXES.startDate.word,
  birthDate: PERSONAL_BOXES.birthDate.word,
  address: PERSONAL_BOXES.address.word,
} as const satisfies Record<PersonalItem, ParseKeys>;
export type PersonalKey = keyof typeof PERSONAL_BOXES;
/** What a form holds of the personal items, as typed: one text a box. */
export type PersonalTexts = Record<PersonalKey, string>;
export const NO_PERSONAL = Object.fromEntries(
  Object.keys(PERSONAL_BOXES).map((key) => [key, '']),
) as PersonalTexts;

/** What a person holds of the personal items, as the boxes' texts. */
export function personalTextsOf({ personal = {} }: Pick<Employee, 'personal'>): PersonalTexts {
  const { licence = {}, ...items } = personal;
  return {
    ...NO_PERSONAL,
    ...items,
    ...(licence.number === undefined ? {} : { licenceNumber: licence.number }),
    ...(licence.class === undefined ? {} : { licenceClass: licence.class }),
    ...(licence.expires === undefined ? {} : { licenceExpires: licence.expires }),
  };
}

/** One personal item as a person's page and the quick view read it: its word, its value ('' where the
 * person has none) and the mark of a licence that ends soon or has ended. */
export type PersonalLine = {
  label: string;
  value: string;
  mark?: { text: string; meaning: 'danger' | 'warning' };
};

/** The personal items the company keeps as lines to read, in the order they are drawn, two by two: the ID
 * card and the birth date, the licence and its end, the start date and the address. */
export function personalLines(
  texts: PersonalTexts,
  fields: Required<StaffFields>,
  { t, language, today }: { t: TFunction; language: Language; today: string },
): PersonalLine[][] {
  const line = (key: PersonalKey, value: string, mark?: PersonalLine['mark']): PersonalLine[] =>
    fields[PERSONAL_BOXES[key].item] ? [{ label: t(PERSONAL_BOXES[key].word), value, mark }] : [];
  const day = (value: string) => (dayIsValid(value) ? shownDay(value, language) : value);
  const { licenceNumber: number, licenceClass, licenceExpires } = texts;
  const ends = dayIsValid(licenceExpires) ? licenceMark(licenceExpires, today) : null;
  return [
    [...line('idCard', idShown(texts.idCard)), ...line('birthDate', day(texts.birthDate))],
    [
      ...line(
        'licenceNumber',
        number !== '' && licenceClass !== ''
          ? t('person.licenceShown', { number, class: licenceClass })
          : number || licenceClass,
      ),
      ...line(
        'licenceExpires',
        day(licenceExpires),
        ends === null
          ? undefined
          : ends.kind === 'ended'
            ? { text: t('person.licenceExpired'), meaning: 'danger' }
            : { text: t('person.licenceLeft', { count: ends.days }), meaning: 'warning' },
      ),
    ],
    [...line('startDate', day(texts.startDate)), ...line('address', texts.address)],
  ];
}
