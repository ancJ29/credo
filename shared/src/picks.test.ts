import { describe, expect, it } from 'vitest';
import { type CustomField, customFieldsSchema } from './fields';
import {
  correctedLines,
  correctionStands,
  correctOrderRequestSchema,
  type Order,
  orderAddedAs,
  orderLineSchema,
  partOf,
  priceLines,
  restOf,
  saveOrderRequestSchema,
  withoutRest,
} from './orders';
import {
  type PickCell,
  pickCellsSchema,
  picksOf,
  type Picks,
  picksShown,
  picksTable,
  sameCells,
} from './picks';
import { addQuantities } from './quantity';
import type { Product } from './lists';

const colour: CustomField = {
  key: 'colour',
  label: { vi: 'Màu', en: 'Colour' },
  kind: 'choices',
  options: [
    { value: 'black', label: { vi: 'Đen', en: 'Black' } },
    { value: 'white', label: { vi: 'Trắng', en: 'White' } },
  ],
  inList: false,
  pickedOnOrder: true,
};
const size: CustomField = {
  key: 'size',
  label: { vi: 'Size', en: 'Size' },
  kind: 'words',
  options: [],
  inList: false,
  pickedOnOrder: true,
};
const fields = [size, colour];
const ULID = '01JGZ0000000000000000000AA';
const cell = (s: string, c: string, quantity: number): PickCell => ({
  of: { size: s, colour: c },
  quantity,
});
const cells = [cell('M', 'black', 10), cell('L', 'black', 20), cell('M', 'white', 5)];
const product: Product = {
  id: ULID,
  code: 'AT-01',
  name: 'Áo',
  unit: 'cái',
  price: 1000,
  stocked: false,
  extra: {},
};
const lines = (quantity: number, asked?: PickCell[]) => [
  { productId: ULID, quantity, ...(asked ? { cells: asked } : {}) },
];
const priced = (asked = lines(35, cells)) => {
  const found = priceLines(asked, [product], false, fields);
  if (found.kind !== 'priced') throw new Error(found.kind);
  return found.lines;
};

describe('a line’s cells', () => {
  it('are each combination once, one to a hundred, of one or two fields', () => {
    expect(pickCellsSchema.safeParse(cells).success).toBe(true);
    const swapped = { of: { colour: 'black', size: 'M' }, quantity: 1 };
    expect(pickCellsSchema.safeParse([cell('M', 'black', 1), swapped]).success).toBe(false);
    expect(pickCellsSchema.safeParse([]).success).toBe(false);
    const many = Array.from({ length: 101 }, (_, at) => cell(`s${at}`, 'black', 1));
    expect(pickCellsSchema.safeParse(many).success).toBe(false);
    expect(pickCellsSchema.safeParse(many.slice(1)).success).toBe(true);
    for (const of of [{}, { a: '1', b: '2', c: '3' }]) {
      expect(pickCellsSchema.safeParse([{ of, quantity: 1 }]).success).toBe(false);
    }
  });

  it('are the same in the grid’s order, whatever the order of their keys', () => {
    expect(sameCells(undefined, undefined)).toBe(true);
    expect(sameCells(cells, undefined)).toBe(false);
    expect(
      sameCells([cell('M', 'black', 1)], [{ of: { colour: 'black', size: 'M' }, quantity: 1 }]),
    ).toBe(true);
    expect(sameCells([cell('M', 'black', 1)], [cell('M', 'black', 2)])).toBe(false);
  });

  it('add up to the quantity asked and saved, in thousandths', () => {
    const save = (quantity: number) => ({
      customerId: ULID,
      lines: [
        { productId: ULID, quantity, cells: [cell('M', 'black', 0.1), cell('L', 'black', 0.2)] },
      ],
      extra: {},
    });
    expect(saveOrderRequestSchema.safeParse(save(0.3)).success).toBe(true);
    expect(saveOrderRequestSchema.safeParse(save(0.4)).success).toBe(false);
    expect(
      correctOrderRequestSchema.safeParse({
        version: ULID,
        lines: [{ productId: ULID, quantity: 34, cells }],
      }).success,
    ).toBe(false);
    const [line] = priced();
    expect(orderLineSchema.safeParse(line).success).toBe(true);
    expect(orderLineSchema.safeParse({ ...line, quantity: 34 }).success).toBe(false);
  });

  it('are refused by a third picked field, and by a kind that holds one value', () => {
    const third = { ...size, key: 'cut' };
    expect(customFieldsSchema.safeParse(fields).success).toBe(true);
    expect(customFieldsSchema.safeParse([...fields, third]).success).toBe(false);
    expect(customFieldsSchema.safeParse([{ ...size, kind: 'text' }]).success).toBe(false);
  });
});

