import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { atWidth } from '../../../tests/width';
import { RecordLines } from './RecordLines';

const headings = {
  product: 'Product',
  unit: 'Unit',
  price: 'Price',
  quantity: 'Quantity',
  amount: 'Amount',
};
const LONG = 'Jasmine tea, the long leaf kind, in the blue tin of a very long and careful name';
const lines = [
  {
    key: 'a',
    name: 'Sticky rice',
    unit: 'box',
    price: '40,000',
    quantity: '12',
    amount: '480,000',
    each: '12 box × 40,000 VND',
    sum: '480,000 VND',
  },
  {
    key: 'b',
    name: LONG,
    unit: 'tin',
    price: '65,000',
    quantity: '3',
    amount: '195,000',
    each: '3 tin × 65,000 VND',
    sum: '195,000 VND',
  },
];
const total = { label: 'Total', amount: '675,000 VND' };

/** The phone's rows, the total's the last. */
const rowsShown = () =>
  [
    ...screen.getByText(lines[0].name).closest('p')!.parentElement!.parentElement!.parentElement!
      .children,
  ] as HTMLElement[];

const user = userEvent.setup({ delay: null });
const NOTE = 'Price updated to 410,000.';
const edited = (onPress: () => void) =>
  lines.map((line) => ({
    ...line,
    ...(line.key === 'a' ? { note: NOTE } : {}),
    act: { words: 'Remove', label: `Remove ${line.name}`, onPress },
  }));

describe('RecordLines with no price', () => {
  const counted = lines.map((line) => ({
    ...line,
    each: `${line.quantity} ${line.unit}`,
    sum: '',
  }));
  const rowOf = (name: string) => screen.getByText(name).closest('[role="listitem"]')!;

  it('says the quantity once, at the row’s end, with nothing under the name', () => {
    atWidth('phone');
    draw(<RecordLines headings={headings} lines={counted} total={total} totalShown={false} />);

    expect(screen.getByText('12 box').parentElement).toBe(rowOf('Sticky rice'));
    expect(rowOf('Sticky rice').textContent).toBe('Sticky rice12 box');
  });

  it('keeps the grey line and the sum where the row holds a price', () => {
    atWidth('phone');
    draw(<RecordLines headings={headings} lines={[lines[0], counted[1]]} total={total} />);

    expect(rowOf('Sticky rice').textContent).toBe('Sticky rice12 box × 40,000 VND480,000 VND');
    expect(rowOf(LONG).textContent).toBe(`${LONG}3 tin`);
    expect(screen.getByText('3 tin').parentElement).toBe(rowOf(LONG));
  });

  it('keeps the quantity under the name where the row has an act at its end', () => {
    atWidth('phone');
    const acted = counted.map((line) => ({
      ...line,
      act: { words: 'Remove', label: `Remove ${line.name}`, onPress: () => {} },
    }));
    draw(
      <RecordLines
        headings={headings}
        lines={acted}
        total={total}
        prices={false}
        totalShown={false}
      />,
    );

    expect(screen.getByText('12 box').parentElement).not.toBe(rowOf('Sticky rice'));
  });
});

