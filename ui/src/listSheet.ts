import {
  type CustomField,
  type ImportCustomerRow,
  type Customer,
  type Product,
  type StoredCustomers,
  type StoredProducts,
  importCustomerRowSchema,
  type ImportProductRow,
  importProductRowSchema,
  employeeCodeIsValid,
  NAME_MAX,
  type Language,
  normaliseEmployeeCode,
  priceSchema,
  UNIT_MAX,
  normalisePhone,
  phoneIsValid,
  phoneShown,
} from '@credo/shared';
import { DICTIONARIES } from './i18n';
import {
  DEFAULT_NUMBER_LANGUAGE,
  ownRead,
  ownSample,
  ownSlot,
  ownWrite,
  plain,
} from './ownColumns';
import { phoneCell, type ReadResult, type Table, textOf, underHeadings } from './importSheet';
import type { Api } from './api';
import { priceOf } from './number';

export type ColumnKey =
  'code' | 'name' | 'phone' | 'address' | 'unit' | 'price' | 'stocked' | 'note';
export type Cells = Partial<Record<ColumnKey, string>>;
/** A record of a list as the page shows it: the code is always there. */
export type Shown = Cells & {
  id: string;
  code: string;
  /** What the record holds under its company's own fields' keys: apart from the cells, so a field keyed
   * `name` or `code` never meets a built-in cell. */
  own: Record<string, unknown>;
  /** The two figures a product list draws as columns, written as its page writes them: put on a row by the page that reads the stock; none while they are not known. */
  figures?: { hand: string; held: string };
  /** Which of the two figures is below zero, drawn in the danger tone with its minus kept; set with `figures`, none where they are "—" or not known. */
  below?: { hand: boolean; held: boolean };
};
export type ListRequest = ImportCustomerRow | ImportProductRow;

const customerShown = ({ id, code, name, extra }: Customer): Shown => ({
  id,
  code,
  name,
  phone: phoneShown(textIn(extra['phone'])),
  address: textIn(extra['address']),
  note: textIn(extra['note']),
  own: extra,
});

const productShown = (
  { id, code, name, unit, price, stocked, extra }: Product,
  language: Language,
): Shown => ({
  id,
  code,
  name,
  unit,
  price: price === undefined ? undefined : priceOf(price, language),
  stocked: DICTIONARIES[language].lists[stocked ? 'yes' : 'no'],
  note: textIn(extra['note']),
  own: extra,
});

/** What each list shows and takes: the columns of its file in the template's order, the ones every
 * row needs, the ones of them a company that does not require prices does not need (`withoutPrices`), the ones its search reads and the preview shows beside the code and the name. `cells` makes the
 * cells of the list's copy; `send` is the list's import call. */
export const LISTS = {
  customers: {
    columns: ['code', 'name', 'phone', 'address', 'note'],
    needed: ['code', 'name'],
    withoutPrices: [],
    searched: ['code', 'name', 'phone', 'address'],
    preview: ['phone'],
    cells: (data: StoredCustomers): Shown[] =>
      data.records.map(({ record }) => customerShown(record)),
    send: (api: Api, rows: ListRequest[]) => api.importCustomers(rows),
  },
  products: {
    columns: ['code', 'name', 'unit', 'price', 'stocked', 'note'],
    needed: ['code', 'name', 'unit', 'price'],
    withoutPrices: ['price'],
    searched: ['code', 'name', 'unit'],
    preview: ['unit', 'price', 'stocked'],
    cells: (data: StoredProducts, language: Language): Shown[] =>
      data.records.map(({ record }) => productShown(record, language)),
    send: (api: Api, rows: ListRequest[]) => api.importProducts(rows as ImportProductRow[]),
  },
} as const;

/** The cells of a list's copy, in the copy's own order. */
export function cellsOf(
  kind: ListKind,
  data: StoredCustomers | StoredProducts,
  language: Language,
): Shown[] {
  return (LISTS[kind].cells as (data: object, language: Language) => Shown[])(data, language);
}

/** The lists the root imports from Excel: whatever `LISTS` holds, so a kind missing there is a type error. */
export type ListKind = keyof typeof LISTS;

export const textIn = (value: unknown) => (typeof value === 'string' ? value : '');

/** A column's heading in a language. */
export const headingOf = (key: ColumnKey, language: Language) =>
  DICTIONARIES[language].lists.columns[key];

/** The stocked cell: empty, Có, Yes, 1 or true read yes; Không, No, 0 or false read no, in any case
 * and without accents. Any other word is not one (null). */
function readStocked(typed: string): boolean | null {
  const word = plain(typed);
  if (['', 'co', 'yes', '1', 'true'].includes(word)) return true;
  if (['khong', 'no', '0', 'false'].includes(word)) return false;
  return null;
}

