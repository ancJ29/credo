import {
  type CustomField,
  IMPORT_MAX_ROWS,
  type Language,
  LICENCE_CLASSES,
  type StaffSetup,
} from '@credo/shared';
import { DEMO_IMPORT_ROWS, DEMO_STAFF_SETUP } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { readCsv } from './importFile';
import { DICTIONARIES } from './i18n';
import {
  type Cell,
  columnsOf,
  headingOf,
  readStaff,
  type ReadRow,
  type Table,
  templateSheets,
  textOf,
} from './importSheet';

/** The form's own word for each column, in each language: a file's headings. */
const HEAD = { en: DICTIONARIES.en.addPerson, vi: DICTIONARIES.vi.addPerson };
/** A word as a person types it without accents, the way a reader must forgive. */
const unaccented = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd');

const W = DICTIONARIES.en.import;
const BARE: StaffSetup = { departments: [], positions: [], extra: {} };
const TAKEN = new Set(['EMP-0002']);

/** The demo company's file in a language: its headings, then one row for each of the rows given. */
const tableOf = (
  language: Language,
  rows: Record<string, string | undefined>[] = DEMO_IMPORT_ROWS,
  setup = DEMO_STAFF_SETUP,
): Table => {
  const columns = columnsOf(setup);
  return [
    columns.map((column) => headingOf(column, language)),
    ...rows.map((row) => columns.map((column) => row[column.key] ?? null)),
  ];
};

const read = (table: Table, setup = DEMO_STAFF_SETUP, taken: ReadonlySet<string> = TAKEN) => {
  const found = readStaff(table, setup, taken);
  if (found.kind !== 'read') throw new Error(`the file failed: ${found.reason}`);
  return found.rows;
};

const kinds = (row: ReadRow) => row.problems.map((problem) => problem.kind);

describe('the staff file’s columns', () => {
  it('are the form’s, in its order: the second phone only while the company keeps it, then its own fields', () => {
    expect(columnsOf(DEMO_STAFF_SETUP).map((column) => column.key)).toEqual([
      'name',
      'code',
      'phone',
      'personalPhone',
      'department',
      'position',
      'note',
      'shortName',
      'idCard',
      'licenceNumber',
      'licenceClass',
      'licenceExpires',
      'birthDate',
      'startDate',
      'address',
      'contract',
      'started',
      'plate',
      'dependants',
    ]);
    expect(columnsOf(BARE).map((column) => column.key)).toEqual([
      'name',
      'code',
      'phone',
      'department',
      'position',
      'note',
    ]);
  });

  it('are headed by the form’s own words, or the field’s name, in the language', () => {
    const columns = columnsOf(DEMO_STAFF_SETUP);
    const [name] = columns;
    const contract = columns.find((column) => column.key === 'contract')!;
    const idCard = columns.find((column) => column.key === 'idCard')!;

    expect(headingOf(name, 'en')).toBe(HEAD.en.name);
    expect(headingOf(name, 'vi')).toBe(HEAD.vi.name);
    expect(headingOf(contract, 'en')).toBe('Contract type');
    expect(headingOf(contract, 'vi')).toBe('Loại hợp đồng');
    expect(headingOf(idCard, 'en')).toBe(HEAD.en.idCard);
    expect(headingOf(idCard, 'vi')).toBe('Số CCCD');
  });

  it('read a cell as the text a person typed: a date as year-month-day, empty as nothing', () => {
    expect(textOf(null)).toBe('');
    expect(textOf(undefined)).toBe('');
    expect(textOf('  Lan ')).toBe('Lan');
    expect(textOf(907)).toBe('907');
    expect(textOf(true)).toBe('true');
    expect(textOf(new Date('2026-10-29T00:00:00Z'))).toBe('2026-10-29');
  });
});

