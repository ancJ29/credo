import type { CustomField, Picks } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { figuresOf, namedIn, pickGrid, readGrid, rewritten, textsIn, textsOf } from './pickGrid';

const option = (value: string, vi: string) => ({ value, label: { vi, en: `${vi}!` } });
const SIZE: CustomField = {
  key: 'f1',
  label: { vi: 'Size', en: 'Size' },
  kind: 'choices',
  options: [option('s', 'S'), option('m', 'M'), option('l', 'L')],
  inList: false,
  pickedOnOrder: true,
};
const COLOUR: CustomField = {
  key: 'f2',
  label: { vi: 'Màu', en: 'Colour' },
  kind: 'words',
  options: [],
  inList: false,
  pickedOnOrder: true,
};
const FIELDS = [SIZE, COLOUR];
const BOTH = { f1: ['l', 's'], f2: ['Đen', 'Trắng'] };

const names = (grid: ReturnType<typeof pickGrid>) =>
  grid?.blocks.map((block) => [block.name, block.boxes.map((box) => box.name)]);

describe('the grid of a line', () => {
  it('makes a block of each value of the last field, a box of each of the other, choices in the setting’s order', () => {
    const grid = pickGrid(BOTH, FIELDS, 'vi');
    expect(names(grid)).toEqual([
      ['Đen', ['S', 'L']],
      ['Trắng', ['S', 'L']],
    ]);
    expect(grid?.names).toEqual(['size', 'màu']);
    expect(grid?.fixed).toEqual({});
  });

  it('takes a field with one value without asking, and leaves out a field with none', () => {
    const one = pickGrid({ f1: ['s'], f2: ['Đen', 'Trắng'] }, FIELDS, 'vi');
    expect(names(one)).toEqual([['Màu', ['Đen', 'Trắng']]]);
    expect(one?.fixed).toEqual({ f1: 's' });
    expect(readGrid(one!, { [one!.blocks[0].boxes[1].id]: '3' }, 'vi').cells).toEqual([
      { of: { f1: 's', f2: 'Trắng' }, quantity: 3 },
    ]);
    const none = pickGrid({ f1: ['s', 'm'] }, FIELDS, 'vi');
    expect(names(none)).toEqual([['Size', ['S', 'M']]]);
    expect(none?.fixed).toEqual({});
  });

  it('is none where nothing is to choose, where no field is ticked, and for words that are no list', () => {
    expect(pickGrid({ f1: ['s'], f2: ['Đen'] }, FIELDS, 'vi')).toBeNull();
    expect(pickGrid({}, FIELDS, 'vi')).toBeNull();
    expect(pickGrid({ f2: 'Đen, Trắng' }, FIELDS, 'vi')).toBeNull();
    expect(pickGrid(BOTH, [{ ...SIZE, pickedOnOrder: undefined }], 'vi')).toBeNull();
  });

  const HELD: Picks = {
    fields: [
      { key: 'f1', label: { vi: 'Cỡ', en: 'Size' }, names: { m: { vi: 'Vừa', en: 'M' } } },
      { key: 'f2', label: { vi: 'Màu', en: 'Colour' } },
    ],
    cells: [{ of: { f1: 'm', f2: 'Xám' }, quantity: 2 }],
  };

  it('keeps a value the line holds that the product lost, with its words, though the field is unticked since', () => {
    const grid = pickGrid(BOTH, [], 'vi', HELD, HELD.cells);
    expect(names(grid)).toEqual([
      ['Đen', ['l', 's', 'Vừa']],
      ['Trắng', ['l', 's', 'Vừa']],
      ['Xám', ['l', 's', 'Vừa']],
    ]);
    expect(grid?.names).toEqual(['cỡ', 'màu']);
    const texts = textsOf(grid!, HELD.cells, 'vi');
    expect(readGrid(grid!, texts, 'vi')).toMatchObject({ cells: HELD.cells, sum: 2, ready: true });
  });

  it('puts a value a choice’s options lost after them, and a field gone from the settings by its key', () => {
    const grid = pickGrid({ f1: ['xl', 'l', 's'], f2: ['Đen'] }, FIELDS, 'vi');
    expect(grid?.blocks[0]?.boxes.map((box) => box.name)).toEqual(['S', 'L', 'xl']);
    const cells = [{ of: { gone: 'x' }, quantity: 1 }];
    const lost = pickGrid({ gone: ['x', 'y'] }, [], 'vi', { fields: [], cells }, cells);
    expect(lost).toBeNull();
    const kept = pickGrid(
      { gone: ['x', 'y'] },
      [],
      'vi',
      { fields: [{ key: 'gone', label: { vi: 'Cũ', en: 'Old' } }], cells },
      cells,
    );
    expect(names(kept)).toEqual([['Cũ', ['x', 'y']]]);
  });

  it('heads a block “–” for cells that name no value of its field, and keeps a picked line open to change', () => {
    const cells = [{ of: { f1: 's' }, quantity: 1 }];
    const grid = pickGrid({ f1: ['s', 'm'], f2: ['Đen', 'Trắng'] }, FIELDS, 'vi', undefined, cells);
    expect(grid?.blocks.map((block) => block.name)).toEqual(['Đen', 'Trắng', '–']);
    expect(readGrid(grid!, textsOf(grid!, cells, 'vi'), 'vi').cells).toEqual(cells);
    const lost = pickGrid({ f1: ['s'] }, FIELDS, 'vi', undefined, cells);
    expect(names(lost)).toEqual([['Size', ['S']]]);
    // a box's side too
    const other = [{ of: { f2: 'Đen' }, quantity: 4 }];
    const boxless = pickGrid(
      { f1: ['s', 'm'], f2: ['Đen', 'Trắng'] },
      FIELDS,
      'vi',
      undefined,
      other,
    );
    expect(boxless?.blocks[0]?.boxes.map((box) => box.name)).toEqual(['S', 'M', '–']);
  });

  it('opens a saved line whose cells name one field alone', () => {
    const cells = [{ of: { f1: 'm' }, quantity: 1 }];
    const grid = pickGrid(BOTH, FIELDS, 'vi', { fields: HELD.fields, cells }, cells);
    expect(grid?.blocks.map((block) => block.name)).toEqual(['Đen', 'Trắng', '–']);
  });

  it('keeps a line that holds other fields than the ticked ones to its own two', () => {
    const third = { ...COLOUR, key: 'f3' };
    const grid = pickGrid({ ...BOTH, f3: ['a', 'b'] }, [third, SIZE], 'vi', HELD, HELD.cells);
    expect(grid?.keys).toEqual(['f1', 'f2']);
  });

  it('reads the texts: sums in thousandths, says the wrong box, waits with nothing, too many or too much', () => {
    const grid = pickGrid(BOTH, FIELDS, 'vi')!;
    const [a, b] = grid.blocks[0].boxes;
    expect(readGrid(grid, {}, 'vi')).toMatchObject({ cells: [], sum: 0, ready: false });
    expect(readGrid(grid, { [a.id]: '0,1', [b.id]: '0,2' }, 'vi')).toMatchObject({
      sum: 0.3,
      ready: true,
    });
    // a 0 is a box left empty
    expect(readGrid(grid, { [a.id]: '0', [b.id]: '2' }, 'vi')).toMatchObject({
      bad: [],
      cells: [{ quantity: 2 }],
      ready: true,
    });
    expect(readGrid(grid, { [a.id]: '100000', [b.id]: '1' }, 'vi')).toMatchObject({
      tooMuch: true,
      ready: false,
    });
    const many = Array.from({ length: 101 }, (_, at) => `v${at}`);
    const wide = pickGrid({ f2: many }, FIELDS, 'vi')!;
    const all = Object.fromEntries(wide.blocks[0].boxes.map((box) => [box.id, '1']));
    expect(readGrid(wide, all, 'vi')).toMatchObject({ tooMany: true, ready: false });
  });

  it('writes kept texts the way the language shown writes them', () => {
    expect(rewritten({ a: '2,5', b: 'x', c: '' }, 'vi', 'en')).toEqual({
      a: '2.5',
      b: 'x',
      c: '',
    });
  });
});