/** A price as a person types it: whole đồng, the thousands set apart by dots or commas (95.000,
 * 95,000) or not at all. A decimal, a negative, a word, zero or more than the schema takes is not
 * a price. */
export function readPrice(typed: string): number | null {
  if (!/^(\d{1,3}([.,]\d{3})+|\d+)$/.test(typed)) return null;
  const price = Number(typed.replace(/[.,]/g, ''));
  return priceSchema.safeParse(price).success ? price : null;
}

/** The columns every row needs: the kind's own, less those a company that does not require prices does not need. */
const neededOf = (kind: ListKind, pricesRequired: boolean) =>
  (LISTS[kind].needed as readonly ColumnKey[]).filter(
    (key) => pricesRequired || !(LISTS[kind].withoutPrices as readonly ColumnKey[]).includes(key),
  );

/** The columns a company's file has: the list's own, less the stock column where the company keeps no stock (a file that holds it is still read). */
export const columnsFor = (kind: ListKind, stockKept: boolean): readonly ColumnKey[] =>
  LISTS[kind].columns.filter((key) => stockKept || key !== 'stocked');

/** The template, as sheets of cells: the list's sheet (the headings and two sample rows) and a
 * sheet that says what each column takes. Every sample is text. */
export function templateSheets(
  kind: ListKind,
  language: Language,
  fields: readonly CustomField[] = [],
  pricesRequired = true,
  stockKept = true,
): { name: string; rows: string[][] }[] {
  const words = DICTIONARIES[language];
  const columns = columnsFor(kind, stockKept);
  const samples: Record<ListKind, Cells[]> = {
    customers: [
      { code: 'KH-001', name: words.import.sampleName1, phone: '0900 000 001' },
      { code: 'KH-002', name: words.import.sampleName2, phone: '0900 000 002' },
    ].map((row) => ({ ...row, address: words.lists.sampleAddress })),
    products: [
      { code: 'SP-001', name: words.lists.sampleProduct1, price: '95000', stocked: 'Có' },
      { code: 'SP-002', name: words.lists.sampleProduct2, price: '120.000', stocked: 'Không' },
    ].map((row) => ({ ...row, unit: words.lists.sampleUnit })),
  };
  const write: Record<ColumnKey, string> = {
    ...words.lists.write,
    phone: words.import.writePhone,
    note: words.import.writeNote,
  };
  return [
    {
      name: words.lists[kind].sheet,
      rows: [
        [
          ...columns.map((key) => headingOf(key, language)),
          ...fields.map((field) => field.label[language]),
        ],
        ...samples[kind].map((sample, row) => [
          ...columns.map((key) => sample[key] ?? ''),
          ...fields.map((field) => ownSample(field, row, language)),
        ]),
      ],
    },
    {
      name: words.import.sheetNotes,
      rows: [
        [words.import.noteColumn, words.import.noteNeeded, words.import.noteWrite],
        ...columns.map((key) => [
          headingOf(key, language),
          neededOf(kind, pricesRequired).includes(key)
            ? words.import.needed
            : words.import.optional,
          write[key],
        ]),
        ...fields.map((field) => [
          field.label[language],
          words.import.optional,
          ownWrite(field, language),
        ]),
      ],
    },
  ];
}

/** Why a row will not be added. */
export type Problem =
  | { kind: 'name' }
  | { kind: 'code-missing' }
  | { kind: 'code-invalid'; code: string }
  | { kind: 'code-taken'; code: string }
  | { kind: 'code-twice'; code: string }
  | { kind: 'phone' }
  | { kind: 'unit' }
  | { kind: 'price'; typed: string }
  | { kind: 'stocked'; typed: string }
  /** A company's own field whose cell does not fit its kind. */
  | { kind: 'field'; field: CustomField }
  /** Every cell fits, but the row as a whole is no add (its details together are too long). */
  | { kind: 'row' };

/** A row of the file, read: what it says, why it is refused if it is, and the add it would be. */
export type ReadRow = {
  /** Its line in the sheet, counting the headings. */
  line: number;
  /** The cells as typed, a column the file lacks being empty. */
  cells: Cells;
  problems: Problem[];
  /** What the stocked cell reads as; null for a customer, or a word that is not one. */
  stocked: boolean | null;
  /** Set when the row holds. */
  request: ListRequest | null;
};