describe('RecordLines', () => {
  it('on a phone draws the lines as rows in order, the name over its grey line, the total last, and no table', () => {
    atWidth('phone');
    draw(<RecordLines headings={headings} lines={lines} total={total} />);

    expect(screen.queryByRole('table')).toBeNull();
    const rows = rowsShown();
    expect(rows).toHaveLength(3);
    expect(within(rows[0]).getByText('Sticky rice')).toBeDefined();
    expect(within(rows[0]).getByText('12 box × 40,000 VND')).toBeDefined();
    expect(within(rows[0]).getByText('480,000 VND')).toBeDefined();
    expect(rows[2].textContent).toBe('Total675,000 VND');
    expect(within(rows[2]).getByText('Total').getAttribute('style')).toContain('font-weight');
  });

  it('on a phone gives the name’s element no truncate, no line clamp and no ellipsis (the look is the pins’ and the walk’s)', () => {
    atWidth('phone');
    draw(<RecordLines headings={headings} lines={lines} total={total} />);

    const row = rowsShown()[1];
    for (
      let el: Element | null = screen.getByText(LONG);
      el && el !== row.parentElement;
      el = el.parentElement
    ) {
      const read = `${el.getAttribute('class') ?? ''} ${el.getAttribute('style') ?? ''}`;
      expect(read).not.toMatch(/truncate|clamp|ellipsis|nowrap/i);
    }
  });

  it('with `rows` draws the phone’s ruled list from 768 too, the total last, and no table', () => {
    atWidth('wide');
    draw(<RecordLines headings={headings} lines={lines} total={total} rows />);

    expect(screen.queryByRole('table')).toBeNull();
    const rows = rowsShown();
    expect(rows).toHaveLength(3);
    expect(within(rows[0]).getByText('12 box × 40,000 VND')).toBeDefined();
    expect(rows[2].textContent).toBe('Total675,000 VND');
  });

  it('from 768 draws the table under its headings with the total line last', () => {
    atWidth('wide');
    draw(<RecordLines headings={headings} lines={lines} total={total} />);

    const table = screen.getByRole('table');
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((head) => head.textContent),
    ).toEqual(['Product', 'Unit', 'Price', 'Quantity', 'Amount']);
    const rows = within(table).getAllByRole('row');
    expect(rows).toHaveLength(4);
    expect(rows[1].textContent).toContain('Sticky rice');
    expect(rows[3].textContent).toBe('Total675,000 VND');
    expect(screen.queryByText('12 box × 40,000 VND')).toBeNull();
  });

  it('on a phone says a line’s note under its grey line in the warning tone and puts its act under the amount, a press calling it', async () => {
    atWidth('phone');
    const pressed = vi.fn();
    draw(<RecordLines headings={headings} lines={edited(pressed)} total={total} />);

    const rows = rowsShown();
    expect(within(rows[0]).getByText(NOTE).getAttribute('style') ?? '').toContain('warning-text');
    expect(within(rows[1]).queryByText(NOTE)).toBeNull();
    // the act is last in its row's end, under the amount
    const end = within(rows[0]).getByText('480,000 VND').parentElement!;
    expect(end).not.toBe(rows[0]);
    expect(end.lastElementChild!.textContent).toBe('Remove');
    expect(within(rows[2]).queryByRole('button')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Remove Sticky rice' }));
    expect(pressed).toHaveBeenCalledOnce();
  });

  it('from 768 says the note under the price and puts the act in a last column with no heading, the total row keeping it empty', async () => {
    atWidth('wide');
    const pressed = vi.fn();
    draw(<RecordLines headings={headings} lines={edited(pressed)} total={total} />);

    const table = screen.getByRole('table');
    const heads = within(table).getAllByRole('columnheader');
    expect(heads.map((head) => head.textContent)).toEqual([
      'Product',
      'Unit',
      'Price',
      'Quantity',
      'Amount',
      '',
    ]);
    const rows = within(table).getAllByRole('row');
    expect([...rows[1].querySelectorAll('td')].map((cell) => cell.textContent)).toEqual([
      'Sticky rice',
      'box',
      `40,000${NOTE}`,
      '12',
      '480,000',
      'Remove',
    ]);
    expect(rows[2].querySelectorAll('td')[2].textContent).toBe('65,000');
    expect([...rows[3].querySelectorAll('td')].map((cell) => cell.textContent)).toEqual([
      '',
      '',
      '',
      'Total',
      '675,000 VND',
      '',
    ]);

    await user.click(screen.getByRole('button', { name: 'Remove Sticky rice' }));
    expect(pressed).toHaveBeenCalledOnce();
  });

  it('keeps the lines of a note of two lines, one of a single line drawn as ever', () => {
    atWidth('wide');
    const noted = [
      { ...lines[0], note: 'First line.\nSecond line.' },
      { ...lines[1], note: NOTE },
    ];
    draw(<RecordLines headings={headings} lines={noted} total={total} />);

    const style = (text: RegExp) => screen.getByText(text).getAttribute('style') ?? '';
    expect(style(/First line/)).toContain('white-space: pre-line');
    expect(style(/Price updated/)).not.toContain('pre-line');
  });

  it('from 768 draws no extra column for lines with no act', () => {
    atWidth('wide');
    draw(<RecordLines headings={headings} lines={lines} total={total} />);

    expect(within(screen.getByRole('table')).getAllByRole('columnheader')).toHaveLength(5);
  });

  it('draws a line that has no act of its own among lines that have one', () => {
    atWidth('wide');
    const mixed = [edited(() => undefined)[0], lines[1]];
    draw(<RecordLines headings={headings} lines={mixed} total={total} />);

    const rows = within(screen.getByRole('table')).getAllByRole('row');
    expect(rows[2].querySelectorAll('td')[5].textContent).toBe('');
  });

  it('from 768 with `prices` false draws no price or amount column, the total’s label in the column before its amount', () => {
    atWidth('wide');
    draw(<RecordLines headings={headings} lines={lines} total={total} prices={false} />);

    const table = screen.getByRole('table');
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((head) => head.textContent),
    ).toEqual(['Product', 'Unit', 'Quantity']);
    const rows = within(table).getAllByRole('row');
    expect([...rows[1].querySelectorAll('td')].map((cell) => cell.textContent)).toEqual([
      'Sticky rice',
      'box',
      '12',
    ]);
    expect([...rows[3].querySelectorAll('td')].map((cell) => cell.textContent)).toEqual([
      '',
      'Total',
      '675,000 VND',
    ]);
  });

  it('from 768 with `prices` false and an act keeps the act’s column and the total row’s empty cell', () => {
    atWidth('wide');
    draw(
      <RecordLines
        headings={headings}
        lines={edited(() => undefined)}
        total={total}
        prices={false}
      />,
    );

    const rows = within(screen.getByRole('table')).getAllByRole('row');
    expect([...rows[1].querySelectorAll('td')].map((cell) => cell.textContent)).toEqual([
      // with no price column the line's note stands under the name
      `Sticky rice${NOTE}`,
      'box',
      '12',
      'Remove',
    ]);
    expect([...rows[3].querySelectorAll('td')].map((cell) => cell.textContent)).toEqual([
      '',
      'Total',
      '675,000 VND',
      '',
    ]);
  });

  it('from 768 with `totalShown` false draws no total line', () => {
    atWidth('wide');
    draw(<RecordLines headings={headings} lines={lines} total={total} totalShown={false} />);

    const rows = within(screen.getByRole('table')).getAllByRole('row');
    expect(rows).toHaveLength(3);
    expect(screen.queryByText('Total')).toBeNull();
  });

  it('on a phone with `prices` false draws no sum at a row’s end and, with `totalShown` false, no total row', () => {
    atWidth('phone');
    draw(
      <RecordLines
        headings={headings}
        lines={lines}
        total={total}
        prices={false}
        totalShown={false}
      />,
    );

    const rows = rowsShown();
    expect(rows).toHaveLength(2);
    expect(screen.queryByText('480,000 VND')).toBeNull();
    expect(screen.queryByText('Total')).toBeNull();
    expect(within(rows[0]).getByText('12 box × 40,000 VND')).toBeDefined();
  });

  it.each([
    ['with prices', true, ['Product', 'Price', 'Quantity', 'Amount', ''], 'Total'],
    ['without prices', false, ['Product', 'Quantity', ''], 'Total'],
  ])(
    'with no unit column, %s: the unit with its figure, no least width, the total under its columns',
    (_, prices, headed, label) => {
      atWidth('rows');
      draw(
        <RecordLines
          headings={headings}
          lines={edited(() => {})}
          total={total}
          prices={prices}
          unitUnder
        />,
      );

      expect(screen.getAllByRole('columnheader').map((one) => one.textContent)).toEqual(headed);
      const [first, , foot] = screen.getAllByRole('row').slice(1);
      const drawn = within(first).getAllByRole('cell');
      expect(drawn[0].textContent).toBe(prices ? 'Sticky rice' : `Sticky rice${NOTE}`);
      expect(drawn[headed.indexOf('Quantity')].textContent).toBe('12 box');
      const cells = within(foot)
        .getAllByRole('cell')
        .map((one) => one.textContent);
      expect(cells).toHaveLength(headed.length);
      expect(cells.indexOf(label)).toBe(prices ? 2 : 0);
      expect(cells[cells.indexOf(label) + 1]).toBe(total.amount);
    },
  );
});

