import {
  type CustomField,
  IMPORT_MAX_ROWS,
  type StoredCustomers,
  type StoredProducts,
} from '@credo/shared';
import { describe, expect, it } from 'vitest';
import {
  cellsOf,
  columnsFor,
  headingOf,
  LISTS,
  readList,
  readPrice,
  templateSheets,
} from './listSheet';
import type { Table } from './importSheet';
import { DICTIONARIES } from './i18n';
import { priceOf } from './number';

const C = { en: DICTIONARIES.en.lists, vi: DICTIONARIES.vi.lists };
/** A word as a person types it without accents, the way a reader must forgive. */
const unaccented = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd');

const customers = (...rows: string[][]): Table => [
  [C.en.columns.code, C.en.columns.name, C.en.columns.phone, C.en.columns.address],
  ...rows,
];
const products = (...rows: string[][]): Table => [
  [C.en.columns.code, C.en.columns.name, C.en.columns.unit, C.en.columns.price],
  ...rows,
];
const none = new Set<string>();

const problems = (table: Table, kind: 'customers' | 'products' = 'customers', taken = none) => {
  const read = readList(kind, table, taken);
  if (read.kind === 'failed') throw new Error(read.reason);
  return read.rows.map((row) => row.problems.map((found) => found.kind));
};

describe('a record’s own values', () => {
  it('are kept apart from its cells: a field keyed name, code, phone or note never overwrites the real one', () => {
    const data = {
      records: [
        {
          v: 'c',
          record: {
            id: 'id-1',
            code: 'KH-1',
            name: 'Real name',
            extra: {
              phone: '0908220001',
              name: 'Own name',
              code: 'Own code',
              note: 'x',
              group: 'a',
            },
          },
        },
      ],
    } as unknown as StoredCustomers;

    const [row] = cellsOf('customers', data, 'vi');

    expect(row).toMatchObject({ id: 'id-1', code: 'KH-1', name: 'Real name', note: 'x' });
    expect(row.own).toMatchObject({ name: 'Own name', code: 'Own code', group: 'a' });
  });
});

const own = (key: string, kind: CustomField['kind'] = 'text', heading = key): CustomField => ({
  key,
  label: { vi: heading, en: heading },
  kind,
  options: [],
  inList: false,
});

describe('a company’s own fields in a file', () => {
  it('are columns of the template after the fixed ones, with a sample and a note each', () => {
    const [sheet, notes] = templateSheets('customers', 'en', [own('tax', 'number', 'Tax')]);

    expect(sheet.rows[0].at(-1)).toBe('Tax');
    expect(sheet.rows[1].at(-1)).toBe('1');
    expect(notes.rows.at(-1)).toEqual([
      'Tax',
      DICTIONARIES.en.import.optional,
      DICTIONARIES.en.import.writeNumber,
    ]);
  });

  it('are read into the row’s extra; a cell that does not fit refuses the row; a file with no such column reads as it did', () => {
    const fields = [own('tax', 'number', 'Tax')];
    const withTax = readList(
      'customers',
      [
        [...customers()[0], 'Tax'],
        ['KH-1', 'A', '', '', '12'],
        ['KH-2', 'B', '', '', 'x'],
        ['KH-3', 'C', '', '', ''],
      ],
      none,
      fields,
    );
    const without = readList('customers', customers(['KH-1', 'A', '', '']), none, fields);
    if (withTax.kind === 'failed' || without.kind === 'failed') throw new Error('failed');

    expect(withTax.rows.map((row) => row.request?.extra)).toEqual([{ tax: 12 }, undefined, {}]);
    expect(withTax.rows[1].problems).toEqual([{ kind: 'field', field: fields[0] }]);
    expect(without.rows[0].request?.extra).toEqual({});
  });

  it('keep apart from the built-in cells: a field keyed name or code takes only its own column, and one headed as a built-in one gets none', () => {
    const fields = [own('name', 'text', 'Other'), own('note', 'text', C.en.columns.note)];
    const read = readList(
      'customers',
      [
        ['Code', 'Name', 'Other', C.en.columns.note],
        ['KH-1', 'Real', 'Own', 'The note'],
      ],
      none,
      fields,
    );
    if (read.kind === 'failed') throw new Error('failed');

    expect(read.rows[0].cells).toMatchObject({ code: 'KH-1', name: 'Real', note: 'The note' });
    expect(read.rows[0].request).toMatchObject({
      name: 'Real',
      extra: { name: 'Own', note: 'The note' },
    });
  });
});

