import {
  type AddEmployeeRequest,
  addEmployeeRequestSchema,
  type CustomField,
  dayIsValid,
  employeeCodeIsValid,
  fieldValueIsValid,
  fieldValueToStore,
  IMPORT_MAX_ROWS,
  type Language,
  LICENCE_CLASSES,
  NAME_MAX,
  normaliseEmployeeCode,
  type Personal,
  shortNameSchema,
  type StaffSetup,
  staffConfig,
  normalisePhone,
  phoneIsValid,
  type StaffUnit,
} from '@credo/shared';
import { DICTIONARIES } from './i18n';

/** What a cell of an Excel sheet holds, as the reading library gives it. */
export type Cell = string | number | boolean | Date | null;
export type Table = Cell[][];

/** A column of the staff file: one of the form's built-in fields, or one of the company's own. */
export type Column =
  | {
      key:
        | 'name'
        | 'code'
        | 'phone'
        | 'personalPhone'
        | 'department'
        | 'position'
        | 'note'
        | PersonalColumn;
      field?: undefined;
    }
  | { key: string; field: CustomField };

/** The columns of the short name and the personal items, in the order the sheet has them. */
const PERSONAL_COLUMNS = [
  'shortName',
  'idCard',
  'licenceNumber',
  'licenceClass',
  'licenceExpires',
  'birthDate',
  'startDate',
  'address',
] as const;
type PersonalColumn = (typeof PERSONAL_COLUMNS)[number];

/** The switch that keeps each personal column. */
const SWITCH_OF = {
  shortName: 'shortName',
  idCard: 'idCard',
  licenceNumber: 'licence',
  licenceClass: 'licence',
  licenceExpires: 'licence',
  birthDate: 'birthDate',
  startDate: 'startDate',
  address: 'address',
} as const;

/** The columns the add form shows for this company, in the form's order: the second phone only
 * while the company keeps it, the short name and the personal items each while it keeps them, then
 * the company's own fields. */
export function columnsOf(setup: StaffSetup): Column[] {
  const { fields, customFields } = staffConfig(setup);
  return [
    { key: 'name' },
    { key: 'code' },
    { key: 'phone' },
    ...(fields.personalPhone ? [{ key: 'personalPhone' } as const] : []),
    { key: 'department' },
    { key: 'position' },
    { key: 'note' },
    ...PERSONAL_COLUMNS.filter((key) => fields[SWITCH_OF[key]]).map((key) => ({ key }) as const),
    ...customFields.map((field) => ({ key: field.key, field })),
  ];
}

/** Where a column is looked up: a company's own field apart from a built-in column of its key. */
const slot = (column: Column) => (column.field ? `own:${column.key}` : column.key);

/** A column's heading in a language: the form's own word for it, or the field's name. */
export const headingOf = (column: Column, language: Language) =>
  column.field ? column.field.label[language] : DICTIONARIES[language].addPerson[column.key];

/** Headings an older sheet still carries, read as the column's current heading: the Vietnamese form
 * called the position "Chức vụ" before it was worded "Vị trí", and a sheet downloaded then must still import. */
const OLDER_HEADINGS: Partial<Record<string, readonly string[]>> = { position: ['Chức vụ'] };

/** Headings compared as a person types them: without accents, case, spacing or a required star. */
export const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/\s*\*$/, '')
    .replace(/\s+/g, ' ')
    .trim();

/** A cell as the text a person typed: a date as year-month-day, empty as nothing. */
export const textOf = (cell: Cell | undefined) =>
  cell === null || cell === undefined
    ? ''
    : cell instanceof Date
      ? cell.toISOString().slice(0, 10)
      : String(cell).trim();

/** What a reader made of a file: its rows, or why the file is refused as a whole. */
export type ReadResult<Row> =
  | { kind: 'read'; rows: Row[] }
  | { kind: 'failed'; reason: 'no-code' | 'no-name' | 'no-rows' | 'too-many' };

/**
 * A sheet's rows under the headings a reader looks for, which every import reads by. The first row
 * that is not empty is the headings, in either language and any order; every row after is one to
 * read unless it is empty, its line counted in the sheet, blank lines in between included. A sheet
 * column fills one slot: first by the current headings, in the order of `columns`, then an `older`
 * heading fills a slot still empty from a column still free. The file fails as a whole when a
 * `needed` column is not there, when it has no row, or more than `IMPORT_MAX_ROWS`.
 */