describe('the stored form of a line’s cells', () => {
  it('takes the words from the fields, in the settings’ order, names for the options used', () => {
    expect(picksOf(cells, fields)).toEqual({
      fields: [
        { key: 'size', label: size.label },
        {
          key: 'colour',
          label: colour.label,
          names: { black: colour.options[0].label, white: colour.options[1].label },
        },
      ],
      cells,
    });
  });

  it('is none for a key never ticked, and for a third field', () => {
    expect(picksOf(cells, [size, { ...colour, pickedOnOrder: undefined }])).toBeUndefined();
    expect(picksOf(cells, [])).toBeUndefined();
    const held = picksOf(cells, fields)!;
    expect(picksOf([{ of: { cut: 'x' }, quantity: 1 }], [{ ...size, key: 'cut' }], held)).toEqual({
      fields: [{ key: 'cut', label: size.label }],
      cells: [{ of: { cut: 'x' }, quantity: 1 }],
    });
    expect(
      picksOf(
        [
          { of: { size: 'M', colour: 'black' }, quantity: 1 },
          { of: { cut: 'x' }, quantity: 1 },
        ],
        [...fields, { ...size, key: 'cut' }],
      ),
    ).toBeUndefined();
  });

  it('keeps the words a held line had, a field unticked since and an option renamed, a new value today’s', () => {
    const held = picksOf([cell('M', 'black', 1)], fields)!;
    const renamed: CustomField = {
      ...colour,
      pickedOnOrder: undefined,
      label: { vi: 'Màu mới', en: 'New colour' },
      options: [
        { value: 'black', label: { vi: 'Đen tuyền', en: 'Jet' } },
        { value: 'white', label: { vi: 'Trắng ngà', en: 'Ivory' } },
      ],
    };
    const next = picksOf([cell('M', 'black', 1), cell('M', 'white', 2)], [renamed, size], held)!;
    expect(next.fields.map((field) => field.key)).toEqual(['size', 'colour']);
    expect(next.fields[1].label).toEqual(colour.label);
    expect(next.fields[1].names).toEqual({
      black: { vi: 'Đen', en: 'Black' },
      white: { vi: 'Trắng ngà', en: 'Ivory' },
    });
  });
});

