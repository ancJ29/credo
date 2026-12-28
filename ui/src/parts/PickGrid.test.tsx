import { screen } from '@testing-library/react';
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

function Held({ done, most }: { done: (sum: number) => void; most?: Record<string, number> }) {
  const [texts, setTexts] = useState<Record<string, string>>({});
  return (
    <PickGrid
      grid={grid}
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