describe('the template', () => {
  it('The app gives a template in Vietnamese or English with the columns the form shows, the company’s own fields included, and sample rows with its real departments and positions', () => {
    for (const language of ['en', 'vi'] as const) {
      const [staff, notes] = templateSheets(DEMO_STAFF_SETUP, language);
      const headings = columnsOf(DEMO_STAFF_SETUP).map((column) => headingOf(column, language));

      expect(staff?.rows[0]).toEqual(headings);
      expect(staff?.rows).toHaveLength(3);
      expect(notes?.rows.map((row) => row[0])).toEqual([
        DICTIONARIES[language].import.noteColumn,
        ...headings,
      ]);
      // every cell is text, so a phone keeps its leading zero
      for (const row of [...(staff?.rows ?? []), ...(notes?.rows ?? [])]) {
        expect(row.every((cell) => typeof cell === 'string')).toBe(true);
      }
    }

    const [staff, notes] = templateSheets(DEMO_STAFF_SETUP, 'en');
    const [first, second] = staff.rows.slice(1);
    expect(first).toEqual([
      W.sampleName1,
      '',
      '0900 000 001',
      '0900 111 001',
      'Kho',
      'Quản lý',
      '',
      W.sampleShortName,
      W.sampleIdCard,
      W.sampleLicenceNumber,
      'B',
      '2030-01-15',
      '1990-01-15',
      '2026-01-15',
      W.sampleText,
      'Probation',
      '2026-01-15',
      W.sampleText,
      '1',
    ]);
    expect(second?.slice(4, 6)).toEqual(['Văn phòng', 'Nhân viên']);
    expect(second?.slice(10, 15)).toEqual([
      'C',
      '2030-02-15',
      '1990-02-15',
      '2026-02-15',
      W.sampleText,
    ]);
    expect(second?.slice(15)).toEqual(['Permanent', '2026-02-15', W.sampleText, '2']);
    expect(staff?.name).toBe(W.sheetStaff);
    expect(notes?.name).toBe(W.sheetNotes);
  });

  it('says on its second sheet what each column takes, and which is needed', () => {
    const rows = templateSheets(DEMO_STAFF_SETUP, 'en')[1].rows;
    const of = (heading: string) => rows.find((row) => row[0] === heading);

    expect(rows[0]).toEqual([W.noteColumn, W.noteNeeded, W.noteWrite]);
    expect(of(HEAD.en.name)?.slice(1)).toEqual([W.needed, W.writeName]);
    expect(of(HEAD.en.code)?.[1]).toBe(W.optional);
    expect(of(HEAD.en.department)?.[2]).toBe(
      W.writeDepartment.replaceAll('{{names}}', 'Kho, Văn phòng, Giao hàng'),
    );
    expect(of(HEAD.en.position)?.[2]).toBe(
      W.writePosition.replaceAll('{{names}}', 'Quản lý, Nhân viên, Thực tập'),
    );
    expect(of(HEAD.en.phone)?.[2]).toBe(W.writePhone);
    expect(of(HEAD.en.personalPhone)?.[2]).toBe(W.writePhone);
    expect(of(HEAD.en.note)?.[2]).toBe(W.writeNote);
    expect(of('Contract type')?.[2]).toBe(
      W.writeChoice.replaceAll('{{names}}', 'Probation, Permanent'),
    );
    expect(of(HEAD.en.shortName)?.[2]).toBe(W.writeShortName);
    expect(of(HEAD.en.idCard)?.[2]).toBe(W.writeIdCard);
    expect(of(HEAD.en.licenceNumber)?.[2]).toBe(W.writeLicenceNumber);
    expect(of(HEAD.en.licenceClass)?.[2]).toBe(
      W.writeLicenceClass.replaceAll('{{names}}', LICENCE_CLASSES.join(', ')),
    );
    for (const day of [HEAD.en.licenceExpires, HEAD.en.birthDate, HEAD.en.startDate]) {
      expect(of(day)?.[2]).toBe(W.writeDate);
    }
    expect(of(HEAD.en.address)?.[2]).toBe(W.writeText);
    expect(of('Contract date')?.[2]).toBe(W.writeDate);
    expect(of('Vehicle plate')?.[2]).toBe(W.writeText);
    expect(of('Dependants')?.[2]).toBe(W.writeNumber);
  });

  it('fills every {{names}} of a word that names the options twice', () => {
    const words = DICTIONARIES.en.import as Record<string, string>;
    const was = { ...words };
    try {
      for (const key of ['writeChoice', 'writeDepartment', 'writePosition']) {
        words[key] = 'Of: {{names}}. Again: {{names}}.';
      }
      const rows = templateSheets(DEMO_STAFF_SETUP, 'en')[1].rows;
      const of = (heading: string) => rows.find((row) => row[0] === heading)?.[2];
      expect(of(HEAD.en.department)).toBe(
        'Of: Kho, Văn phòng, Giao hàng. Again: Kho, Văn phòng, Giao hàng.',
      );
      expect(of(HEAD.en.position)).toBe(
        'Of: Quản lý, Nhân viên, Thực tập. Again: Quản lý, Nhân viên, Thực tập.',
      );
      expect(of('Contract type')).toBe('Of: Probation, Permanent. Again: Probation, Permanent.');
    } finally {
      Object.assign(words, was);
    }
  });

  it('is still a template for a company that keeps nothing besides: no unit to name, a choice of one option sampled twice', () => {
    const choice: CustomField = {
      key: 'size',
      label: { vi: 'Cỡ', en: 'Size' },
      kind: 'choice',
      options: [{ value: 'm', label: { vi: 'Vừa', en: 'Medium' } }],
      inList: false,
    };
    const [staff, notes] = templateSheets({ ...BARE, customFields: [choice] }, 'vi');

    expect(staff?.rows[0]).toEqual([
      HEAD.vi.name,
      HEAD.vi.code,
      HEAD.vi.phone,
      HEAD.vi.department,
      HEAD.vi.position,
      HEAD.vi.note,
      'Cỡ',
    ]);
    expect(staff?.rows[1]?.slice(4)).toEqual(['', '', 'Vừa']);
    expect(staff?.rows[2]?.slice(6)).toEqual(['Vừa']);
    expect(notes?.rows.at(-1)).toEqual([
      'Cỡ',
      DICTIONARIES.vi.import.optional,
      DICTIONARIES.vi.import.writeChoice.replaceAll('{{names}}', 'Vừa'),
    ]);
  });
});

