import {
  type DeliveryRequest,
  type Employee,
  type EmployeeDoc,
  NO_FIELDS,
  PERSONAL_ITEMS,
  resolvePermissions,
  type StaffFields,
  staffConfig,
  type UserView,
} from '@credo/shared';
import { demoId } from '@credo/shared/demo';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { CodesNow } from './codeNow';
import { shownDay } from './day';
import {
  byDriverThenNumber,
  mineOf,
  NO_PERSONAL,
  PERSONAL_BOXES,
  PERSONAL_WORDS,
  personalLines,
  personalShown,
  personalTextsOf,
  personSeen,
  seesPersonal,
} from './sees';

const PERSONAL = {
  idCard: '000123456789',
  licence: { number: 'B200123', class: 'B2', expires: '2030-05-01' },
  startDate: '2024-01-02',
  birthDate: '1990-02-03',
  address: '12 Lê Lợi',
} as const;
const employee: Employee = {
  id: demoId(1),
  code: 'EMP-0001',
  name: 'Trần Thị Lan',
  department: null,
  position: null,
  shortName: 'Lan T',
  personal: PERSONAL,
  permissions: {},
  archived: false,
  extra: { phone: '0901', personalPhone: '0902', note: 'n' },
};
const doc: EmployeeDoc = {
  employee,
  version: demoId(9),
  signIn: { name: 'EMP-0001', ready: true },
};
const user = (over: Partial<UserView> = {}): UserView => ({
  name: 'A',
  root: false,
  permissions: resolvePermissions([]),
  ...over,
});
const root = user({ root: true });
const holder = user({ permissions: resolvePermissions([{ 'staff.canSeePersonal': true }]) });
const viewer = user({ permissions: resolvePermissions([{ 'staff.canView': true }]) });
const fieldsWith = (on: Partial<StaffFields>) => ({
  fields: { ...NO_FIELDS, ...on },
});
const ALL = fieldsWith({
  personalPhone: true,
  shortName: true,
  ...Object.fromEntries(PERSONAL_ITEMS.map((item) => [item, true])),
});

describe('what a user is drawn of a person', () => {
  it('is the person whole to the root and to who holds the right, and none of the personal items to anyone else', () => {
    for (const who of [root, holder]) {
      expect(seesPersonal(who, staffConfig(ALL).fields)).toBe(true);
      expect(personSeen(doc, who, ALL)).toEqual(doc);
    }
    expect(seesPersonal(viewer, staffConfig(ALL).fields)).toBe(false);
    const { personal: _personal, ...rest } = employee;
    expect(personSeen(doc, viewer, ALL)).toEqual({ ...doc, employee: rest });
  });

  it('is only what the company keeps, whoever looks: each item, the short name and the second phone by its own switch', () => {
    const none = personSeen(doc, root, {}).employee;
    expect(none).not.toHaveProperty('personal');
    expect(none).not.toHaveProperty('shortName');
    expect(none.extra).toEqual({ phone: '0901', note: 'n' });
    expect(seesPersonal(root, staffConfig({}).fields)).toBe(false);
    for (const item of PERSONAL_ITEMS) {
      const seen = personSeen(doc, root, fieldsWith({ [item]: true })).employee;
      expect(seen.personal, item).toEqual({ [item]: PERSONAL[item] });
    }
    expect(personSeen(doc, viewer, fieldsWith({ shortName: true })).employee.shortName).toBe(
      'Lan T',
    );
  });

  it('says nothing of an item the person has none of', () => {
    const bare = { ...doc, employee: { ...employee, extra: {} } };
    delete bare.employee.personal;
    delete bare.employee.shortName;
    expect(personSeen(bare, root, ALL)).toEqual(bare);
  });
});

describe('the person signed in', () => {
  it('is the row of the staff the user’s own id names, none for a user with no person', () => {
    const rows = [{ employee: { id: 'a' } }, { employee: { id: 'b' } }];
    expect(mineOf(rows, { name: 'x', root: true, permissions: {}, person: 'b' })).toBe(rows[1]);
    expect(mineOf(rows, { name: 'x', root: true, permissions: {} })).toBeUndefined();
  });
});

