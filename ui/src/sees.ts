import {
  addDays,
  can,
  dayCopy,
  dayIsValid,
  type DeliveryRequest,
  driversOf,
  type Employee,
  type EmployeeDoc,
  type Language,
  ORDER_LIST_DAYS,
  PERSONAL_ITEMS,
  type PersonalItem,
  type StaffFields,
  type StaffSetup,
  staffConfig,
  type UserView,
  madeOn,
} from '@credo/shared';
import type { ParseKeys, TFunction } from 'i18next';
import { useMemo } from 'react';
import { type CopyData, useCopies, useCopy, useSought } from './copies';
import { shownDay } from './day';
import type { PageProps } from './page';
import { idShown, licenceMark } from './staffNames';

/** What of the staff a person is drawn, the one place that says it: every device of a company holds the
 * same staff copy, whole, and a screen draws what the person's rights and the company's switches allow.
 * The server checks every write by itself. */

/** Whether a user is drawn the personal items: the right, and the company keeping any. */
export const seesPersonal = (user: UserView, fields: StaffFields) =>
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

/** Whether this person carries a delivery request: a device holds a day's whole, and a driver's own pages
 * draw what its driver is named on. The server refuses an act on any other by itself. */
export const carries = (user: UserView, request: DeliveryRequest) =>
  request.driver.id === user.person;

/** The requests this person carries, drawn from the lists the device holds: those made in the last seven days
 * (a delivery is kept under the day it was made, not the day it is for). `earlier` are those for a day before
 * today still waiting, the oldest first, and `today` the day's own that are not cancelled, those waiting first;
 * each by number. Ready as soon as today's list is held, the other days drawn as they come; `todayMissed` says
 * that today's could not be read while another is drawn.
 * Provisional: a delivery made more than six days ago is not drawn until the pages read all of the last 90 days. */
export function useCarried(page: PageProps) {
  const { user } = page;
  const day = page.today();
  const days = Array.from({ length: ORDER_LIST_DAYS }, (_, back) =>
    dayCopy('deliveries', addDays(day, -back)),
  );
  const copies = useCopies(days, page);
  const status = copies.held[0] ? ('ready' as const) : copies.status;
  const mine = copies.held
    .flatMap((held) => (held?.records ?? []).map(({ record }) => record))
    .filter((one) => carries(user, one));
  const waiting = (one: DeliveryRequest) => one.state === 'waiting';
  const now = mine.filter((one) => one.day === day);
  return {
    status,
    /** A read of one of the days failed, whatever is held. */
    failed: copies.failed,
    checkFailed: copies.heldFailed && status === 'ready',
    /** A day was never read and could not be now: the list leaves it out. */
    dayMissed: copies.dayMissed && status === 'ready',
    todayMissed: copies.missed[0],
    refresh: copies.refresh,
    reload: copies.reload,
    earlier: mine
      .filter((one) => one.day < day && waiting(one))
      .sort((a, b) => a.day.localeCompare(b.day)),
    today: [...now.filter(waiting), ...now.filter((one) => one.state === 'delivered')],
  };
}

/** The requests for one delivery day, drawn from the lists of the seven days ending that day, which are the days
 * they were most likely made on (a delivery is kept under the day it was made): the same shape as one copy, ready
 * once every list has answered and one is held. Provisional: a request made more than six days before its day, or after it, is not drawn
 * until the pages read the whole window of `madeDaysFor`. */
export function useDeliveriesFor(page: PageProps, day: string) {
  const days = Array.from({ length: ORDER_LIST_DAYS }, (_, back) =>
    dayCopy('deliveries', addDays(day, -back)),
  );
  const copies = useCopies(days, page, { every: true });
  const records = copies.held
    .flatMap((held) => held?.records ?? [])
    .filter(({ record }) => record.day === day)
    .sort((a, b) => a.record.number.localeCompare(b.record.number));
  // A list is never drawn as whole while one of its days could not be read.
  const status =
    copies.status === 'loading'
      ? ('loading' as const)
      : copies.dayMissed
        ? ('failed' as const)
        : ('ready' as const);
  return {
    status,
    data: status === 'ready' ? { records } : null,
    checkFailed: copies.heldFailed,
    check: copies.check,
    reload: copies.reload,
  };
}

/** One delivery request with its version, drawn from the copy of the day its id says it was made, which is
 * checked at each open: for a driver's own page (`own`) only one this person carries. None, once `status` is
 * ready, is a request the list does not hold. */
export function useDelivery(
  page: PageProps,
  { id }: { id: string },
  { own = false }: { own?: boolean } = {},
) {
  const made = madeOn(id);
  const copy = useCopy(dayCopy('deliveries', made ?? ''), page, { every: true });
  const doc =
    copy.data?.records.find(
      ({ record }) => record.id === id && (!own || carries(page.user, record)),
    ) ?? null;
  return { ...copy, doc, status: useSought(copy, doc !== null) };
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
  fields: StaffFields,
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