describe('a price', () => {
  it('A price is a whole number of đồng above zero; typed with dots or commas between the thousands (95.000) it reads as 95000; a decimal, a negative or a word is refused', () => {
    for (const [typed, price] of [
      ['95000', 95000],
      ['95.000', 95000],
      ['95,000', 95000],
      ['1.650.000', 1650000],
      ['1', 1],
      ['1000000000000', 10 ** 12],
    ] as const) {
      expect(readPrice(typed), typed).toBe(price);
    }
    for (const typed of [
      '',
      '0',
      '-5',
      '95.5',
      '95,000.50',
      '1.5000',
      'thương lượng',
      '95k',
      '1000000000001',
      '9'.repeat(30),
    ]) {
      expect(readPrice(typed), typed).toBeNull();
    }
  });
});

describe('the template', () => {
  it('For each list the app gives a template in Vietnamese or English: its columns, two sample rows, and a sheet saying what each column takes', () => {
    for (const kind of ['customers', 'products'] as const) {
      for (const language of ['en', 'vi'] as const) {
        const [sheet, notes] = templateSheets(kind, language);
        const keys = LISTS[kind].columns;

        expect(sheet.rows[0]).toEqual(keys.map((key) => headingOf(key, language)));
        expect(sheet.rows).toHaveLength(3);
        expect(sheet.rows[1]?.[0]).toMatch(/^(KH|SP)-001$/);
        expect(notes.rows).toHaveLength(keys.length + 1);
        // every column says what to write, and whether the row needs it
        for (const [at, key] of keys.entries()) {
          const [heading, needed, write] = notes.rows[at + 1];
          expect(heading).toBe(headingOf(key, language));
          expect(write?.length).toBeGreaterThan(5);
          const must = (LISTS[kind].needed as readonly string[]).includes(key);
          expect(needed === notes.rows[1]?.[1], key).toBe(must);
        }
      }
    }
    // the products' second sample shows the dotted price, which reads
    const [products] = templateSheets('products', 'en');
    expect(products.rows[2]?.[3]).toBe('120.000');
    expect(readPrice(products.rows[2]?.[3])).toBe(120000);
    // the stocked column sits between the price and the note: the first sample Có, the second Không
    expect(products.rows[0]?.slice(3)).toEqual([
      C.en.columns.price,
      C.en.columns.stocked,
      C.en.columns.note,
    ]);
    expect([products.rows[1]?.[4], products.rows[2]?.[4]]).toEqual(['Có', 'Không']);
  });
});