describe('RecordLines with a page for a name', () => {
  it.each(['wide', 'phone'] as const)(
    'at %s: the name is the link to it, and a line with none is words',
    (width) => {
      atWidth(width);
      draw(
        <RecordLines
          headings={headings}
          lines={[{ ...lines[0], to: '/products/a' }, lines[1]]}
          total={total}
        />,
      );
      const link = screen.getByRole('link', { name: 'Sticky rice' });
      expect(link.getAttribute('href')).toBe('/products/a');
      expect(screen.queryByRole('link', { name: LONG })).toBeNull();
      expect(screen.getByText(LONG)).toBeTruthy();
    },
  );
});

describe('RecordLines with picks', () => {
  const picked = [
    {
      ...lines[0],
      note: NOTE,
      picks: ['Black: M 10'],
      open: { words: 'Edit', label: 'Edit the sizes', onPress: () => {} },
    },
    lines[1],
  ];

  it('on a phone draws them under the name, and their press at the row’s end', () => {
    atWidth('phone');
    draw(<RecordLines headings={headings} lines={picked} total={total} />);
    const [first, second] = rowsShown();
    expect(within(first).getByText('Black: M 10')).toBeDefined();
    expect(within(first).getByRole('button', { name: 'Edit the sizes' })).toBeDefined();
    expect(within(second).queryByRole('button')).toBeNull();
  });

  it('from 768 draws them in the name’s cell, the press in the last, and a line’s note under the name where there is no price column', () => {
    atWidth('wide');
    const remove = { words: 'Remove', label: 'Remove it', onPress: () => {} };
    draw(
      <RecordLines
        headings={headings}
        lines={[{ ...picked[0], act: remove }, picked[1]]}
        total={total}
        prices={false}
      />,
    );
    const cells = within(screen.getAllByRole('row')[1]).getAllByRole('cell');
    expect(cells[0].textContent).toBe(`Sticky rice${NOTE}Black: M 10`);
    expect(within(cells[cells.length - 1]).getAllByRole('button')).toHaveLength(2);
  });
});