export function underHeadings(
  table: Table,
  columns: {
    key: string;
    heading: (language: Language) => string;
    older?: readonly string[] | undefined;
  }[],
  needed: readonly ('code' | 'name')[],
): ReadResult<{ line: number; raw: (key: string) => Cell | undefined }> {
  const filled = table
    .map((row, index) => ({ row, line: index + 1 }))
    .filter(({ row }) => row.some((cell) => textOf(cell) !== ''));
  const headings = filled[0]?.row ?? [];
  const body = filled.slice(1);
  const where = new Map<string, number>();
  const free = new Set(headings.keys());
  const bind = (headingsOf: (column: (typeof columns)[number]) => readonly string[]) => {
    for (const index of [...free]) {
      const typed = plain(textOf(headings[index]));
      const column = columns.find(
        (one) => !where.has(one.key) && headingsOf(one).some((heading) => plain(heading) === typed),
      );
      if (column) {
        where.set(column.key, index);
        free.delete(index);
      }
    }
  };
  bind(({ heading }) => (Object.keys(DICTIONARIES) as Language[]).map((each) => heading(each)));
  bind(({ older }) => older ?? []);
  const missing = needed.find((key) => !where.has(key));
  if (missing) return { kind: 'failed', reason: `no-${missing}` };
  if (body.length === 0) return { kind: 'failed', reason: 'no-rows' };
  if (body.length > IMPORT_MAX_ROWS) return { kind: 'failed', reason: 'too-many' };
  return {
    kind: 'read',
    rows: body.map(({ row, line }) => ({ line, raw: (key) => row[where.get(key) ?? -1] })),
  };
}

/** The template, as sheets of cells: the staff sheet (the headings and two sample rows with this
 * company's real departments, positions and fields) and a sheet that says what each column takes.
 * Every sample is text. */
export function templateSheets(
  setup: StaffSetup,
  language: Language,
): { name: string; rows: string[][] }[] {
  const words = DICTIONARIES[language].import;
  const columns = columnsOf(setup);
  const unit = (units: readonly StaffUnit[], at: number) => (units[at] ?? units[0])?.name ?? '';
  const sample = (column: Column, row: number) => {
    const field = column.field;
    if (field?.kind === 'choice') return (field.options[row] ?? field.options[0]).label[language];
    if (field) {
      return { text: words.sampleText, number: String(row + 1), date: `2026-0${row + 1}-15` }[
        field.kind
      ];
    }
    return {
      name: row === 0 ? words.sampleName1 : words.sampleName2,
      code: '',
      phone: `0900 000 00${row + 1}`,
      personalPhone: `0900 111 00${row + 1}`,
      department: unit(setup.departments, row),
      position: unit(setup.positions, row),
      note: '',
      shortName: words.sampleShortName,
      idCard: words.sampleIdCard,
      licenceNumber: words.sampleLicenceNumber,
      licenceClass: ['B', 'C'][row],
      licenceExpires: `2030-0${row + 1}-15`,
      birthDate: `1990-0${row + 1}-15`,
      startDate: `2026-0${row + 1}-15`,
      address: words.sampleText,
    }[column.key as 'name'];
  };
  const names = (list: readonly { name: string }[]) => list.map((item) => item.name).join(', ');
  const write = (column: Column) => {
    if (column.field?.kind === 'choice') {
      return words.writeChoice.replaceAll(
        '{{names}}',
        column.field.options.map((option) => option.label[language]).join(', '),
      );
    }
    if (column.field) {
      return { text: words.writeText, number: words.writeNumber, date: words.writeDate }[
        column.field.kind
      ];
    }
    return {
      name: words.writeName,
      code: words.writeCode,
      phone: words.writePhone,
      personalPhone: words.writePhone,
      department: words.writeDepartment.replaceAll('{{names}}', names(setup.departments)),
      position: words.writePosition.replaceAll('{{names}}', names(setup.positions)),
      note: words.writeNote,
      shortName: words.writeShortName,
      idCard: words.writeIdCard,
      licenceNumber: words.writeLicenceNumber,
      licenceClass: words.writeLicenceClass.replaceAll('{{names}}', LICENCE_CLASSES.join(', ')),
      licenceExpires: words.writeDate,
      birthDate: words.writeDate,
      startDate: words.writeDate,
      address: words.writeText,
    }[column.key as 'name'];
  };
  return [
    {
      name: words.sheetStaff,
      rows: [
        columns.map((column) => headingOf(column, language)),
        ...[0, 1].map((row) => columns.map((column) => sample(column, row))),
      ],
    },
    {
      name: words.sheetNotes,
      rows: [
        [words.noteColumn, words.noteNeeded, words.noteWrite],
        ...columns.map((column) => [
          headingOf(column, language),
          column.key === 'name' ? words.needed : words.optional,
          write(column),
        ]),
      ],
    },
  ];
}

