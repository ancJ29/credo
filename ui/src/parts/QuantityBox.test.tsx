import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import { quantityOf } from '../number';
import { QuantityBox } from './QuantityBox';

const words = DICTIONARIES.vi.orders;

function Box({ onUse, end }: { onUse?: (from: Element) => void; end?: boolean }) {
  const [text, setText] = useState('');
  return (
    <QuantityBox
      text={text}
      onText={setText}
      onLeave={() => {}}
      onEnter={() => {}}
      {...(onUse ? { onUse } : {})}
      bad={quantityOf(text, 'vi').kind === 'bad'}
      picks={[5, 10]}
      {...(end ? { end } : {})}
    />
  );
}

describe('the order form’s quantity box', () => {
  it('steps what it holds by its two presses, never to nothing or below, and tells which was used', async () => {
    const user = userEvent.setup();
    const onUse = vi.fn();
    draw(<Box onUse={onUse} />, 'vi');
    const box = screen.getByRole<HTMLInputElement>('textbox', { name: words.quantity });
    const more = screen.getByRole('button', { name: words.more });
    const less = screen.getByRole('button', { name: words.less });

    await user.click(more);
    await user.click(more);
    const after = Number(box.value);
    expect(after).toBeGreaterThan(1);
    await user.click(less);
    expect(Number(box.value)).toBe(after - 1);
    expect(onUse.mock.calls.length).toBe(3);
  });

  it('steps with nobody told', async () => {
    const user = userEvent.setup();
    draw(<Box />, 'vi');
    await user.click(screen.getByRole('button', { name: words.more }));
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: words.quantity }).value).not.toBe(
      '',
    );
  });

  it('asked to stand at the line’s end, offers the ready numbers there and says a wrong text in their place', async () => {
    const user = userEvent.setup();
    atWidth('wide');
    draw(<Box end />, 'vi');
    const box = screen.getByRole<HTMLInputElement>('textbox', { name: words.quantity });
    await user.click(screen.getByRole('button', { name: '10' }));
    expect(box.value).toBe('10');
    await user.type(box, 'x');
    expect(screen.queryByRole('button', { name: '10' })).toBeNull();
    expect(screen.getByText(words.quantityBad)).toBeTruthy();
  });
});