describe('RecordLines with a table of picks', () => {
  const table = {
    columns: ['M', 'L'],
    rows: [{ name: 'Black', figures: [10, 2], total: 12 }],
    totalled: true,
  };
  const picked = [{ ...lines[0], picks: table, after: 'Delivered 3/12' }, lines[1]];

  it('from 768 gives it a row of its own under the line’s, across every column, the line after it', () => {
    atWidth('wide');
    draw(<RecordLines headings={headings} lines={picked} total={total} />);
    const inner = screen.getAllByRole('table')[1];
    const cell = inner.closest('td')!;
    expect(cell.colSpan).toBe(5);
    expect(cell.parentElement!.previousElementSibling!.textContent).not.toContain('Delivered');
    expect(cell.textContent).toContain('Delivered 3/12');
  });

  it('on a phone draws it under the line’s name and figure, the line after it', () => {
    atWidth('phone');
    draw(<RecordLines headings={headings} lines={picked} total={total} />);
    const row = rowsShown()[0];
    expect(within(row).getByRole('table')).toBeDefined();
    expect(row.lastElementChild!.textContent).toContain('Delivered 3/12');
  });
});

describe('RecordLines with a press beside the picks', () => {
  const beside = (disabled: boolean) => [
    {
      ...lines[0],
      picks: ['Nothing picked'],
      open: {
        words: 'Pick',
        label: 'Pick the sizes',
        onPress: () => {},
        beside: true,
        disabled,
      },
    },
  ];

  it.each(['phone', 'wide'] as const)(
    'at %s: stands beside the last pick text, not at the row’s end, disabled where said',
    (width) => {
      atWidth(width);
      draw(<RecordLines headings={headings} lines={beside(true)} total={total} />);
      const press = screen.getByRole('button', { name: 'Pick the sizes' });
      expect(press.hasAttribute('disabled')).toBe(true);
      expect(press.parentElement!.textContent).toBe('Nothing pickedPick');
      // no act column for it
      if (width === 'wide') expect(screen.getAllByRole('columnheader')).toHaveLength(5);
    },
  );

  it('draws what brings the rest of the lines under them, on a phone and from 768', () => {
    const more = <button type="button">Show all</button>;
    atWidth('phone');
    const phone = draw(<RecordLines headings={headings} lines={lines} total={total} more={more} />);
    const rows = rowsShown();
    // after the lines and before the total
    expect(within(rows.at(-2)!).getByRole('button', { name: 'Show all' })).toBeDefined();
    phone.unmount();
    atWidth('wide');
    draw(<RecordLines headings={headings} lines={lines} total={total} more={more} />);
    const table = screen.getByRole('table');
    const press = screen.getByRole('button', { name: 'Show all' });
    expect(table.compareDocumentPosition(press) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