describe('the picks as they are read', () => {
  const shown = (asked: PickCell[], of = fields) => picksShown(picksOf(asked, of)!, 'vi');

  it('is one text a colour, a size never parting from its figure', () => {
    expect(shown(cells)).toEqual(['Đen: M\u00a010, L\u00a020', 'Trắng: M\u00a05']);
    expect(picksShown(picksOf(cells, fields)!, 'en')[0]).toBe('Black: M\u00a010, L\u00a020');
  });

  it('is written the other way round where the whole line has one size', () => {
    expect(shown([cell('FreeSize', 'white', 10), cell('FreeSize', 'black', 1250)])).toEqual([
      'FreeSize: Trắng\u00a010, Đen\u00a01.250',
    ]);
  });

  it('reads one box alone colour first', () => {
    expect(shown([cell('M', 'black', 10)])).toEqual(['Đen: M\u00a010']);
  });

  it('keeps the line’s order of colours for what is left of it', () => {
    const line = [cell('M', 'black', 1), cell('M', 'white', 1), cell('L', 'black', 1)];
    const left = picksOf([cell('M', 'white', 1), cell('L', 'black', 1)], fields)!;
    expect(picksShown(left, 'vi', line)).toEqual(['Đen: L\u00a01', 'Trắng: M\u00a01']);
    const oneSize = picksOf([cell('M', 'white', 1), cell('M', 'black', 1)], fields)!;
    expect(picksShown(oneSize, 'vi', line)).toEqual(['M: Đen\u00a01, Trắng\u00a01']);
  });

  it('is one block headed by the field’s name where there is one field', () => {
    const one = [
      { of: { size: 'M' }, quantity: 2.5 },
      { of: { size: 'L' }, quantity: 1 },
    ];
    expect(shown(one)).toEqual(['Size: M\u00a02,5, L\u00a01']);
  });

  it('heads a cell with no colour by a dash, and draws a value with no name as it is', () => {
    expect(shown([cell('M', 'gone', 1), { of: { size: 'L' }, quantity: 2 }])).toEqual([
      'gone: M\u00a01',
      '–: L\u00a02',
    ]);
    expect(shown([cell('M', 'black', 1), { of: { colour: 'white' }, quantity: 2 }])).toEqual([
      'Đen: M\u00a01',
      'Trắng: 2',
    ]);
  });
});

describe('an order’s lines with picks', () => {
  const order = (over: Partial<Order> = {}) =>
    ({ state: 'confirmed', lines: priced(), ...over }) as Order;

  it('are priced by the whole quantity, and none without cells holds a key of picks', () => {
    const [line] = priced();
    expect(line.amount).toBe(35000);
    expect(line.picks?.cells).toEqual(cells);
    expect(priced(lines(35))[0]).not.toHaveProperty('picks');
    expect(priceLines(lines(35, cells), [product], false)).toEqual({
      kind: 'picks',
      productId: ULID,
    });
  });

  it('keep the held words on a correction and a resave, and refuse a key never ticked', () => {
    const held = priced();
    const unticked = fields.map((field) => ({ ...field, pickedOnOrder: undefined }));
    for (const found of [
      correctedLines(held, lines(35, cells), [product], false, unticked),
      priceLines(lines(35, cells), [product], false, unticked, held),
    ]) {
      expect(found.kind === 'priced' && found.lines[0].picks).toEqual(held[0].picks);
    }
    expect(correctedLines([], lines(35, cells), [product], false, unticked)).toEqual({
      kind: 'picks',
      productId: ULID,
    });
  });

  it('compare their cells: a press again, and not with other cells', () => {
    const other = [cell('M', 'black', 30), cell('M', 'white', 5)];
    expect(correctionStands(order(), { lines: lines(35, cells) })).toBe(true);
    expect(correctionStands(order(), { lines: lines(35, other) })).toBe(false);
    expect(correctionStands(order(), { lines: lines(35) })).toBe(false);
    const row = { customerId: 'c1', lines: lines(35, cells), extra: {} };
    const record = order({
      customer: { id: 'c1', code: 'KH-1', name: 'A', extra: {} },
      day: '2026-12-28',
      extra: {},
    });
    expect(orderAddedAs(row, record)).toBe(true);
    expect(orderAddedAs({ ...row, lines: lines(35, other) }, record)).toBe(false);
  });

  it('are given in part by naming their cells, each within its rest, and the rest says what is left', () => {
    const whole = { lines: priced() };
    const asked = [cell('L', 'black', 5), cell('M', 'white', 5)];
    const given = partOf(whole, [{ productId: ULID, quantity: 10, cells: [...asked].reverse() }])!;
    // in the grid's order, the words with them, priced by the quantity
    expect(given[0]).toMatchObject({ quantity: 10, amount: 10_000 });
    expect(given[0].picks).toEqual({ fields: whole.lines[0].picks!.fields, cells: asked });
    const part = { id: 'd', number: 'GH-261228-001', day: '2026-12-28', lines: given };
    const after = { ...whole, delivered: [part] };
    const left = [cell('M', 'black', 10), cell('L', 'black', 15)];
    expect(restOf(after)[0].picks?.cells).toEqual(left);
    expect(withoutRest({ ...order(), delivered: [part] }).lines[0].picks?.cells).toEqual(asked);
    // the whole rest need not name them, and may
    expect(partOf(after, [{ productId: ULID, quantity: 25 }])).toEqual(restOf(after));
    expect(partOf(after, [{ productId: ULID, quantity: 25, cells: left }])).toEqual(restOf(after));
    for (const [quantity, cells] of [
      [16, [cell('L', 'black', 16)]],
      [5, [cell('XL', 'black', 5)]],
      [5, [cell('M', 'white', 5)]],
      [6, [cell('M', 'black', 5)]],
    ] as const) {
      expect(partOf(after, [{ productId: ULID, quantity, cells: [...cells] }])).toBeNull();
    }
    // a line with nothing picked takes no cells
    const plain = { lines: priced(lines(35)) };
    expect(
      partOf(plain, [{ productId: ULID, quantity: 5, cells: [cell('M', 'black', 5)] }]),
    ).toBeNull();
  });

  it('are given whole or not at all without their cells, and dropped where a quantity changes', () => {
    const whole = { lines: priced() };
    expect(restOf(whole)).toEqual(whole.lines);
    expect(partOf(whole, [{ productId: ULID, quantity: 35 }])).toEqual(whole.lines);
    expect(partOf(whole, [{ productId: ULID, quantity: 10 }])).toBeNull();
    const part = {
      id: 'd',
      number: 'GH-261228-001',
      day: '2026-12-28',
      lines: [{ ...priced(lines(10))[0] }],
    };
    expect(restOf({ ...whole, delivered: [part] })[0]).not.toHaveProperty('picks');
    const cut = withoutRest({ ...order(), delivered: [part] });
    expect(cut.lines[0]).not.toHaveProperty('picks');
    expect(withoutRest({ ...order(), delivered: [{ ...part, lines: priced() }] }).lines).toEqual(
      priced(),
    );
  });
});