describe('the grid of a give', () => {
  const picks: Picks = {
    fields: [
      { key: 'f1', label: { vi: 'Size', en: 'Size' } },
      { key: 'f2', label: { vi: 'Màu', en: 'Colour' } },
    ],
    cells: [
      { of: { f1: 'm', f2: 'Đen' }, quantity: 4 },
      { of: { f1: 'l', f2: 'Đen' }, quantity: 6 },
    ],
  };
  const grid = pickGrid({}, FIELDS, 'vi', picks, picks.cells, true)!;
  const most = figuresOf(grid, picks.cells);
  const [medium, large] = grid.blocks[0].boxes.map((box) => box.id);

  it('asks every field, a colour with one value too, and nothing the line does not hold', () => {
    expect(names(grid)).toEqual([['Đen', ['m', 'l']]]);
  });

  it('reads a 0 as a size left for later', () => {
    expect(readGrid(grid, { [medium]: '0', [large]: '2' }, 'vi', most)).toMatchObject({
      bad: [],
      over: [],
      sum: 2,
      ready: true,
    });
  });

  it('refuses more than is left in a box, and takes every box empty', () => {
    expect(readGrid(grid, { [medium]: '5', [large]: '6' }, 'vi', most)).toMatchObject({
      over: [medium],
      ready: false,
    });
    expect(readGrid(grid, { [medium]: '4' }, 'vi', most)).toMatchObject({ over: [], ready: true });
    expect(readGrid(grid, {}, 'vi', most)).toMatchObject({ cells: [], ready: true });
    expect(readGrid(grid, {}, 'vi').ready).toBe(false);
  });
});

describe('an order’s table, with values typed for the order alone', () => {
  it('takes them after the product’s own, asking every field that has a value', () => {
    const grid = pickGrid({ f1: ['s'], f2: ['Đen'] }, FIELDS, 'vi', undefined, [], true, {
      f2: ['Xám'],
    })!;
    expect(names(grid)).toEqual([
      ['Đen', ['S']],
      ['Xám', ['S']],
    ]);
  });

  it('puts the texts of a window’s boxes on the table’s that name the same values', () => {
    const asked = pickGrid({ f1: ['s'], f2: ['Đen', 'Trắng'] }, FIELDS, 'vi')!;
    const table = pickGrid({ f1: ['s'], f2: ['Đen', 'Trắng'] }, FIELDS, 'vi', undefined, [], true)!;
    const white = asked.blocks[0].boxes[1].id;
    expect(textsIn(asked, table, { [white]: '3', gone: '1' })).toEqual({
      [table.blocks[1].boxes[0].id]: '3',
    });
    // a box the table has none for is left
    expect(textsIn(table, asked, { [table.blocks[0].boxes[0].id]: '' })).toEqual({});
    const smaller = pickGrid({ f1: ['s'], f2: ['Đen', 'Xám'] }, FIELDS, 'vi')!;
    expect(textsIn(asked, smaller, { [white]: '3' })).toEqual({});
  });

  it('reads the values the typed boxes name, by field, of this shape alone', () => {
    const texts = { '["s","Xám"]': 'x', '["m",null]': '2', '["Đỏ"]': '1', '["l","Đen"]': '' };
    expect(namedIn(['f1', 'f2'], texts)).toEqual({ f1: ['s', 'm'], f2: ['Xám'] });
  });
});
