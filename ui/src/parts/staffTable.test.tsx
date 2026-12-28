import type { Employee, StaffFields, StaffSetup, UserView } from '@credo/shared';
import { DEMO_EMPLOYEES, DEMO_STAFF_SETUP } from '@credo/shared/demo';
import { screen } from '@testing-library/react';
import type { TFunction } from 'i18next';
import { describe, expect, it } from 'vitest';
import { draw } from '../../tests/render';
import { shownDay } from '../day';
import { DICTIONARIES } from '../i18n';
import { ownColumnWidth } from './ownFields';
import { ownColumnKey, staffTable } from './staffTable';

const t = ((key: string) => key) as unknown as TFunction;
const root: UserView = { name: 'root', root: true, permissions: {} };
const reader: UserView = { name: 'reader', root: false, permissions: { 'staff.canView': true } };
const seer: UserView = { ...reader, permissions: { 'staff.canSeePersonal': true } };
const withFields = (setup: StaffSetup, fields: Partial<StaffFields>): StaffSetup => ({
  ...setup,
  fields: { ...setup.fields!, ...fields },
});
const NO_PERSONAL_SWITCHES = {
  idCard: false,
  licence: false,
  birthDate: false,
  startDate: false,
  address: false,
};
const tableOf = (
  user: UserView = root,
  setup: StaffSetup = DEMO_STAFF_SETUP,
  language: 'en' | 'vi' = 'en',
) => staffTable({ user, setup, language, t });
const keys = (columns: readonly { key: string }[]) => columns.map(({ key }) => key);
const person = (code: string) => DEMO_EMPLOYEES.find((one) => one.code === code)!;
const cellOf = (column: string, who: Employee, language: 'en' | 'vi' = 'en') =>
  tableOf(root, DEMO_STAFF_SETUP, language)
    .columns.find(({ key }) => key === column)!
    .cell(who);