describe('the picks as a table', () => {
  const words = (text: string) => ({ vi: text, en: text });
  const fields: Picks['fields'] = [
    { key: 'size', label: words('Cỡ') },
    { key: 'colour', label: words('Màu'), names: { black: { vi: 'Đen', en: 'Black' } } },
  ];
  const cell = (of: Record<string, string>, quantity: number): PickCell => ({ of, quantity });
  const table = (cells: PickCell[], own?: CustomField[]) =>
    picksTable({ fields, cells }, 'vi', own);

  it('puts the first field across and the last down, a figure only where the line holds one', () => {
    expect(
      table([
        cell({ size: 'M', colour: 'black' }, 20),
        cell({ size: 'L', colour: 'black' }, 30),
        cell({ size: 'L', colour: 'Trắng' }, 5),
      ]),
    ).toEqual({
      columns: ['M', 'L'],
      rows: [
        { name: 'Đen', figures: [20, 30], total: 50 },
        { name: 'Trắng', figures: [undefined, 5], total: 5 },
      ],
      totalled: true,
    });
  });

  it('joins the rows’ orders: M and XL in one row, L and XL in the next read M, L, XL', () => {
    const cells = [
      cell({ size: 'M', colour: 'a' }, 1),
      cell({ size: 'XL', colour: 'a' }, 1),
      cell({ size: 'L', colour: 'b' }, 1),
      cell({ size: 'XL', colour: 'b' }, 1),
      cell({ size: '3XL', colour: 'b' }, 1),
    ];
    expect(table(cells).columns).toEqual(['M', 'L', 'XL', '3XL']);
  });

  it('stands the columns in the field’s own options’ order, a value that is no option after them', () => {
    const own: CustomField = {
      key: 'size',
      label: words('Cỡ'),
      kind: 'choices',
      options: ['S', 'M', 'L'].map((value) => ({ value, label: words(value) })),
      inList: false,
      pickedOnOrder: true,
    };
    const cells = [
      cell({ size: 'Riêng', colour: 'a' }, 1),
      cell({ size: 'L', colour: 'a' }, 2),
      cell({ size: 'S', colour: 'a' }, 3),
    ];
    const made = table(cells, [own]);
    expect(made.columns).toEqual(['S', 'L', 'Riêng']);
    expect(made.rows[0].figures).toEqual([3, 2, 1]);
  });

  it('says no total with one column, nor with one field, which is one row named by it', () => {
    expect(
      table([
        cell({ size: 'FreeSize', colour: 'a' }, 10),
        cell({ size: 'FreeSize', colour: 'b' }, 20),
      ]).totalled,
    ).toBe(false);
    expect(
      picksTable(
        { fields: [fields[0]], cells: [cell({ size: 'M' }, 1), cell({ size: 'L' }, 2)] },
        'en',
      ),
    ).toEqual({
      columns: ['M', 'L'],
      rows: [{ name: 'Cỡ', figures: [1, 2], total: 3 }],
      totalled: false,
    });
  });

  it('heads a value a cell names none of with a dash', () => {
    const made = table([cell({ size: 'M' }, 1), cell({ colour: 'black' }, 2)]);
    expect(made.columns).toEqual(['M', '–']);
    expect(made.rows.map((row) => row.name)).toEqual(['–', 'Đen']);
  });

  it('adds the rows up to the line’s quantity, with parts of a unit', () => {
    let seed = 7;
    const next = (bound: number) => (seed = (seed * 48271) % 2147483647) % bound;
    for (let round = 0; round < 50; round += 1) {
      const cells = ['S', 'M', 'L', 'XL'].flatMap((value) =>
        ['a', 'b', 'c'].map((colour) => cell({ size: value, colour }, (next(5000) + 1) / 1000)),
      );
      const line = cells.reduce((sum, { quantity }) => addQuantities(sum, quantity), 0);
      const rows = table(cells).rows;
      expect(rows.reduce((sum, { total }) => addQuantities(sum, total), 0)).toBe(line);
      for (const { figures, total } of rows) {
        expect(figures.reduce<number>((sum, figure) => addQuantities(sum, figure ?? 0), 0)).toBe(
          total,
        );
      }
    }
  });
});

