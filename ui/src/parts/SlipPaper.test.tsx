import { DEMO_DELIVERIES, DEMO_TODAY } from '@credo/shared/demo';
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { slipOf } from '../slip';
import { LinesTable } from './OrderParts';
import { SlipPaper } from './SlipPaper';

const words = DICTIONARIES.vi;
const note = DEMO_DELIVERIES.find((one) => one.day === DEMO_TODAY && one.state === 'waiting')!;
const paper = (prices: boolean) =>
  draw(
    <SlipPaper
      shop={{ name: 'Shop', logo: null, address: undefined, phone: undefined, language: 'vi' }}
      slips={[
        slipOf(note, {
          fields: { order: [], note: [] },
          codeOf: (line) => line.code,
          language: 'vi',
          prices,
          collects: true,
        }),
      ]}
    />,
  );
const number = (value: number) => new Intl.NumberFormat('vi').format(value);

describe('the paper slip', () => {
  it('writes each line’s price and amount only for who sees prices, the money to collect and both places to sign for all', () => {
    const priced = paper(true);
    expect(screen.getByRole('columnheader', { name: words.slip.price })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: words.slip.amount })).toBeTruthy();
    expect(screen.getAllByText(number(note.lines[0].amount!))).toHaveLength(1);
    priced.unmount();

    paper(false);
    expect(screen.queryByRole('columnheader', { name: words.slip.price })).toBeNull();
    expect(screen.queryByRole('columnheader', { name: words.slip.amount })).toBeNull();
    expect(screen.queryByText(number(note.lines[0].amount!))).toBeNull();
    expect(screen.getByText(new RegExp(`^${words.orders.collectTotal}: `))).toBeTruthy();
    expect(screen.getByText(words.slip.giver)).toBeTruthy();
    expect(screen.getByText(words.slip.receiver)).toBeTruthy();
  });

  it('says a picked line’s figures as the note on the screen does, cell by cell, in a row of its own', () => {
    const picks = {
      fields: [
        { key: 'size', label: { vi: 'Cỡ', en: 'Size' } },
        { key: 'colour', label: { vi: 'Màu', en: 'Colour' } },
      ],
      cells: [
        { of: { size: 'M', colour: 'Đen' }, quantity: 2.5 },
        { of: { size: 'XL', colour: 'Đen' }, quantity: 3 },
        { of: { size: 'L', colour: 'Trắng' }, quantity: 1000 },
        { of: { size: 'XL', colour: 'Trắng' }, quantity: 4 },
      ],
    };
    const lines = [{ ...note.lines[0], quantity: 1009.5, picks }];
    const cells = (container: HTMLElement) =>
      [...container.querySelector('[data-picks-table]')!.querySelectorAll('tr')].map((row) =>
        [...row.children].map((cell) => cell.textContent),
      );
    const drawn = draw(
      <SlipPaper
        shop={{ name: 'Shop', logo: null, address: undefined, phone: undefined, language: 'vi' }}
        slips={[
          slipOf(
            { ...note, lines },
            {
              fields: { order: [], note: [] },
              codeOf: (line) => line.code,
              language: 'vi',
              prices: false,
              collects: false,
            },
          ),
        ]}
      />,
      'vi',
    );
    const paperCells = cells(drawn.container);
    // the table's row stands right after its line's, across every column but "#"
    const under = drawn.container.querySelector('[data-picks-table]')!.closest('td')!;
    expect(under.colSpan).toBe(2);
    expect(under.parentElement!.previousElementSibling!.textContent).toContain(lines[0].name);
    drawn.unmount();

    const read = draw(<LinesTable lines={lines} total={undefined} rows />, 'vi');
    expect(paperCells).toEqual([
      ['', 'M', 'L', 'XL', words.orders.pickTotal],
      ['Đen', '2,5', '', '3', '5,5'],
      ['Trắng', '', '1.000', '4', '1.004'],
    ]);
    expect(cells(read.container)).toEqual(paperCells);
  });

  it('heads it with the shop as far as it is set, names the picks, and drops a logo that fails', () => {
    const slip = slipOf(note, {
      fields: { order: [], note: [] },
      codeOf: (line) => line.code,
      language: 'vi',
      prices: true,
      collects: true,
    });
    const drawn = draw(
      <SlipPaper
        shop={{
          name: 'Shop',
          logo: 'data:,',
          address: '1 Lê Lợi',
          phone: '0907500001',
          language: 'vi',
        }}
        slips={[
          {
            ...slip,
            total: 5000,
            collect: 0,
            lines: [
              {
                ...slip.lines[0],
                picks: {
                  columns: ['đỏ'],
                  rows: [{ name: 'Màu', figures: [4], total: 4 }],
                  totalled: false,
                },
              },
            ],
          },
        ]}
      />,
    );

    expect(screen.getByText('1 Lê Lợi')).toBeTruthy();
    expect(screen.getByRole('rowheader', { name: 'Màu' })).toBeTruthy();
    expect(
      screen.getByText(`${words.orders.collectTotal}: ${words.myDeliveries.noCollect}`),
    ).toBeTruthy();
    expect(screen.getByText(words.orders.money.replace('{{amount}}', number(5000)))).toBeTruthy();
    fireEvent.error(drawn.container.querySelector('img')!);
    expect(drawn.container.querySelector('img')).toBeNull();
    expect(screen.getByText('Shop')).toBeTruthy();
  });

  it('writes the company’s own fields under who it goes to, and leaves empty a price a line lacks', () => {
    const slip = slipOf(note, {
      fields: { order: [], note: [] },
      codeOf: (line) => line.code,
      language: 'vi',
      prices: true,
      collects: false,
    });
    const [{ price: _price, amount: _amount, ...line }] = slip.lines;
    draw(
      <SlipPaper
        shop={{ name: 'Shop', logo: null, address: undefined, phone: undefined, language: 'vi' }}
        slips={[{ ...slip, fields: [{ key: 'f', label: 'Cổng', value: 'B2' }], lines: [line] }]}
      />,
    );

    expect(screen.getByText('Cổng: B2')).toBeTruthy();
    const cells = screen.getAllByRole('cell').map((cell) => cell.textContent);
    expect(cells.slice(-2)).toEqual(['', '']);
  });

  it('writes a note with no lines as the customer’s words over empty rows, with no total', () => {
    const bare = { ...note, lines: [], total: undefined, collect: undefined };
    for (const [message, rows] of [
      [{ text: 'mười áo' }, 6],
      [undefined, 8],
    ] as const) {
      const slip = slipOf(
        { ...bare, ...(message && { message }) },
        {
          fields: { order: [], note: [] },
          codeOf: (line) => line.code,
          language: 'vi',
          prices: true,
          collects: true,
        },
      );
      const drawn = draw(
        <SlipPaper
          shop={{ name: 'Shop', logo: null, address: undefined, phone: undefined, language: 'vi' }}
          slips={[slip]}
        />,
      );
      // the head's row and the empty ones
      expect(drawn.container.querySelectorAll('tr')).toHaveLength(rows + 1);
      expect(drawn.container.textContent).not.toContain(words.slip.total);
      expect(screen.queryByText('mười áo') === null).toBe(message === undefined);
      drawn.unmount();
    }
  });
});