describe('reading a file', () => {
  it('names the headings no column answers to', () => {
    expect(
      readList(
        'customers',
        [
          ['Mã', 'Tên', 'Sđt cũ'],
          ['K-1', 'Lan', '1'],
        ],
        new Set(),
      ),
    ).toMatchObject({ kind: 'read', unread: ['Sđt cũ'] });
  });

  it('A customer needs a code and a name; a product a code, a name, a unit and a price; a row missing one is refused, naming it', () => {
    expect(problems(customers(['KH-1', '', '0900000001'], ['', 'Có tên'], ['KH-3', 'Đủ']))).toEqual(
      [['name'], ['code-missing'], []],
    );
    expect(
      problems(
        products(
          ['SP-1', 'Thiếu đơn vị', '', '5000'],
          ['SP-2', 'Thiếu giá', 'bao', ''],
          ['SP-3', 'Đơn vị dài', 'x'.repeat(21), '5000'],
          ['SP-4', 'Đủ', 'bao', '5.000'],
        ),
        'products',
      ),
    ).toEqual([['unit'], ['price'], ['unit'], []]);
    expect(problems(customers(['KH-1', 'x'.repeat(201)]))).toEqual([['name']]);
  });

  it('A code is 2 to 20 letters, digits and hyphens, read in capitals, unique in its list; one already in the list, or twice in the file, is refused, and the one there stays as it was', () => {
    const read = readList(
      'customers',
      customers(
        ['kh-1', 'Chữ thường'],
        ['KH-1', 'Lặp trong tệp'],
        ['a b', 'Mã sai'],
        ['K', 'Mã ngắn'],
        ['KH-2', 'Đã có trong danh sách'],
        ['kh-9', 'Tiếp theo'],
      ),
      new Set(['KH-2']),
    );

    expect(read.kind === 'read' && read.rows.map((row) => row.problems)).toEqual([
      [],
      [{ kind: 'code-twice', code: 'KH-1' }],
      [{ kind: 'code-invalid', code: 'a b' }],
      [{ kind: 'code-invalid', code: 'K' }],
      [{ kind: 'code-taken', code: 'KH-2' }],
      [],
    ]);
    // the one that holds is read in capitals, and a refused row gives no code to a later one
    expect(read.kind === 'read' && read.rows.map((row) => row.request?.code)).toEqual([
      'KH-1',
      undefined,
      undefined,
      undefined,
      undefined,
      'KH-9',
    ]);
  });

  it('A customer’s phone, address and note, and a product’s note, are kept (the phone as its digits) and may be empty', () => {
    const table: Table = [
      [
        C.vi.columns.code,
        C.vi.columns.name,
        C.vi.columns.phone,
        C.vi.columns.address,
        C.vi.columns.note,
      ],
      ['KH-1', 'Đủ', '0909 000 111', '1 Đường Một', 'Ghi chú'],
      ['KH-2', 'Trống', '', '', ''],
    ];
    const read = readList('customers', table, none);

    expect(read.kind === 'read' && read.rows.map((row) => row.request)).toEqual([
      {
        code: 'KH-1',
        name: 'Đủ',
        extra: { phone: '0909000111', address: '1 Đường Một', note: 'Ghi chú' },
      },
      { code: 'KH-2', name: 'Trống', extra: {} },
    ]);
    const noted = readList(
      'products',
      [
        [
          C.en.columns.code,
          C.en.columns.name,
          C.en.columns.unit,
          C.en.columns.price,
          C.en.columns.note,
        ],
        ['SP-1', 'Có chú thích', 'bao', '95.000', 'Bao 50 kg'],
        ['SP-2', 'Không', 'bao', '95000', ''],
      ],
      none,
    );
    expect(noted.kind === 'read' && noted.rows.map((row) => row.request)).toEqual([
      {
        code: 'SP-1',
        name: 'Có chú thích',
        unit: 'bao',
        price: 95000,
        stocked: true,
        extra: { note: 'Bao 50 kg' },
      },
      { code: 'SP-2', name: 'Không', unit: 'bao', price: 95000, stocked: true, extra: {} },
    ]);
  });

  it('A product says whether its stock is kept (Quản lý tồn kho / Stocked: Có or Không). An empty cell reads Có. Không, No, 0 or false read Không; Có, Yes, 1 or true read Có. Any other word refuses the row and names the column', () => {
    const typed = [
      '',
      C.vi.yes,
      unaccented(C.vi.yes).toLowerCase(),
      C.en.yes,
      '1',
      'TRUE',
      C.vi.no,
      unaccented(C.vi.no).toLowerCase(),
      C.en.no,
      '0',
      'false',
      'có thể',
    ];
    const table: Table = [
      [
        C.vi.columns.code,
        C.vi.columns.name,
        C.vi.columns.unit,
        C.vi.columns.price,
        C.vi.columns.stocked,
      ],
      ...typed.map((value, at) => [`P-${at}`, 'Hàng', 'bao', '5000', value]),
    ];
    const read = readList('products', table, none);

    expect(read.kind === 'read' && read.rows.map((row) => row.problems)).toEqual([
      ...typed.slice(0, 11).map(() => []),
      [{ kind: 'stocked', typed: 'có thể' }],
    ]);
    expect(
      read.kind === 'read' &&
        read.rows.slice(0, 11).map((row) => (row.request as { stocked: boolean }).stocked),
    ).toEqual([true, true, true, true, true, true, false, false, false, false, false]);
    // The blank reading yes is on purpose and the add window agrees with it: its stock switch starts on
    // (`AddRecordDialog.tsx`'s `stocked: true`, pinned in `ListPage.test.tsx`), so a product nobody said anything
    // about is the same record by either way in (the piece's invariant).
    // a file with no such column reads every product as stocked
    const without = readList('products', products(['SP-1', 'Một', 'bao', '5000']), none);
    expect(
      without.kind === 'read' && (without.rows[0]?.request as { stocked: boolean }).stocked,
    ).toBe(true);
  });

  it('A price is read from the file as a person typed it: a dotted price holds, and a word is refused with what was typed', () => {
    const read = readList(
      'products',
      products(
        ['SP-1', 'Có dấu chấm', 'bao', '88.000'],
        ['SP-2', 'Một chữ', 'bao', 'thương lượng'],
      ),
      none,
    );

    expect(read.kind === 'read' && read.rows.map((row) => row.problems)).toEqual([
      [],
      [{ kind: 'price', typed: 'thương lượng' }],
    ]);
    expect(read.kind === 'read' && read.rows[0]?.request).toMatchObject({ price: 88000 });
  });

  it('A company that does not require prices reads an empty price cell as no price, never a 0, and still refuses one that is no number; one that requires them refuses the empty cell', () => {
    const table = products(['SP-1', 'Không giá', 'bao', ''], ['SP-2', 'Một chữ', 'bao', 'xin giá']);

    const optional = readList('products', table, none, [], 'vi', false);
    expect(optional.kind === 'read' && optional.rows.map((row) => row.problems)).toEqual([
      [],
      [{ kind: 'price', typed: 'xin giá' }],
    ]);
    const request = optional.kind === 'read' ? optional.rows[0]?.request : null;
    expect(request).not.toHaveProperty('price');
    const required = readList('products', table, none);
    expect(required.kind === 'read' && required.rows[0]?.problems).toEqual([
      { kind: 'price', typed: '' },
    ]);
  });

  it('stock-steps#3: the template of a company that keeps no stock has no stock column, in its sample or its notes, and the other columns stay as they were', () => {
    const [sheet, notes] = templateSheets('products', 'vi', [], true, false);
    const stocked = headingOf('stocked', 'vi');
    expect(sheet.rows[0]).not.toContain(stocked);
    expect(sheet.rows[1]).toHaveLength(sheet.rows[0]?.length ?? -1);
    expect(notes.rows.map((row) => row[0])).not.toContain(stocked);
    const kept = templateSheets('products', 'vi', []);
    expect(kept[0].rows[0]).toContain(stocked);
    expect(sheet.rows[0]).toEqual(kept[0].rows[0]?.filter((one) => one !== stocked));
    expect(columnsFor('customers', false)).toEqual(LISTS.customers.columns);
  });

  it('The template calls the price column required only for a company that requires prices; every other column is told as before', () => {
    const noteOf = (priced: boolean, key: 'price' | 'unit') => {
      const [, notes] = templateSheets('products', 'vi', [], priced);
      return notes.rows.find((row) => row[0] === headingOf(key, 'vi'))?.[1];
    };

    expect(noteOf(true, 'price')).toBe(DICTIONARIES.vi.import.needed);
    expect(noteOf(false, 'price')).toBe(DICTIONARIES.vi.import.optional);
    expect(noteOf(false, 'unit')).toBe(DICTIONARIES.vi.import.needed);
    const [, customerNotes] = templateSheets('customers', 'vi', [], false);
    expect(customerNotes.rows[1]?.[1]).toBe(DICTIONARIES.vi.import.needed);
  });

  it('A file over 500 rows, or without its code or name column, is refused before any row is read, saying what to fix', () => {
    const reason = (table: Table) => {
      const read = readList('customers', table, none);
      return read.kind === 'failed' ? read.reason : 'read';
    };

    expect(reason([[C.en.columns.name], ['Một']])).toBe('no-code');
    expect(reason([[C.en.columns.code], ['KH-1']])).toBe('no-name');
    expect(reason([[C.en.columns.code, C.en.columns.name]])).toBe('no-rows');
    expect(reason([[], [C.en.columns.code, C.en.columns.name], [null, null]])).toBe('no-rows');
    expect(reason([])).toBe('no-code');
    expect(
      reason(
        customers(...Array.from({ length: IMPORT_MAX_ROWS + 1 }, (_, at) => [`K-${at}`, 'Tên'])),
      ),
    ).toBe('too-many');
    expect(
      reason(customers(...Array.from({ length: IMPORT_MAX_ROWS }, (_, at) => [`K-${at}`, 'Tên']))),
    ).toBe('read');
  });

  it('reads a customer’s phone by the one phone rule: its digits are kept, a sheet’s number gets its 0 back, and one that is no phone refuses the row', () => {
    const read = readList(
      'customers',
      [
        [C.en.columns.code, C.en.columns.name, C.en.columns.phone],
        ['KH-1', 'Dấu', '+84 912 345 678'],
        ['KH-2', 'Số', 912345678],
        ['KH-3', 'Ngắn', '0900'],
      ],
      none,
    );

    expect(read.kind === 'read' && read.rows.map((row) => row.problems)).toEqual([
      [],
      [],
      [{ kind: 'phone' }],
    ]);
    expect(read.kind === 'read' && read.rows.map((row) => row.request?.extra)).toEqual([
      { phone: '0912345678' },
      { phone: '0912345678' },
      undefined,
    ]);
  });

  it('reads the headings in either language, any order, without accents or case, and a column the list lacks as empty', () => {
    const read = readList(
      'customers',
      [
        ['ĐỊA CHỈ', 'tên *', 'MA'],
        [' 5 Đường Năm ', 'Chữ lẫn', 'kh-5'],
        [new Date(Date.UTC(2026, 9, 1)), 'Ngày', 'KH-6'],
      ],
      none,
    );

    expect(read.kind === 'read' && read.rows.map((row) => row.cells)).toEqual([
      { code: 'kh-5', name: 'Chữ lẫn', phone: '', address: '5 Đường Năm', note: '' },
      { code: 'KH-6', name: 'Ngày', phone: '', address: '2026-10-01', note: '' },
    ]);
  });

  it('refuses a row whose details together are too long to save, as the add would', () => {
    expect(problems(customers(['KH-1', 'Dài', '0900000001', 'x'.repeat(9000)]))).toEqual([['row']]);
  });
});