describe('a line’s table where goods were counted short', () => {
  const ordered: PickCell[] = [
    { of: { size: 'M', colour: 'black' }, quantity: 5 },
    { of: { size: 'L', colour: 'black' }, quantity: 10 },
    { of: { size: 'L', colour: 'white' }, quantity: 5 },
  ];
  const words = { vi: 'Cỡ', en: 'Size' };
  const both = [
    { key: 'size', label: words },
    { key: 'colour', label: words },
  ];

  it('says what is there, none of it as 0, and what is missing of each row that is short', () => {
    const { rows } = picksTable(
      { fields: both, cells: ordered },
      'en',
      [],
      [
        { of: { size: 'L', colour: 'black' }, quantity: 8 },
        { of: { size: 'M', colour: 'black' }, quantity: 5 },
        { of: { size: 'L', colour: 'white' }, quantity: 2 },
      ],
    );
    expect(rows).toEqual([
      { name: 'black', figures: [0, 2], total: 2, short: [5, 8] },
      { name: 'white', figures: [undefined, 3], total: 3, short: [undefined, 2] },
    ]);
  });

  it('says the same of one field alone', () => {
    const one: PickCell[] = [
      { of: { size: 'M' }, quantity: 5 },
      { of: { size: 'L' }, quantity: 5 },
    ];
    const { rows } = picksTable(
      { fields: [both[0]], cells: one },
      'en',
      [],
      [{ of: { size: 'L' }, quantity: 1 }],
    );
    expect(rows[0]).toMatchObject({ figures: [5, 4], total: 9, short: [undefined, 1] });
  });
});
