import { screen, waitFor } from '@testing-library/react';
import { PICK_CELLS_MAX, QUANTITY_MAX } from '@credo/shared';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import type { Grid } from '../pickGrid';
import { PickGrid } from './PickGrid';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });

const box = (id: string, name: string) => ({ id, name, of: { size: id } });
const grid: Grid = {
  names: ['size'],
  keys: ['size'],
  blocks: [{ id: '', name: 'Size', boxes: [box('M', 'M'), box('L', 'L')] }],
  fixed: {},
};

function Held({
  done,
  most,
  shape = grid,
  start = {},
}: {
  done: (sum: number) => void;
  most?: Record<string, number>;
  shape?: Grid;
  start?: Record<string, string>;
}) {
  const [texts, setTexts] = useState<Record<string, string>>(start);
  return (
    <PickGrid
      grid={shape}
      title="Áo"
      code="SP-1"
      unit="cái"
      adding
      texts={texts}
      onTexts={setTexts}
      picks={[5, 10]}
      most={most}
      onDone={(read) => done(read.sum)}
      onCancel={() => undefined}
    />
  );
}

const cell = (name: string) =>
  words.orders.pickBox.replace('{{row}}', 'Size').replace('{{box}}', name);
const input = (name: string) => screen.getByRole<HTMLInputElement>('textbox', { name: cell(name) });
const main = () =>
  screen.getByRole<HTMLButtonElement>('button', {
    name: new RegExp(`^${words.orders.pickAdd.split('{{')[0]}`),
  });

describe('the grid a line’s figures are typed in', () => {
  it('writes the box in hand by minus, plus and a ready number, goes on by Enter and takes the sum at the main press', async () => {
    const done = vi.fn();
    draw(<Held done={done} />, 'vi');
    expect(main().disabled).toBe(true);

    await user.click(input('M'));
    await user.click(screen.getByRole('button', { name: '10' }));
    expect(input('M').value).toBe('10');
    await user.click(
      screen.getByRole('button', { name: words.orders.pickMore.replace('{{cell}}', cell('M')) }),
    );
    await user.click(
      screen.getByRole('button', { name: words.orders.pickLess.replace('{{cell}}', cell('M')) }),
    );
    await user.click(
      screen.getByRole('button', { name: words.orders.pickLess.replace('{{cell}}', cell('M')) }),
    );
    expect(input('M').value).toBe('9');

    await user.type(input('M'), '{Enter}');
    expect(document.activeElement).toBe(input('L'));
    await user.type(input('L'), '2,5{Enter}');
    expect(document.activeElement).toBe(main());
    expect(main().textContent).toContain('11,5 cái');
    await user.click(main());
    expect(done).toHaveBeenCalledWith(11.5);
  });

  it('holds the main press over a figure that is no quantity, and over more than is left of a box', async () => {
    const done = vi.fn();
    draw(<Held done={done} most={{ M: 3 }} />, 'vi');
    await user.type(input('M'), 'abc');
    expect(screen.getByText(words.orders.quantityBad)).toBeTruthy();
    await user.clear(input('M'));
    await user.type(input('M'), '4');
    expect(screen.getByText(words.orders.pickOnly.replace('{{n}}', '3'))).toBeTruthy();
    expect(main().disabled).toBe(true);
    await user.clear(input('M'));
    // a ready number over what is left is not offered
    expect(screen.queryByRole('button', { name: '5' })).toBeNull();
    expect(done).not.toHaveBeenCalled();
  });
});

describe('the grid on a phone, with no ready numbers', () => {
  it('opens no keyboard by itself, empties a box stepped down to nothing, and holds the sum over more figures than a line takes', async () => {
    atWidth('phone');
    function Plain() {
      const [texts, setTexts] = useState<Record<string, string>>({});
      return (
        <PickGrid
          grid={grid}
          title="Áo"
          code="SP-1"
          unit="cái"
          adding
          picks={undefined}
          texts={texts}
          onTexts={setTexts}
          onDone={() => undefined}
          onCancel={() => undefined}
        />
      );
    }
    draw(<Plain />, 'vi');
    expect(document.activeElement?.tagName).not.toBe('INPUT');
    await user.type(input('M'), '1');
    await user.click(
      screen.getByRole('button', { name: words.orders.pickLess.replace('{{cell}}', cell('M')) }),
    );
    expect(input('M').value).toBe('');
    await user.type(input('M'), '9999999999');
    expect(screen.getByText(words.orders.quantityBad)).toBeTruthy();
    expect(main().disabled).toBe(true);
  });
});

describe('the grid’s limits', () => {
  it('holds the main press over a sum, and over more boxes, than a line takes', async () => {
    const whole = String(QUANTITY_MAX);
    const first = draw(<Held done={vi.fn()} start={{ M: whole, L: whole }} />, 'vi');
    expect(screen.getByText(words.orders.quantityBad)).toBeTruthy();
    expect(main().disabled).toBe(true);
    first.unmount();

    const names = Array.from({ length: PICK_CELLS_MAX + 1 }, (_, at) => `${at}`);
    const many: Grid = {
      ...grid,
      blocks: [{ id: '', name: 'Size', boxes: names.map((name) => box(name, name)) }],
    };
    const start = Object.fromEntries(names.map((name) => [name, '1']));
    draw(<Held done={vi.fn()} shape={many} start={start} />, 'vi');
    expect(screen.getByText(words.orders.pickTooMany)).toBeTruthy();
    expect(main().disabled).toBe(true);
  });

  it('offers no ready number for a box with nothing left, and says none is left of it', async () => {
    draw(<Held done={vi.fn()} most={{ M: 30 }} />, 'vi');
    // the window takes its first box by itself, once it is open
    await waitFor(() => expect(document.activeElement).toBe(input('M')));
    await user.click(input('L'));
    expect(screen.queryByRole('button', { name: '5' })).toBeNull();
    await user.type(input('L'), '1');
    expect(screen.getByText(words.orders.pickOnly.replace('{{n}}', '0'))).toBeTruthy();
  });

  it('keeps the place of a left block’s ready numbers where the window cannot scroll to make up for them', async () => {
    const two: Grid = {
      ...grid,
      blocks: [
        { id: 'a', name: 'Áo', boxes: [box('M', 'M')] },
        { id: 'b', name: 'Quần', boxes: [box('L', 'L')] },
      ],
    };
    draw(<Held done={vi.fn()} shape={two} />, 'vi');
    const of = (row: string, name: string) =>
      screen.getByRole<HTMLInputElement>('textbox', {
        name: words.orders.pickBox.replace('{{row}}', row).replace('{{box}}', name),
      });
    await user.click(of('Áo', 'M'));
    expect(screen.getAllByRole('button', { name: '5' })).toHaveLength(1);
    // the box pressed would move up by the numbers taken away, and nothing above it can give
    let top = 100;
    of('Quần', 'L').getBoundingClientRect = () => ({ top: (top -= 40) }) as DOMRect;
    await user.click(of('Quần', 'L'));
    expect(screen.getAllByRole('button', { name: '5' })).toHaveLength(2);
  });
});