describe('the personal items', () => {
  it('have one word and one switch each, and a person’s fill the boxes of a form', () => {
    expect(new Set(Object.values(PERSONAL_BOXES).map(({ item }) => item))).toEqual(
      new Set(PERSONAL_ITEMS),
    );
    expect(Object.keys(PERSONAL_WORDS).sort()).toEqual([...PERSONAL_ITEMS].sort());
    expect(personalTextsOf({})).toEqual(NO_PERSONAL);
    expect(personalTextsOf({ personal: { licence: {} } })).toEqual(NO_PERSONAL);
    expect(personalTextsOf(employee)).toEqual({
      idCard: '000123456789',
      licenceNumber: 'B200123',
      licenceClass: 'B2',
      licenceExpires: '2030-05-01',
      startDate: '2024-01-02',
      birthDate: '1990-02-03',
      address: '12 Lê Lợi',
    });
  });

  it('read as lines, two by two, each only while the company keeps it, a licence’s end marked when it is near or past', () => {
    const t = ((key: string, values?: object) =>
      values ? `${key} ${JSON.stringify(values)}` : key) as unknown as Parameters<
      typeof personalLines
    >[2]['t'];
    const lines = (texts: Partial<typeof NO_PERSONAL>, fields = ALL, today = '2026-12-13') =>
      personalLines({ ...NO_PERSONAL, ...texts }, staffConfig(fields).fields, {
        t,
        language: 'en',
        today,
      });
    const held = personalTextsOf(employee);
    expect(lines(held).map((pair) => pair.map(({ value }) => value))).toEqual([
      ['000 123 456 789', shownDay('1990-02-03', 'en')],
      ['person.licenceShown {"number":"B200123","class":"B2"}', shownDay('2030-05-01', 'en')],
      [shownDay('2024-01-02', 'en'), '12 Lê Lợi'],
    ]);
    expect(lines(held, fieldsWith({ address: true })).map((pair) => pair.length)).toEqual([
      0, 0, 1,
    ]);
    expect(lines({ licenceClass: 'B2' })[1][0].value).toBe('B2');
    expect(lines({ licenceNumber: 'X1' })[1][0].value).toBe('X1');
    const mark = (licenceExpires: string) => lines({ licenceExpires })[1][1].mark;
    expect(mark('2030-05-01')).toBeUndefined();
    expect(mark('')).toBeUndefined();
    expect(mark('2026-12-01')).toEqual({ text: 'person.licenceExpired', meaning: 'danger' });
    expect(mark('2026-12-23')).toEqual({
      text: 'person.licenceLeft {"count":10}',
      meaning: 'warning',
    });
  });
});

describe('the personal items as the page writes them', () => {
  const t = ((key: string, values?: object) =>
    values ? `${key} ${JSON.stringify(values)}` : key) as unknown as Parameters<
    typeof personalShown
  >[1]['t'];
  const shown = (texts: Partial<typeof NO_PERSONAL>, language: 'en' | 'vi' = 'en') =>
    personalShown({ ...NO_PERSONAL, ...texts }, { t, language });

  it('are a day as the language writes it, an ID card in its groups, a licence as its number and class, and the rest as typed', () => {
    expect(shown(personalTextsOf(employee), 'vi')).toEqual({
      idCard: '000 123 456 789',
      birthDate: shownDay('1990-02-03', 'vi'),
      licence: 'person.licenceShown {"number":"B200123","class":"B2"}',
      licenceExpires: shownDay('2030-05-01', 'vi'),
      startDate: shownDay('2024-01-02', 'vi'),
      address: '12 Lê Lợi',
    });
  });

  it('are empty where the person holds none, a licence being either of its two boxes, and a day not read as one is left as typed', () => {
    expect(shown({})).toEqual({
      idCard: '',
      birthDate: '',
      licence: '',
      licenceExpires: '',
      startDate: '',
      address: '',
    });
    expect(shown({ licenceNumber: 'X1' }).licence).toBe('X1');
    expect(shown({ licenceClass: 'B2' }).licence).toBe('B2');
    expect(shown({ birthDate: 'soon', idCard: '123' })).toMatchObject({
      birthDate: 'soon',
      idCard: '123',
    });
  });
});

describe('what a person is drawn is decided in one file', () => {
  it('no other file of the app reads the staff’s copy itself, a person’s personal items, or which requests a driver carries', () => {
    const root = join(process.cwd(), 'src');
    const read = readdirSync(root, { recursive: true, encoding: 'utf8' })
      .filter((path) => /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path))
      // the fake stands for the server, which holds the list
      .filter((path) => path !== 'sees.ts' && path !== 'fake.ts')
      .map((path) => ({ path, text: readFileSync(join(root, path), 'utf8') }));
    expect(read.length).toBeGreaterThan(200);
    const naming = (pattern: RegExp) =>
      read
        .filter(({ text }) => pattern.test(text))
        .map(({ path }) => path)
        .sort();
    expect(naming(/useCopy\(\s*'staff'/)).toEqual([]);
    // what a form holds of the items is its own texts (`draft.personal`), taken from `personalTextsOf`
    expect(naming(/\b(?:employee|person|one|found|record|doc)\??\.personal\b/)).toEqual([]);
    // which requests are a driver's own is asked by `carries` alone; the menu asks only whether there is a person
    expect(naming(/\buser\??\.person\b/)).toEqual(['nav.ts']);
    expect(naming(/canSeePersonal/)).toEqual(['i18n/en.ts', 'i18n/vi.ts', 'permissionLabels.ts']);
  });
});

describe('the deliveries of a day by their driver’s code as it is shown', () => {
  const request = (number: string, driver: string) =>
    ({ number, driver: { id: driver, code: `OLD-${driver}`, name: driver } }) as DeliveryRequest;
  // The code of `b` was `OLD-b` when the delivery was written and is `AAA` now, before `a`'s `MMM`.
  const today: Record<string, string> = { a: 'MMM', b: 'AAA' };
  const codes: CodesNow = (_kind, { id, code }) => today[id] ?? code;
  const deliveries = [request('GH-2', 'a'), request('GH-1', 'a'), request('GH-3', 'b')];

  it('puts the driver whose code is first today first, and their numbers in order', () => {
    expect([...deliveries].sort(byDriverThenNumber(codes)).map(({ number }) => number)).toEqual([
      'GH-3',
      'GH-1',
      'GH-2',
    ]);
  });

  it('puts them by the code written where no code of today is known', () => {
    const kept: CodesNow = (_kind, { code }) => code;
    expect([...deliveries].sort(byDriverThenNumber(kept)).map(({ number }) => number)).toEqual([
      'GH-1',
      'GH-2',
      'GH-3',
    ]);
  });
});
