import type { PicksTable as Table } from '@credo/shared';
import { screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { DICTIONARIES } from '../../i18n';
import { PicksTable } from './PicksTable';

/** The width the table's place is measured at, 0 being not yet measured, as jsdom leaves it. The part measures its
 * place and then the press, so every other measure is the press's. */
const measured = vi.hoisted(() => ({ width: 0, press: 0, calls: 0 }));
vi.mock('@mantine/hooks', async (original) => ({
  ...(await original<typeof import('@mantine/hooks')>()),
  useElementSize: () => ({
    ref: () => {},
    width: measured.calls++ % 2 === 0 ? measured.width : measured.press,
    height: 0,
  }),
}));

afterEach(() => {
  measured.width = 0;
  measured.press = 0;
  measured.calls = 0;
});

const words = DICTIONARIES.vi;

const tableOf = (columns: string[], figure = 10): Table => ({
  columns,
  rows: [
    { name: 'Đen', figures: columns.map(() => figure), total: figure * columns.length },
    {
      name: 'Trắng',
      figures: columns.map((_, at) => (at === 0 ? figure : undefined)),
      total: figure,
    },
  ],
  totalled: columns.length > 1,
});

const FIVE = ['S', 'M', 'L', 'XL', '2XL'];
const SIX = [...FIVE, '3XL'];

describe('a line’s picks as a table', () => {
  it('says each figure under its column and beside its row, nothing where there is none, and the rows’ totals', () => {
    draw(<PicksTable table={tableOf(['M', 'L'])} />, 'vi');
    const table = within(screen.getByRole('table'));
    expect(table.getAllByRole('columnheader').map((head) => head.textContent)).toEqual([
      'M',
      'L',
      words.orders.pickTotal,
    ]);
    expect(table.getAllByRole('rowheader').map((head) => head.textContent)).toEqual([
      'Đen',
      'Trắng',
    ]);
    expect(table.getAllByRole('cell').map((cell) => cell.textContent)).toEqual([
      '',
      '10',
      '10',
      '20',
      '10',
      '',
      '10',
    ]);
  });

  it('draws no total’s column where no total is said', () => {
    draw(<PicksTable table={tableOf(['FreeSize'])} />, 'vi');
    expect(screen.queryByText(words.orders.pickTotal)).toBeNull();
  });

  it.each([
    ['five sizes on a phone’s page', 358, 0, FIVE, 10, true],
    ['six sizes, which pass the place', 358, 0, SIX, 10, false],
    ['five sizes of a thousand, which pass it too', 300, 0, FIVE, 1000, false],
    ['four sizes on the page', 358, 44, ['S', 'M', 'L', 'XL'], 10, true],
    ['four sizes at the largest text', 358, 58, ['S', 'M', 'L', 'XL'], 10, false],
    ['more than five, before the place is measured', 0, 0, SIX, 10, false],
  ])('%s', (_name, width, press, columns, figure, fits) => {
    measured.width = width;
    measured.press = press;
    draw(<PicksTable table={tableOf(columns, figure)} />, 'vi');
    expect(screen.queryByRole('table') !== null).toBe(fits);
  });

  it('reads as text where it does not fit, a row a line, a value and its figure together, the total at its end', () => {
    measured.width = 100;
    draw(<PicksTable table={tableOf(['M', 'L'])} />, 'vi');
    const line = screen.getByText('Trắng: M\u00a010', { normalizer: (text) => text });
    expect(line.parentElement!.textContent).toBe('Trắng: M\u00a01010');
  });

  it('says no total as text either, where one column does not fit', () => {
    measured.width = 50;
    draw(<PicksTable table={tableOf(['Xanh dương đậm phối trắng'])} />, 'vi');
    expect(screen.queryByRole('table')).toBeNull();
    const line = screen.getByText('Đen: Xanh dương đậm phối trắng\u00a010', {
      normalizer: (text) => text,
    });
    expect(line.parentElement!.textContent).not.toContain('1010');
  });

  it('keeps the table on the paper up to the columns its width holds, then reads as text', () => {
    measured.width = 100;
    const eight = [...SIX, '4XL', '5XL'];
    const drawn = draw(<PicksTable table={tableOf(eight)} language="vi" paper />, 'en');
    expect(screen.getByRole('columnheader', { name: words.orders.pickTotal })).toBeTruthy();
    drawn.unmount();

    draw(<PicksTable table={tableOf([...eight, '6XL'])} language="vi" paper />, 'en');
    expect(screen.queryByRole('table')).toBeNull();
  });
});

describe('a line’s picks counted short', () => {
  const short: Table = {
    ...tableOf(['M', 'L']),
    rows: [{ name: 'Đen', figures: [10, 2], total: 12, short: [undefined, 8] }],
  };
  // the matcher reads a value and its figure's fixed space as a space
  const said = words.orders.shortCells.replace('{{cells}}', 'L 8');

  it('marks what is there where it is short and says what is missing under the row', () => {
    draw(<PicksTable table={short} />, 'vi');
    expect(screen.getByText(said)).toBeTruthy();
    expect([...document.querySelectorAll('td[data-short]')].map((one) => one.textContent)).toEqual([
      '2',
    ]);
  });

  it('spans a table of one column with no total', () => {
    const one: Table = {
      ...tableOf(['M']),
      rows: [{ name: 'Đen', figures: [2], total: 2, short: [8] }],
    };
    draw(<PicksTable table={one} />, 'vi');
    expect(
      screen.getByText(words.orders.shortCells.replace('{{cells}}', 'M 8')).getAttribute('colspan'),
    ).toBe('2');
  });

  it('says it in the text where the table does not fit', () => {
    measured.width = 50;
    draw(<PicksTable table={short} />, 'vi');
    expect(screen.getByText(new RegExp(said, 'u'))).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('says nothing of it for a line that is not short', () => {
    draw(<PicksTable table={tableOf(['M', 'L'])} />, 'vi');
    expect(document.querySelector('[data-short]')).toBeNull();
    expect(screen.queryByText(/Thiếu/u)).toBeNull();
  });
});
