import {
  can,
  priceSightOf,
  dayCopy,
  dayIsValid,
  type DeliveryRequest,
  driversOf,
  type Employee,
  type FlowConfig,
  type FlowRecord,
  type EmployeeDoc,
  type Language,
  PERSONAL_ITEMS,
  type PersonalItem,
  type Presses,
  type PressWho,
  type StaffFields,
  type StaffSetup,
  staffConfig,
  type UserView,
  madeOn,
  mayArrange,
  movesFrom,
  numberOrder,
} from '@credo/shared';
import type { ParseKeys, TFunction } from 'i18next';
import { useMemo } from 'react';
import { useSteady } from './useSteady';
import type { CodesNow } from './codeNow';
import { type CopyData, useCopy, useMadeDays, useSought } from './copies';
import { shownDay } from './day';
import type { PageProps } from './page';
import { idShown, licenceMark } from './staffNames';

/** What of the staff a person is drawn, the one place that says it: every device of a company holds the
 * same people in its staff copy, the personal items only where the person may see them (the server leaves
 * them out for anyone else), and a screen draws what the person's rights and the company's switches allow.
 * The server checks every write by itself. */

/** Whether this user may arrange the round of `driver` (their id), or, with none named, every driver's: `mayArrange`. */
export const mayArrangeHere = (user: UserView, driver?: string) =>
  mayArrange(user, user.person, driver);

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
export function useStaff(page: PageProps, { enabled = true }: { enabled?: boolean } = {}) {
  const copy = useCopy('staff', page, { enabled });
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

/** Whether the office may name this person a driver, a locked one judged as if not: then notes may be waiting on them,
 * which a lock or a delete leaves under their name. Read from the staff's copy; how many wait is in no cheap read. */
export function useMayDeliver(page: PageProps, id: string) {
  const { data } = useStaff(page);
  if (!data) return false;
  const found = data.people.filter(({ employee }) => employee.id === id);
  const judged = found.map(({ employee }) => ({ ...employee, archived: false }));
  return driversOf(data.setup, judged).length > 0;
}

/** Whether the signed-in person has a record in the staff's list: a root made before any person has none. */
export const hasRecord = (user: UserView) => user.person !== undefined;

/** The person signed in, as the staff's copy holds them: the one row of `people` the user's own id names. */
export const mineOf = <Row extends { employee: { id: string } }>(
  people: readonly Row[],
  user: UserView,
) => people.find(({ employee }) => employee.id === user.person);

/** Whether this person carries a delivery request: a device holds a day's whole, and a driver's own pages
 * draw what its driver is named on. The server refuses an act on any other by itself. */
export const carries = (user: UserView, request: Pick<DeliveryRequest, 'driver'>) =>
  request.driver.id === user.person;

/** Who a press of this person is judged for (`mayPress`): their rights, their own id and their department's. */
export const pressWho = (user: UserView, department?: string | null): PressWho => ({
  root: user.root,
  permissions: user.permissions,
  employeeId: user.person,
  department,
});

/** The statuses this person may move a record to from where it stands, by the company's map: the engine's
 * `movesFrom`, given who the person is (their rights and, for a delivery, whether it is their own) and, where
 * the company limits who presses a step, its lists and the person's department. */
export const movesFor = (
  user: UserView,
  flow: FlowConfig,
  kind: string,
  record: FlowRecord,
  language: Language,
  { presses, department }: { presses?: Presses; department?: string | null } = {},
) => movesFrom(flow, kind, record, pressWho(user, department), language, presses);

/** A delivery request's place in a list drawn by delivery day: by its driver's code as it is shown (today's, the kept one where that is not read), then by number. */
export const byDriverThenNumber = (codes: CodesNow) => (a: DeliveryRequest, b: DeliveryRequest) =>
  codes('staff', a.driver).localeCompare(codes('staff', b.driver)) ||
  numberOrder(a.number, b.number);

/** The requests this person carries, drawn from the lists of the last `MADE_DAYS` the device reads `DAYS_A_BATCH` days at a
 * time (`useMadeDays`: a delivery is kept under the day it was made, not the day it is for, and may be for a day
 * `SEND_AHEAD_DAYS` on). `earlier` are those for a day before today still waiting, the oldest first, and `today` the day's own
 * that are not cancelled, those waiting first; each by number. `all` is every one carried, whatever its day or state. Ready once the newest day is held and drawing what
 * is read so far; `whole` says that every day is, and until then the page draws no "there is none". */
export function useCarried(page: PageProps, { enabled = true }: { enabled?: boolean } = {}) {
  const { user } = page;
  const day = page.today();
  const made = useMadeDays('deliveries', day, page, day, { enabled });
  const records = useSteady(made.docs.map(({ record }) => record));
  // Worked out again only when a note, the person or the day changes, so what reads them does not at each draw.
  const carried = useMemo(() => {
    const mine = records.filter((one) => carries(user, one));
    const waiting = (one: DeliveryRequest) => one.state === 'waiting';
    const now = mine
      .filter((one) => one.day === day)
      .sort((a, b) => numberOrder(a.number, b.number));
    return {
      /** Every request this person carries, of any day and any state, by number. */
      all: [...mine].sort((a, b) => numberOrder(a.number, b.number)),
      earlier: mine
        .filter((one) => one.day < day && waiting(one))
        .sort((a, b) => a.day.localeCompare(b.day) || numberOrder(a.number, b.number)),
      today: [...now.filter(waiting), ...now.filter((one) => one.state === 'delivered')],
    };
  }, [records, user, day]);
  return {
    made,
    status: made.status,
    checkFailed: made.checkFailed && made.status === 'ready',
    reload: made.retry,
    ...carried,
  };
}

/** The requests for one delivery day, or for the days `day` to `to` (by day, then driver, then number), drawn from the lists of the last `MADE_DAYS` (`useMadeDays`): the same shape as
 * one copy, by driver's code and number, drawing what is read so far. `whole` says every list is held: until
 * then a page says how far it has read and draws no count, no sum and no "there is none". */
export function useDeliveriesFor(
  page: PageProps,
  day: string,
  codes: CodesNow,
  to: string = day,
  { enabled = true }: { enabled?: boolean } = {},
) {
  const made = useMadeDays('deliveries', day, page, to, { enabled });
  const records = useMemo(
    () =>
      made.docs
        .filter(({ record }) => record.day >= day && record.day <= to)
        .sort(
          (a, b) =>
            a.record.day.localeCompare(b.record.day) ||
            byDriverThenNumber(codes)(a.record, b.record),
        ),
    [made.docs, day, to, codes],
  );
  return {
    made,
    status: made.status,
    data: made.status === 'ready' ? { records } : null,
    checkFailed: made.checkFailed,
    check: made.check,
    reload: made.retry,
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
  // Both pages answer an address that is no delivery's id before they call this, and an order's link is a filed id.
  const copy = useCopy(dayCopy('deliveries', madeOn(id) as string), page, { every: true });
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

/** What a person holds of each personal item as the page writes it: a day as the language writes it, an ID card in its groups of three, a licence as its number and its class; what is empty is `''`, which the screen says with its dash. The one place that writes them, read by the page's and the quick view's lines and by the staff table's columns. */
export function personalShown(
  texts: PersonalTexts,
  { t, language }: { t: TFunction; language: Language },
) {
  const day = (value: string) => (dayIsValid(value) ? shownDay(value, language) : value);
  const { licenceNumber: number, licenceClass } = texts;
  return {
    idCard: idShown(texts.idCard),
    birthDate: day(texts.birthDate),
    licence:
      number !== '' && licenceClass !== ''
        ? t('person.licenceShown', { number, class: licenceClass })
        : number || licenceClass,
    licenceExpires: day(texts.licenceExpires),
    startDate: day(texts.startDate),
    address: texts.address,
  };
}

/** The personal items the company keeps as lines to read, in the order they are drawn, two by two: the ID
 * card and the birth date, the licence and its end, the start date and the address. */
export function personalLines(
  texts: PersonalTexts,
  fields: StaffFields,
  { t, language, today }: { t: TFunction; language: Language; today: string },
): PersonalLine[][] {
  const line = (key: PersonalKey, value: string, mark?: PersonalLine['mark']): PersonalLine[] =>
    fields[PERSONAL_BOXES[key].item] ? [{ label: t(PERSONAL_BOXES[key].word), value, mark }] : [];
  const shown = personalShown(texts, { t, language });
  const ends = dayIsValid(texts.licenceExpires) ? licenceMark(texts.licenceExpires, today) : null;
  return [
    [...line('idCard', shown.idCard), ...line('birthDate', shown.birthDate)],
    [
      ...line('licenceNumber', shown.licence),
      ...line(
        'licenceExpires',
        shown.licenceExpires,
        ends === null
          ? undefined
          : ends.kind === 'ended'
            ? { text: t('person.licenceExpired'), meaning: 'danger' }
            : { text: t('person.licenceLeft', { count: ends.days }), meaning: 'warning' },
      ),
    ],
    [...line('startDate', shown.startDate), ...line('address', shown.address)],
  ];
}

/** Whether a user is drawn prices, amounts and totals: the one place the screens ask. */
export const seesPrices = (user: UserView) => priceSightOf(user) === 'prices';

/** Whether a user is drawn the sum a delivery collects: whoever sees prices, and whoever delivers or closes a driver's day. */
export const seesCollect = (user: UserView) => priceSightOf(user) !== 'none';