describe('the staff file, read', () => {
  it('Before anything is saved, the root sees each row read and the reason for any refused: only the name is required, an empty code is numbered, and a code already taken, in the company or twice in the file, is refused', () => {
    for (const language of ['en', 'vi'] as const) {
      const rows = read(tableOf(language));

      expect(rows.map((row) => row.line)).toEqual([2, 3, 4, 5, 6, 7, 8, 9]);
      expect(rows.map(kinds)).toEqual([
        [],
        [],
        [],
        ['code-taken'],
        ['name'],
        ['department'],
        ['code-twice'],
        ['field'],
      ]);
      expect(rows.map((row) => row.request !== null)).toEqual([
        true,
        true,
        true,
        false,
        false,
        false,
        false,
        false,
      ]);
    }
  });

  it('turns a row that holds into the add by hand: the code in capitals or left out, the units by id, the phone, the note and the company’s own fields in extra', () => {
    const [numbered, given, own] = read(tableOf('en'));

    expect(numbered?.request).toEqual({
      name: 'Mai Linh',
      extra: { phone: '0909123456', note: 'Mới vào làm.' },
      shortName: 'Linh',
      personal: { startDate: '2026-11-02' },
      departmentId: DEMO_STAFF_SETUP.departments[0]?.id,
      positionId: DEMO_STAFF_SETUP.positions[1]?.id,
    });
    expect(given?.request).toEqual({
      name: 'Ngô Thu Hà',
      code: 'EMP-0100',
      extra: { phone: '0909777888', contract: 'probation', started: '2026-10-01' },
      personal: { idCard: '000200000100', licence: { class: 'B2' }, birthDate: '1999-04-12' },
      departmentId: DEMO_STAFF_SETUP.departments[1]?.id,
      positionId: DEMO_STAFF_SETUP.positions[2]?.id,
    });
    expect(own?.request?.extra).toEqual({ plate: '51C-678.90', dependants: 3 });
    expect(own?.request?.departmentId).toBe(DEMO_STAFF_SETUP.departments[2]?.id);
  });

  it('reads headings in either language, in any order, without accents, case or a required star, and a department or a choice by its name', () => {
    const table: Table = [
      [
        unaccented(HEAD.vi.note).toLowerCase(),
        `${HEAD.en.position.toUpperCase()} *`,
        HEAD.vi.name.toLowerCase(),
        'Contract type',
        unaccented(HEAD.vi.department),
        unaccented(HEAD.vi.code),
      ],
      ['một ghi chú', 'nhan vien', 'Lê Văn', 'chính thức', 'KHO', 'nv-1'],
      ['', '', 'Hạ', 'Probation', '', ''],
    ];

    const [first, second] = read(table);

    expect(first?.request).toEqual({
      name: 'Lê Văn',
      code: 'NV-1',
      extra: { note: 'một ghi chú', contract: 'permanent' },
      departmentId: DEMO_STAFF_SETUP.departments[0]?.id,
      positionId: DEMO_STAFF_SETUP.positions[1]?.id,
    });
    expect(second?.request?.extra).toEqual({ contract: 'probation' });
    expect(second?.request?.departmentId).toBeNull();
  });

  it('still reads a sheet downloaded when the Vietnamese position heading was “Chức vụ”', () => {
    const table: Table = [
      [HEAD.vi.name, 'Chức vụ'],
      ['Lê Văn', 'nhan vien'],
    ];

    const [first] = read(table);

    expect(first?.request?.positionId).toBe(DEMO_STAFF_SETUP.positions[1]?.id);
  });

  describe('the short name and the personal items', () => {
    const KEEPS = {
      personalPhone: false,
      avatar: false,
      shortName: true,
      idCard: true,
      licence: true,
      birthDate: true,
      startDate: true,
      address: true,
    };
    const setup = { ...BARE, fields: KEEPS };
    const head = [
      'name',
      'shortName',
      'idCard',
      'licenceNumber',
      'licenceClass',
      'licenceExpires',
      'birthDate',
      'startDate',
      'address',
    ] as const;
    const file = (...rows: Cell[][]): Table => [head.map((key) => HEAD.en[key]), ...rows];
    const one = (...cells: Cell[]) => read(file(['Lan', ...cells]), setup)[0];

    it('are columns only while the company keeps them: the template carries those on and none that are off', () => {
      const keys = (fields: object) =>
        columnsOf({ ...BARE, fields: { personalPhone: false, avatar: false, ...fields } })
          .map((column) => column.key)
          .slice(5);
      expect(keys({})).toEqual(['note']);
      expect(keys({ idCard: true })).toEqual(['note', 'idCard']);
      expect(keys({ licence: true })).toEqual([
        'note',
        'licenceNumber',
        'licenceClass',
        'licenceExpires',
      ]);
      expect(keys(KEEPS)).toEqual(['note', ...head.slice(1)]);
      const [staff, notes] = templateSheets(setup, 'vi');
      expect(staff?.rows[0]).toEqual(columnsOf(setup).map((column) => headingOf(column, 'vi')));
      expect(notes?.rows).toHaveLength(columnsOf(setup).length + 1);
      // a file with the columns of a company that keeps none reads them as nothing
      const bare = read(file(['Lan', 'L', '000123456789']), BARE)[0];
      expect(bare?.request).toEqual({
        name: 'Lan',
        extra: {},
        departmentId: null,
        positionId: null,
      });
    });

    it('turn a row into the add with `shortName` and `personal`, each item only when it has a value', () => {
      const row = one(
        'Lan',
        '000123456789',
        'B200123',
        'Hạng B2',
        '2030-05-01',
        '1990-02-03',
        '2024-01-02',
        '12 Lê Lợi',
      );
      expect(row.problems).toEqual([]);
      expect(row.request).toEqual({
        name: 'Lan',
        extra: {},
        departmentId: null,
        positionId: null,
        shortName: 'Lan',
        personal: {
          idCard: '000123456789',
          licence: { number: 'B200123', class: 'B2', expires: '2030-05-01' },
          birthDate: '1990-02-03',
          startDate: '2024-01-02',
          address: '12 Lê Lợi',
        },
      });
      // a row with none of them is the add as before
      expect(one().request).toEqual({
        name: 'Lan',
        extra: {},
        departmentId: null,
        positionId: null,
      });
      // a licence of a class alone has no end, and a date cell is a day
      expect(one('', '', '', 'C', new Date('2030-05-01T00:00:00Z')).request?.personal).toEqual({
        licence: { class: 'C', expires: '2030-05-01' },
      });
    });

    it('gives an ID card a sheet read as a number its leading zeros back, to 12 digits, and keeps a licence number as read', () => {
      const row = one('', 123456789, 12345);
      expect(row.request?.personal).toEqual({
        idCard: '000123456789',
        licence: { number: '12345' },
      });
      // a text cell is as typed, and a number that is too long stays so, and is refused
      expect(one('', '000123456789').request?.personal?.idCard).toBe('000123456789');
      expect(one('', 1234567890123).problems).toEqual([{ kind: 'personal', column: 'idCard' }]);
      expect(one('', -5).problems).toEqual([{ kind: 'personal', column: 'idCard' }]);
    });

    it('reads a class without “Hạng” or “Class” and in any case, and refuses one that is none', () => {
      for (const typed of ['b2', 'B2', 'Hạng B2', 'hang b2', 'Class B2', 'class b2', ' B2 ']) {
        expect(one('', '', '', typed).request?.personal?.licence?.class, typed).toBe('B2');
      }
      expect(one('', '', '', 'c1e').request?.personal?.licence?.class).toBe('C1E');
      const bad = one('', '', '', 'Z9');
      expect(bad.problems).toEqual([{ kind: 'personal', column: 'licenceClass' }]);
      expect(bad.request).toBeNull();
    });

    it('refuses a row with a value its item refuses, naming the column, as an own field’s value does', () => {
      const refused = (cells: Cell[]) =>
        one(...cells).problems.map((problem) =>
          problem.kind === 'personal' ? problem.column : problem.kind,
        );
      expect(refused(['x'.repeat(21)])).toEqual(['shortName']);
      expect(refused(['', '1234'])).toEqual(['idCard']);
      expect(refused(['', '', 'a b'])).toEqual(['licenceNumber']);
      expect(refused(['', '', '', '', '2030-02-30'])).toEqual(['licenceExpires']);
      expect(refused(['', '', '', '', '', '03/02/1990'])).toEqual(['birthDate']);
      expect(refused(['', '', '', '', '', '', '2024-13-01'])).toEqual(['startDate']);
      expect(refused(['', '', '', '', '', '', '', 'x'.repeat(501)])).toEqual(['address']);
      expect(one('x'.repeat(21)).request).toBeNull();
    });

    it('holds the same rows whether the file is a .xlsx or a .csv', () => {
      const cells = [
        [
          'Lan',
          'L',
          '000123456789',
          'B200123',
          'B2',
          '2030-05-01',
          '1990-02-03',
          '2024-01-02',
          'Lê Lợi',
        ],
        ['Hà', '', '', '', 'Z9', '', '', '', ''],
      ];
      const text = [head.map((key) => HEAD.en[key]), ...cells]
        .map((row) => row.join(','))
        .join('\n');
      expect(read(readCsv(text), setup)).toEqual(read(file(...cells), setup));
    });
  });

  it('takes the first of two columns headed alike', () => {
    const [row] = read([
      [HEAD.vi.name, HEAD.en.name, HEAD.vi.code],
      ['Hạ', 'Bình', 'nv-9'],
    ]);

    expect(row?.name).toBe('Hạ');
  });

  it('skips empty rows but counts them in the line, and ignores a column the company does not keep', () => {
    const table: Table = [
      [],
      [HEAD.en.name, HEAD.en.personalPhone, HEAD.en.phone],
      [null, null, null],
      ['Lan', '0900', 912345678],
      ['   ', '', ''],
      ['Hà', null, '+84 912-345-679'],
    ];

    const rows = read(table, BARE);

    expect(rows.map((row) => row.line)).toEqual([4, 6]);
    expect(rows[0]?.request?.extra).toEqual({ phone: '0912345678' });
    expect(rows[1]?.request?.extra).toEqual({ phone: '0912345679' });
  });

  it('reads a phone cell by the one phone rule and refuses a row whose phone is still not one, by its column', () => {
    const rows = read([
      [HEAD.en.name, HEAD.en.phone, HEAD.en.personalPhone],
      ['A', '0912-345-678', '+84 243 456 7890'],
      ['B', '0912 345', ''],
      ['C', 20261029, '12'],
      ['D', '', ''],
      ['E', '0909 123 456 / 0283 123 4567', ''],
    ]);

    expect(rows[4]?.problems).toEqual([{ kind: 'phone', column: 'phone' }]);
    expect(rows[0]?.request?.extra).toEqual({ phone: '0912345678', personalPhone: '02434567890' });
    expect(rows[1]?.problems).toEqual([{ kind: 'phone', column: 'phone' }]);
    expect(rows[2]?.problems).toEqual([
      { kind: 'phone', column: 'phone' },
      { kind: 'phone', column: 'personalPhone' },
    ]);
    expect(rows[3]?.request?.extra).toEqual({});
  });

  it('refuses a code that is not a code, a name over 200 characters, and a position the company lacks', () => {
    const table: Table = [
      [HEAD.en.name, HEAD.en.code, HEAD.en.position],
      ['A', 'a b', ''],
      ['x'.repeat(201), '', ''],
      ['C', '', 'Giám đốc'],
      ['D', '', 'thực tập'],
    ];

    const rows = read(table);

    expect(rows.map(kinds)).toEqual([['code-invalid'], ['name'], ['position'], []]);
    expect(rows[0]?.problems[0]).toEqual({ kind: 'code-invalid', code: 'a b' });
    expect(rows[2]?.problems[0]).toEqual({ kind: 'position', name: 'Giám đốc' });
  });

  it('gives a code to the first row that holds it: a row refused for another reason does not claim it, and a code is the same in any case', () => {
    const table: Table = [
      [HEAD.en.name, HEAD.en.code, HEAD.en.department],
      ['A', 'nv-1', 'Nowhere'],
      ['B', 'NV-1', ''],
      ['C', 'nv-1', ''],
      ['D', 'emp-0002', ''],
    ];

    const rows = read(table);

    expect(rows.map(kinds)).toEqual([['department'], [], ['code-twice'], ['code-taken']]);
    expect(rows[2]?.problems[0]).toEqual({ kind: 'code-twice', code: 'NV-1' });
    expect(rows[3]?.problems[0]).toEqual({ kind: 'code-taken', code: 'EMP-0002' });
  });

  it('looks a company’s own field up apart from a built-in column of its key', () => {
    const field: CustomField = {
      key: 'department',
      label: { vi: 'Bộ phận cũ', en: 'Old part' },
      kind: 'text',
      options: [],
      inList: false,
    };
    const setup = { ...DEMO_STAFF_SETUP, customFields: [field] };

    const [row] = read(
      [
        [HEAD.en.name, HEAD.en.department, 'Old part'],
        ['Lan', 'Kho', 'x'],
      ],
      setup,
    );

    expect(row?.request).toMatchObject({
      departmentId: DEMO_STAFF_SETUP.departments[0]?.id,
      extra: { department: 'x' },
    });
  });

  it('binds a sheet column to one slot: a company’s own field named “Chức vụ” takes that column, not the position', () => {
    const field: CustomField = {
      key: 'title',
      label: { vi: 'Chức vụ', en: 'Job title' },
      kind: 'text',
      options: [],
      inList: false,
    };
    const setup = { ...DEMO_STAFF_SETUP, customFields: [field] };

    const [row] = read(
      [
        [HEAD.vi.name, 'Chức vụ'],
        ['Lan', 'Trưởng kho'],
      ],
      setup,
    );

    expect(row?.problems).toEqual([]);
    expect(row?.request).toMatchObject({ positionId: null, extra: { title: 'Trưởng kho' } });
  });

  it('fails as a whole when the name column is missing, there is no row, or there are more than 500', () => {
    const rows = (count: number): Cell[][] => Array.from({ length: count }, () => ['Lan']);

    expect(readStaff([[HEAD.en.code], ['A-1']], BARE, TAKEN)).toEqual({
      kind: 'failed',
      reason: 'no-name',
    });
    expect(readStaff([], BARE, TAKEN)).toEqual({ kind: 'failed', reason: 'no-name' });
    expect(readStaff([[HEAD.en.name]], BARE, TAKEN)).toEqual({ kind: 'failed', reason: 'no-rows' });
    expect(readStaff([[HEAD.en.name], ...rows(IMPORT_MAX_ROWS)], BARE, TAKEN).kind).toBe('read');
    expect(readStaff([[HEAD.en.name], ...rows(IMPORT_MAX_ROWS + 1)], BARE, TAKEN)).toEqual({
      kind: 'failed',
      reason: 'too-many',
    });
  });
});