/** What the reading of a row differs by in each kind: the cells beyond the common ones (problems pushed as found), the add the row would be (and what its stocked cell reads as, null for a kind with none), and the schema the add is read by. A kind added to `LISTS` without an entry is a type error. */
const ROWS: Record<
  ListKind,
  {
    read: (row: {
      cell: (key: ColumnKey) => string;
      code: string;
      extra: Record<string, unknown>;
      problems: Problem[];
      /** Whether the company requires a price: an empty price cell is no price where it does not. */
      pricesRequired: boolean;
    }) => { asked: ListRequest; stocked: boolean | null };
    schema: { safeParse: (row: ListRequest) => { success: boolean } };
  }
> = {
  customers: {
    read: ({ cell, code, extra }) => ({
      asked: { code, name: cell('name'), extra },
      stocked: null,
    }),
    schema: importCustomerRowSchema,
  },
  products: {
    read: ({ cell, code, extra, problems, pricesRequired }) => {
      if (cell('unit') === '' || cell('unit').length > UNIT_MAX) problems.push({ kind: 'unit' });
      const none = cell('price') === '' && !pricesRequired;
      const price = none ? undefined : readPrice(cell('price'));
      if (price === null) problems.push({ kind: 'price', typed: cell('price') });
      const stocked = readStocked(cell('stocked'));
      if (stocked === null) problems.push({ kind: 'stocked', typed: cell('stocked') });
      return {
        asked: {
          code,
          name: cell('name'),
          unit: cell('unit'),
          ...(price === undefined ? {} : { price: price ?? 0 }),
          stocked: stocked ?? true,
          extra,
        },
        stocked,
      };
    },
    schema: importProductRowSchema,
  },
};

/**
 * The records of a sheet, its rows read by `underHeadings`; a file with no code column or no name
 * column fails. Each row is checked as the BFF checks an add, as far as the browser can know: every
 * column the list needs is needed; a code taken in the list (`taken`, in capitals) or given by an
 * earlier row that holds is refused, and so is a unit or a price that does not fit.
 */
export function readList(
  kind: ListKind,
  table: Table,
  taken: ReadonlySet<string>,
  fields: readonly CustomField[] = [],
  language = DEFAULT_NUMBER_LANGUAGE,
  pricesRequired = true,
): ReadResult<ReadRow> {
  const keys = LISTS[kind].columns;
  // The fixed columns come first, so a field named as one (a "Ghi chú") finds no column of its own: the first match wins.
  const sheet = underHeadings(
    table,
    [
      ...keys.map((key) => ({
        key: key,
        heading: (language: Language) => headingOf(key, language),
      })),
      ...fields.map((field) => ({
        key: ownSlot(field.key),
        heading: (language: Language) => field.label[language],
      })),
    ],
    ['code', 'name'],
  );
  if (sheet.kind === 'failed') return sheet;

  const given = new Set<string>();
  const rows = sheet.rows.map(({ line, raw }): ReadRow => {
    const cells: Cells = Object.fromEntries(
      keys.map((key) => [key, key === 'phone' ? phoneCell(raw(key)) : textOf(raw(key))]),
    );
    const cell = (key: ColumnKey) => cells[key] ?? '';
    const problems: Problem[] = [];
    if (cell('name') === '' || cell('name').length > NAME_MAX) problems.push({ kind: 'name' });
    const typed = cell('code');
    const code = normaliseEmployeeCode(typed);
    if (typed === '') problems.push({ kind: 'code-missing' });
    else if (!employeeCodeIsValid(typed)) problems.push({ kind: 'code-invalid', code: typed });
    else if (taken.has(code)) problems.push({ kind: 'code-taken', code });
    else if (given.has(code)) problems.push({ kind: 'code-twice', code });
    // A phone cell is read by the one phone rule, as the staff import reads it.
    const phone = normalisePhone(cell('phone'));
    if (phone !== '' && !phoneIsValid(phone)) problems.push({ kind: 'phone' });
    const extra: Record<string, unknown> = {};
    for (const key of ['phone', 'address', 'note'] as const) {
      const value = key === 'phone' ? phone : cell(key);
      if (value !== '') extra[key] = value;
    }
    // A company's own fields, read apart from the cells: a field keyed `name` or `price` never meets the built-in one.
    for (const field of fields) {
      const read = ownRead(field, raw(ownSlot(field.key)), language);
      if (read === null) problems.push({ kind: 'field', field });
      else if (read.value !== undefined) extra[field.key] = read.value;
    }
    const { asked, stocked } = ROWS[kind].read({ cell, code, extra, problems, pricesRequired });
    // The row as the add reads it, so no row that the add would refuse is offered.
    if (problems.length === 0 && !ROWS[kind].schema.safeParse(asked).success) {
      problems.push({ kind: 'row' });
    }
    if (problems.length === 0) given.add(code);
    return { line, cells, problems, stocked, request: problems.length > 0 ? null : asked };
  });
  return { kind: 'read', rows };
}
