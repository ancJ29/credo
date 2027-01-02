import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import type { Grid } from '../pickGrid';
import { PickTable } from './PickTable';

/** The width the table's place is measured at, 0 being not yet measured, as jsdom leaves it. The part measures its
 * place and then the press, so every other measure is the press's: left unmeasured. */
const measured = vi.hoisted(() => ({ width: 0, calls: 0 }));
vi.mock('@mantine/hooks', async (original) => ({
  ...(await original<typeof import('@mantine/hooks')>()),
  useElementSize: () => ({
    ref: () => {},
    width: measured.calls++ % 2 === 0 ? measured.width : 0,
    height: 0,
  }),
}));

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });

const gridOf = (colours: string[], sizes: string[]): Grid => ({
  names: ['size', 'màu'],
  keys: ['size', 'colour'],
  blocks: colours.map((colour) => ({
    id: colour,
    name: colour,
    boxes: sizes.map((size) => ({ id: `${colour}-${size}`, name: size, of: { size, colour } })),
  })),
  fixed: {},
});

function Held({ grid }: { grid: Grid }) {
  const [texts, setTexts] = useState<Record<string, string>>({});
  return <PickTable grid={grid} texts={texts} onTexts={setTexts} picks={[10]} />;
}

const row = (name: string) => within(screen.getByRole('group', { name }));

afterEach(() => {
  measured.width = 0;
  measured.calls = 0;
});

describe('a line’s table', () => {
  it.each([
    ['holds a column a press wide as a row', 2000, 'SPAN'],
    ['draws blocks where one would be narrower', 200, 'LABEL'],
  ])('%s, by the measured place', (_name, width, tag) => {
    measured.width = width;
    draw(<Held grid={gridOf(['Đen'], ['S', 'M', 'L', 'XL', '2XL'])} />, 'vi');
    expect(screen.getByText('XL').tagName === 'LABEL').toBe(tag === 'LABEL');
  });

  it('draws a row a colour with its total, the presses and ready numbers under the row in hand alone', async () => {
    draw(<Held grid={gridOf(['Đen', 'Trắng'], ['M', 'L'])} />, 'vi');
    expect(screen.getByText(words.orders.pickTotal)).toBeTruthy();
    await user.type(screen.getByRole('textbox', { name: 'Đen, M' }), '20');
    await user.type(screen.getByRole('textbox', { name: 'Đen, L' }), '30');
    expect(row('Đen').getByText('50')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: '10' })).toHaveLength(1);
    await user.click(screen.getByRole('textbox', { name: 'Trắng, M' }));
    await user.click(row('Trắng').getByRole('button', { name: '10' }));
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Trắng, M' }).value).toBe('10');
  });

  it('has no total column with one row', () => {
    draw(<Held grid={gridOf(['Màu'], ['M', 'L'])} />, 'vi');
    expect(screen.queryByText(words.orders.pickTotal)).toBeNull();
  });

  it('keeps the ready numbers under a block the hand has left', async () => {
    measured.width = 200;
    draw(<Held grid={gridOf(['Đen', 'Trắng'], ['S', 'M', 'L', 'XL', '2XL'])} />, 'vi');
    await user.click(screen.getByRole('textbox', { name: 'Đen, M' }));
    // a page that cannot scroll by what the block's numbers held: they stay, so that nothing moves under the finger
    let top = 0;
    const place = vi.spyOn(Element.prototype, 'getBoundingClientRect');
    place.mockImplementation(() => ({ top: (top -= 100) }) as DOMRect);
    await user.click(screen.getByRole('textbox', { name: 'Trắng, M' }));
    place.mockRestore();
    expect(screen.getAllByRole('button', { name: '10' })).toHaveLength(2);
  });

  it('draws a block a colour, each box under its name, where the columns do not fit', async () => {
    draw(<Held grid={gridOf(['Đen'], ['S', 'M', 'L', 'XL', '2XL'])} />, 'vi');
    expect(screen.getByLabelText('Đen, XL')).toBeTruthy();
    expect(screen.getByText('XL').tagName).toBe('LABEL');
    await user.type(screen.getByRole('textbox', { name: 'Đen, XL' }), '5');
    expect(screen.getByText('Đen · 5')).toBeTruthy();
  });
});

describe('a count’s table', () => {
  const grid = gridOf(['Đen'], ['M', 'L']);
  const most = { 'Đen-M': 5, 'Đen-L': 5 };
  const table = (more: object) => (
    <PickTable grid={grid} texts={{ 'Đen-M': '6' }} onTexts={() => {}} most={most} {...more} />
  );

  it('draws as a give’s where neither setting is given, and marks and words a count’s', () => {
    draw(table({}), 'vi');
    expect(screen.getByText(words.orders.pickOnly.replace('{{n}}', '5'))).toBeTruthy();
    expect(document.querySelector('[data-marked]')).toBeNull();
    document.body.innerHTML = '';

    draw(table({ atMost: true, marked: ['Đen-L'] }), 'vi');
    expect(screen.getByText(words.orders.pickMost.replace('{{n}}', '5'))).toBeTruthy();
    expect(document.querySelector('[data-marked]')!.getAttribute('data-box')).toBe('Đen-L');
  });
});