/** Why a row will not be added. */
export type Problem =
  | { kind: 'name' }
  | { kind: 'code-invalid'; code: string }
  | { kind: 'code-taken'; code: string }
  | { kind: 'code-twice'; code: string }
  | { kind: 'department'; name: string }
  | { kind: 'position'; name: string }
  | { kind: 'field'; field: CustomField }
  /** A phone cell that is still not a phone after the rule has read it, by its column. */
  | { kind: 'phone'; column: 'phone' | 'personalPhone' }
  /** A short name or a personal item the add refuses, by the column it is in. */
  | { kind: 'personal'; column: PersonalColumn }
  /** Every cell fits, but the row as a whole is no add (its details together are too long). */
  | { kind: 'row' };

/** A row of the file, read: what it says, why it is refused if it is, and the add it would be. */
export type ReadRow = {
  /** Its line in the sheet, counting the headings. */
  line: number;
  name: string;
  code: string;
  department: string;
  position: string;
  problems: Problem[];
  /** Set when the row holds. */
  request: AddEmployeeRequest | null;
};

/**
 * The staff of a sheet, its rows read by `underHeadings`; a file with no name column fails. A
 * column the company does not keep is ignored. Each row is checked as the add by hand checks it,
 * and as far as the browser can know: only the name is needed; an empty code is numbered when
 * added; a code taken in the company (`taken`, in capitals), or given by an earlier row that holds,
 * is refused; so is a department, a position or a field's value that does not fit.
 */
export function readStaff(
  table: Table,
  setup: StaffSetup,
  taken: ReadonlySet<string>,
): ReadResult<ReadRow> {
  const columns = columnsOf(setup);
  const sheet = underHeadings(
    table,
    columns.map((column) => ({
      key: slot(column),
      heading: (language) => headingOf(column, language),
      older: column.field ? undefined : OLDER_HEADINGS[column.key],
    })),
    ['name'],
  );
  if (sheet.kind === 'failed') return sheet;

  const given = new Set<string>();
  const rows = sheet.rows.map(({ line, raw }): ReadRow => {
    const cell = (key: string) => textOf(raw(key));
    const problems: Problem[] = [];
    const name = cell('name');
    if (name === '' || name.length > NAME_MAX) problems.push({ kind: 'name' });
    const typedCode = cell('code');
    const code = normaliseEmployeeCode(typedCode);
    if (typedCode !== '') {
      if (!employeeCodeIsValid(typedCode)) problems.push({ kind: 'code-invalid', code: typedCode });
      else if (taken.has(code)) problems.push({ kind: 'code-taken', code });
      else if (given.has(code)) problems.push({ kind: 'code-twice', code });
    }
    const unitIn = (units: readonly StaffUnit[], key: 'department' | 'position') => {
      const typed = cell(key);
      const found = units.find((unit) => plain(unit.name) === plain(typed));
      if (typed !== '' && !found) problems.push({ kind: key, name: typed });
      return found?.id ?? null;
    };
    const departmentId = unitIn(setup.departments, 'department');
    const positionId = unitIn(setup.positions, 'position');
    const extra: Record<string, unknown> = {};
    const keep = (key: string, value: string | number | undefined) => {
      if (value !== undefined && value !== '') extra[key] = value;
    };
    // A phone cell is read by the one phone rule; what is still not a phone refuses the row.
    for (const key of ['phone', 'personalPhone'] as const) {
      const phone = normalisePhone(phoneCell(raw(key)));
      if (phone !== '' && !phoneIsValid(phone)) problems.push({ kind: 'phone', column: key });
      keep(key, phone);
    }
    keep('note', cell('note'));
    for (const column of columns) {
      const field = column.field;
      if (!field) continue;
      const typed = cell(slot(column));
      const value = field.kind === 'choice' ? choiceValue(field, typed) : typed;
      if (fieldValueIsValid(field, value)) keep(field.key, fieldValueToStore(field, value));
      else problems.push({ kind: 'field', field });
    }
    const { shortName, personal } = readPersonal(cell, raw, problems);
    const asked = {
      name,
      ...(code === '' ? {} : { code }),
      extra,
      departmentId,
      positionId,
      ...(shortName === undefined ? {} : { shortName }),
      ...(personal === undefined ? {} : { personal }),
    };
    // The row as the add reads it, so no row that the add would refuse is offered.
    if (problems.length === 0 && !addEmployeeRequestSchema.safeParse(asked).success) {
      problems.push({ kind: 'row' });
    }
    if (problems.length === 0 && code !== '') given.add(code);
    const request: AddEmployeeRequest | null = problems.length > 0 ? null : asked;
    return {
      line,
      name,
      code: typedCode,
      department: cell('department'),
      position: cell('position'),
      problems,
      request,
    };
  });
  return { kind: 'read', rows };
}

