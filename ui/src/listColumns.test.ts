import { describe, expect, it } from 'vitest';
import {
  choiceAfter,
  choiceDiffers,
  drawnColumns,
  type ListColumn,
  sizedColumns,
  ticksOf,
} from './listColumns';

type Row = { name: string };
const column = (key: string, group: string, byDefault: boolean): ListColumn<Row> => ({
  key,
  label: key.toUpperCase(),
  group,
  byDefault,
  width: 100,
  fit: 140,
  words: () => [],
  cell: ({ name }) => name,
});
const columns = [column('a', 'one', true), column('b', 'one', false), column('c', 'two', false)];
const keys = (list: readonly { key: string }[]) => list.map(({ key }) => key);

describe('a list’s columns as data', () => {
  it('with no word from the person the default columns are drawn, in the declared order', () => {
    expect(keys(drawnColumns(columns, {}, []))).toEqual(['a']);
  });

  it('a word from the person wins over the default, either way, and a word for a column not offered does nothing', () => {
    expect(keys(drawnColumns(columns, { a: false, c: true }, []))).toEqual(['c']);
    expect(keys(drawnColumns(columns, { b: true, gone: true }, []))).toEqual(['a', 'b']);
  });

  it('a column a filter or a sort holds is drawn whatever the person chose', () => {
    expect(keys(drawnColumns(columns, { a: false }, ['a', 'c']))).toEqual(['a', 'c']);
    expect(keys(drawnColumns(columns, {}, ['gone']))).toEqual(['a']);
  });

  it('a tick keeps only what differs from the default, and the other words stay', () => {
    expect(choiceAfter({}, columns[1], true)).toEqual({ b: true });
    expect(choiceAfter({ b: true }, columns[1], false)).toEqual({});
    expect(choiceAfter({}, columns[0], false)).toEqual({ a: false });
    expect(choiceAfter({ a: false }, columns[0], true)).toEqual({});
    expect(choiceAfter({ gone: true }, columns[1], true)).toEqual({ gone: true, b: true });
  });

  it('the choice differs while a column on offer is not at its default, and a word for a column not offered does not count', () => {
    expect(choiceDiffers(columns, {})).toBe(false);
    expect(choiceDiffers(columns, { b: true })).toBe(true);
    expect(choiceDiffers(columns, { a: false })).toBe(true);
    expect(choiceDiffers(columns, { gone: true })).toBe(false);
    expect(choiceDiffers(columns, { a: true, b: false })).toBe(false);
  });

  it('the ticks come under the groups in the order given, a group with no column on offer is left out, and each tick says whether its column is drawn', () => {
    const groups = [
      { key: 'three', label: 'Three' },
      { key: 'two', label: 'Two' },
      { key: 'one', label: 'One' },
    ];
    expect(ticksOf(columns, groups, [columns[0], columns[2]])).toEqual([
      { key: 'two', label: 'Two', items: [{ key: 'c', label: 'C', ticked: true }] },
      {
        key: 'one',
        label: 'One',
        items: [
          { key: 'a', label: 'A', ticked: true },
          { key: 'b', label: 'B', ticked: false },
        ],
      },
    ]);
  });

  it('with only the default columns drawn each is as declared, and with one beyond it every column starts at what it needs and is firm', () => {
    const mixed: ListColumn<Row>[] = [
      { ...column('a', 'one', true), least: 80, give: true, whole: true, fit: 110 },
      { ...column('b', 'one', true), oneLine: true, fit: 90 },
      { ...column('c', 'two', false), give: true, fit: 140 },
    ];
    expect(sizedColumns(mixed.slice(0, 2))).toEqual([
      { key: 'a', label: 'A', width: 100, least: 80, give: true, oneLine: undefined, whole: true },
      { key: 'b', label: 'B', width: 100, least: undefined, give: undefined, oneLine: true },
    ]);
    expect(sizedColumns(mixed)).toEqual([
      // a fixed form is whole on one line, never cut
      { key: 'a', label: 'A', width: 110, least: 80, give: undefined, oneLine: true, firm: true },
      {
        key: 'b',
        label: 'B',
        width: 90,
        least: undefined,
        give: undefined,
        oneLine: true,
        firm: true,
      },
      // a text may still be cut
      {
        key: 'c',
        label: 'C',
        width: 140,
        least: undefined,
        give: true,
        oneLine: undefined,
        firm: true,
      },
    ]);
  });

  it('a number’s column stays at the right and a column with no start width has none until more is shown', () => {
    const open: ListColumn<Row> = { ...column('p', 'one', true), width: undefined, number: true };
    expect(sizedColumns([open])[0]).toMatchObject({ width: undefined, number: true });
    expect(sizedColumns([open, column('q', 'two', false)])[0]).toMatchObject({
      width: 140,
      number: true,
      firm: true,
    });
  });
});