describe('the staff table’s columns, declared once', () => {
  it('a viewer who may see everything is offered every fact in the order the person’s page writes them, then each own field in the company’s order', () => {
    const { columns } = tableOf();
    expect(keys(columns)).toEqual([
      'unit',
      'phone',
      'personalPhone',
      'email',
      'note',
      'idCard',
      'birthDate',
      'licence',
      'licenceExpires',
      'startDate',
      'address',
      'field-contract',
      'field-started',
      'field-plate',
      'field-dependants',
    ]);
    expect(ownColumnKey({ key: 'contract' })).toBe('field-contract');
  });

  it('with no choice the table is the company’s own: the department and position, the phone and the own fields ticked “shown in the list”', () => {
    expect(keys(tableOf().columns.filter(({ byDefault }) => byDefault))).toEqual([
      'unit',
      'phone',
      'field-contract',
      'field-started',
    ]);
  });

  it('each column’s tick sits in the group the person’s page puts it in, and the groups are the page’s own section names', () => {
    const { columns, groups } = tableOf();
    expect(groups).toEqual([
      { key: 'basic', label: 'person.basic' },
      { key: 'contacts', label: 'person.contacts' },
      { key: 'note', label: 'person.note' },
      { key: 'personal', label: 'fields.personalCard' },
      { key: 'own', label: 'person.ownFields' },
    ]);
    const groupOf = (key: string) => columns.find((column) => column.key === key)!.group;
    expect(['unit', 'phone', 'personalPhone', 'email', 'note'].map(groupOf)).toEqual([
      'basic',
      'contacts',
      'contacts',
      'contacts',
      'note',
    ]);
    expect(['idCard', 'licenceExpires', 'address', 'field-plate'].map(groupOf)).toEqual([
      'personal',
      'personal',
      'personal',
      'own',
    ]);
  });

  it('a viewer without the right to personal information is offered none of it, whatever the switches', () => {
    expect(keys(tableOf(reader).columns)).toEqual([
      'unit',
      'phone',
      'personalPhone',
      'email',
      'note',
      'field-contract',
      'field-started',
      'field-plate',
      'field-dependants',
    ]);
    expect(keys(tableOf(seer).columns)).toContain('idCard');
  });

  it('an item the company keeps off is not offered even to who holds the right, a licence being two columns under one switch', () => {
    const setup = withFields(DEMO_STAFF_SETUP, {
      ...NO_PERSONAL_SWITCHES,
      birthDate: true,
      licence: true,
    });
    const found = keys(tableOf(root, setup).columns);
    expect(found).toEqual(expect.arrayContaining(['birthDate', 'licence', 'licenceExpires']));
    for (const gone of ['idCard', 'startDate', 'address']) expect(found).not.toContain(gone);
    expect(keys(tableOf(root, withFields(DEMO_STAFF_SETUP, NO_PERSONAL_SWITCHES)).columns)).toEqual(
      keys(tableOf(reader).columns),
    );
  });

  it('the second phone and the email are offered only while the company keeps them', () => {
    const found = keys(
      tableOf(root, withFields(DEMO_STAFF_SETUP, { personalPhone: false, email: false })).columns,
    );
    expect(found).not.toContain('personalPhone');
    expect(found).not.toContain('email');
    expect(found).toContain('phone');
  });

  it('a company with no department and no position is offered no such column, and its people’s phone stays', () => {
    const found = keys(
      tableOf(root, { ...DEMO_STAFF_SETUP, departments: [], positions: [] }).columns,
    );
    expect(found).not.toContain('unit');
    expect(found.slice(0, 2)).toEqual(['phone', 'personalPhone']);
  });

  it('a company’s own columns start at the width the fixed ones leave, shared among those it ticks, and a company that ticks none gives a ticked one the whole of it', () => {
    const own = tableOf().columns.filter(({ key }) => key.startsWith('field-'));
    expect(own.map(({ width }) => width)).toEqual(Array(4).fill(ownColumnWidth(2)));
    const none = tableOf(root, {
      ...DEMO_STAFF_SETUP,
      customFields: DEMO_STAFF_SETUP.customFields!.map((field) => ({ ...field, inList: false })),
    }).columns.filter(({ key }) => key.startsWith('field-'));
    expect(none.map(({ width }) => width)).toEqual(Array(4).fill(ownColumnWidth(1)));
  });

  it('a company’s own column starts at the room its kind of value needs, a day drawn whole', () => {
    const fields = (['date', 'choices', 'words', 'text'] as const).map((kind) => ({
      key: kind,
      label: { vi: kind, en: kind },
      kind,
      options: [],
      inList: true,
    }));
    const columns = tableOf(root, { ...DEMO_STAFF_SETUP, customFields: fields }).columns;
    const own = fields.map(({ key }) => columns.find((one) => one.key === `field-${key}`)!);
    expect(own.map(({ fit }) => fit)).toEqual([110, 180, 180, 140]);
    expect(own.map(({ whole }) => whole)).toEqual([true, false, false, false]);
  });

  it('every column but the phones, the department and the own fields’ is a giving one cut with its whole text on hover; the phones stay on one line', () => {
    const find = (key: string) => tableOf().columns.find((column) => column.key === key)!;
    expect(find('phone').oneLine).toBe(true);
    expect(find('personalPhone').oneLine).toBe(true);
    for (const key of ['email', 'note', 'idCard', 'address', 'field-plate'])
      expect(find(key).give, key).toBe(true);
    expect(find('unit').give).toBeUndefined();
    // The department and the position stand whole, on one line.
    expect(find('unit').oneLine).toBe(true);
  });

  it('the cells say each fact as the person’s page does: a day as the language writes it, an ID card in its groups, a choice as its badge, a dash where empty', () => {
    const tung = person('EMP-0005');
    const draws = (cell: unknown) => draw(<>{cell as never}</>);
    expect(cellOf('phone', tung)).toBe('0903-111-005');
    expect(cellOf('note', tung)).toBe('Lái xe tải nhỏ.');
    expect(cellOf('note', person('EMP-0001'))).toBe('Phụ trách nhân sự.');
    expect(cellOf('note', person('EMP-0004'))).toBe('—');
    expect(cellOf('email', { ...tung, email: 'tung@example.vn' })).toBe('tung@example.vn');
    expect(cellOf('email', tung)).toBe('—');
    expect(cellOf('personalPhone', person('EMP-0004'))).toBe('0903-222-004');
    expect(cellOf('personalPhone', tung)).toBe('—');
    expect(cellOf('idCard', tung)).toBe('000 100 000 005');
    expect(cellOf('birthDate', tung, 'vi')).toBe(shownDay('1985-01-30', 'vi'));
    expect(cellOf('licenceExpires', tung)).toBe(shownDay('2029-08-21', 'en'));
    expect(cellOf('licence', tung)).toBe('person.licenceShown');
    expect(cellOf('address', tung)).toBe('45 Lê Lợi, Quận 3, TP. Hồ Chí Minh');
    expect(cellOf('field-plate', tung)).toBe('51C-123.45');
    expect(cellOf('field-started', tung)).toBe(shownDay('2023-08-21', 'en'));
    expect(cellOf('field-plate', person('EMP-0004'))).toBe('—');
    draws(cellOf('field-contract', tung));
    expect(screen.getByText('Permanent')).toBeTruthy();
    expect(cellOf('field-contract', person('EMP-0004'))).toBe('—');
  });

  it('the department cell is the words of the unit, and the words for none where a person has no department', () => {
    const lan = person('EMP-0001');
    draw(<>{cellOf('unit', lan, 'vi') as never}</>);
    expect(screen.getByText('Văn phòng')).toBeTruthy();
    expect(screen.getByText('Quản lý')).toBeTruthy();
    draw(<>{cellOf('unit', { ...lan, owner: true, department: null, position: null }) as never}</>);
    expect(screen.getByText(DICTIONARIES.en.staff.noDepartment)).toBeTruthy();
    expect(DICTIONARIES.vi.staff.colDepartmentPosition).toBeTruthy();
  });

  it('every column says what it needs once more than the default is shown: a day whole, an ID card whole, a text never under 140, an own number or choice its start width', () => {
    const { columns } = tableOf();
    const fit = (key: string) => {
      const column = columns.find((one) => one.key === key)!;
      return [column.fit, column.whole === true];
    };
    for (const key of ['birthDate', 'startDate', 'licenceExpires', 'field-started'])
      expect(fit(key), key).toEqual([110, true]);
    expect(fit('idCard')).toEqual([150, true]);
    expect(fit('personalPhone')).toEqual([115, true]);
    for (const key of ['email', 'note', 'address', 'licence', 'field-plate'])
      expect(fit(key), key).toEqual([140, false]);
    expect(fit('field-contract')).toEqual([ownColumnWidth(2), false]);
    expect(fit('field-dependants')).toEqual([ownColumnWidth(2), false]);
  });

  it('an ID card is found as it is shown and as it is typed, with no space', () => {
    const words = tableOf()
      .columns.find(({ key }) => key === 'idCard')!
      .words(person('EMP-0005'));
    expect(words).toEqual(['000 100 000 005', '000100000005']);
  });

  it('the search reads what a column says besides what it always reads: the second phone as shown and as digits, the email, the note, the personal items and each own field; the department and the phone say nothing more', () => {
    const { columns } = tableOf();
    const wordsOf = (key: string, who: Employee) =>
      columns.find((column) => column.key === key)!.words(who);
    const bao = person('EMP-0004');
    expect(wordsOf('unit', bao)).toEqual([]);
    expect(wordsOf('phone', bao)).toEqual([]);
    expect(wordsOf('personalPhone', bao)).toEqual(['0903-222-004', '0903222004']);
    expect(wordsOf('email', { ...bao, email: 'bao@example.vn' })).toEqual(['bao@example.vn']);
    expect(wordsOf('note', person('EMP-0001'))).toEqual(['Phụ trách nhân sự.']);
    expect(wordsOf('idCard', person('EMP-0005'))).toEqual(['000 100 000 005', '000100000005']);
    expect(wordsOf('field-contract', person('EMP-0005'))).toEqual(['Permanent']);
  });
});