/** What a choice cell holds as the option it names, by its key or its name in either language;
 * what names none stays as typed, and fails the field's check. */
function choiceValue(field: CustomField, typed: string) {
  const found = field.options.find(
    (option) =>
      plain(option.value) === plain(typed) ||
      plain(option.label.vi) === plain(typed) ||
      plain(option.label.en) === plain(typed),
  );
  return found?.value ?? typed;
}

/** A phone cell as text; one that holds a number gives back the 0 the sheet dropped from a 9-digit number it read as a number. */
export const phoneCell = (raw: Cell | undefined) =>
  typeof raw === 'number' && Number.isInteger(raw) && raw >= 1e8 && raw < 1e9
    ? `0${raw}`
    : textOf(raw);

/** An ID card cell that holds a number gives back the digits it lost: a sheet drops the leading
 * zeros of a 12-digit number it reads as a number. Anything else is as typed. A licence number is
 * never padded: its rule is 1 to 20 letters and digits, so no length is the one it lost. */
const idCardOf = (raw: Cell | undefined) =>
  typeof raw === 'number' && Number.isInteger(raw) && raw >= 0
    ? String(raw).padStart(12, '0')
    : textOf(raw);

/** A licence class as typed, in any case, with or without "Hạng" or "Class" before it. */
const classOf = (typed: string) => {
  const bare = plain(typed)
    .replace(/^(hang|class)\s*/, '')
    .toUpperCase();
  return LICENCE_CLASSES.find((each) => each === bare);
};

/**
 * The short name and the personal items of a row: each is checked as the add checks it, and one that
 * is not refused is a problem of its column. An empty cell says nothing, and a column the company
 * does not keep is not in the sheet's map, so it reads empty.
 */
function readPersonal(
  cell: (key: string) => string,
  raw: (key: string) => Cell | undefined,
  problems: Problem[],
): { shortName?: string; personal?: Personal } {
  const refuse = (column: PersonalColumn) => problems.push({ kind: 'personal', column });
  const day = (key: 'birthDate' | 'startDate' | 'licenceExpires') => {
    const typed = cell(key);
    if (typed === '') return undefined;
    if (!dayIsValid(typed)) {
      refuse(key);
      return undefined;
    }
    return typed;
  };
  const shortName = cell('shortName');
  if (shortName !== '' && !shortNameSchema.safeParse(shortName).success) refuse('shortName');
  const idCard = idCardOf(raw('idCard'));
  if (idCard !== '' && !/^\d{12}$/.test(idCard)) refuse('idCard');
  const number = textOf(raw('licenceNumber'));
  if (number !== '' && !/^[A-Za-z0-9]{1,20}$/.test(number)) refuse('licenceNumber');
  const typedClass = cell('licenceClass');
  const licenceClass = typedClass === '' ? undefined : classOf(typedClass);
  if (typedClass !== '' && licenceClass === undefined) refuse('licenceClass');
  const expires = day('licenceExpires');
  const birthDate = day('birthDate');
  const startDate = day('startDate');
  const address = cell('address');
  if (address.length > 500) refuse('address');
  const licence = {
    ...(number === '' ? {} : { number }),
    ...(licenceClass === undefined ? {} : { class: licenceClass }),
    ...(expires === undefined ? {} : { expires }),
  };
  const personal: Personal = {
    ...(idCard === '' ? {} : { idCard }),
    ...(Object.keys(licence).length === 0 ? {} : { licence }),
    ...(birthDate === undefined ? {} : { birthDate }),
    ...(startDate === undefined ? {} : { startDate }),
    ...(address === '' ? {} : { address }),
  };
  return {
    ...(shortName === '' ? {} : { shortName }),
    ...(Object.keys(personal).length === 0 ? {} : { personal }),
  };
}