describe('the products’ own fields in a file', () => {
  it('are columns of the template after the fixed ones, and are read apart from the price, unit, name and code cells', () => {
    const fields = [own('price', 'text', 'Other price'), own('code', 'text', 'Other code')];
    const [sheet] = templateSheets('products', 'en', fields);
    expect(sheet.rows[0].slice(-2)).toEqual(['Other price', 'Other code']);

    const read = readList(
      'products',
      [
        [...products()[0], 'Other price', 'Other code'],
        ['VT-1', 'Real', 'bag', '1200', 'own price', 'own code'],
      ],
      none,
      fields,
    );
    if (read.kind === 'failed') throw new Error('failed');

    expect(read.rows[0].request).toMatchObject({
      code: 'VT-1',
      name: 'Real',
      unit: 'bag',
      price: 1200,
      extra: { price: 'own price', code: 'own code' },
    });
  });

  it('are kept apart from the cells of a product, a field keyed price or unit never overwriting the real one', () => {
    const data = {
      records: [
        {
          v: 'p',
          record: {
            id: 'id-1',
            code: 'VT-1',
            name: 'Real',
            unit: 'bag',
            price: 1200,
            stocked: true,
            extra: { price: 'own price', unit: 'own unit' },
          },
        },
      ],
    } as unknown as StoredProducts;

    const [row] = cellsOf('products', data, 'en');

    expect(row.unit).toBe('bag');
    expect(row.price).toBe(priceOf(1200, 'en'));
    expect(row.own).toEqual({ price: 'own price', unit: 'own unit' });
  });
});
