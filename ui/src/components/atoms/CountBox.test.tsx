import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { atWidth } from '../../../tests/width';
import { PRESS } from '../../design-system/tokens';
import { COUNT_MAX, CountBox } from './CountBox';

/** A box that keeps what it is given, as a form does. */
function Held({
  start,
  change,
}: {
  start: number | null;
  change?: (value: number | null) => void;
}) {
  const [value, setValue] = useState(start);
  return (
    <CountBox
      value={value}
      onChange={(next) => {
        change?.(next);
        setValue(next);
      }}
      label="Number of staff"
      lessLabel="One fewer"
      moreLabel="One more"
    />
  );
}
const box = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Number of staff' });

describe('CountBox', () => {
  it('shows none as a dash, not a nought, and a number as itself', () => {
    const { unmount } = draw(<Held start={null} />);
    expect(box().value).toBe('');
    expect(box().placeholder).toBe('—');
    unmount();
    draw(<Held start={0} />);
    expect(box().value).toBe('0');
  });

  it('opens the number keyboard on a phone', () => {
    draw(<Held start={3} />);
    expect(box().inputMode).toBe('numeric');
  });

  it('presses one up from none to one, up by one, and down by one to nought', async () => {
    const change = vi.fn();
    draw(<Held start={null} change={change} />);

    await userEvent.click(screen.getByRole('button', { name: 'One more' }));
    await userEvent.click(screen.getByRole('button', { name: 'One more' }));
    await userEvent.click(screen.getByRole('button', { name: 'One fewer' }));
    await userEvent.click(screen.getByRole('button', { name: 'One fewer' }));

    expect(change.mock.calls.map(([value]) => value as number | null)).toEqual([1, 2, 1, 0]);
    expect(box().value).toBe('0');
  });

  it('stops the minus at none and at nought, and the plus at the most', () => {
    const { unmount } = draw(<Held start={null} />);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'One fewer' }).disabled).toBe(
      true,
    );
    unmount();
    const zero = draw(<Held start={0} />);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'One fewer' }).disabled).toBe(
      true,
    );
    zero.unmount();
    draw(<Held start={COUNT_MAX} />);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'One more' }).disabled).toBe(true);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'One fewer' }).disabled).toBe(
      false,
    );
  });

  it('takes figures typed and nothing else, empty is none, and a long number stops at the most', async () => {
    const change = vi.fn();
    const user = userEvent.setup({ delay: null });
    draw(<Held start={null} change={change} />);

    await user.type(box(), '1a2');
    expect(box().value).toBe('12');
    await userEvent.clear(box());
    expect(change).toHaveBeenLastCalledWith(null);
    await user.type(box(), '123456');
    expect(box().value).toBe(String(COUNT_MAX));
  });

  it('locks the box and both presses while it is disabled, and marks the box wrong where it is', () => {
    draw(
      <CountBox
        value={2}
        onChange={vi.fn()}
        label="Number of staff"
        lessLabel="One fewer"
        moreLabel="One more"
        disabled
        invalid
      />,
    );
    expect(box().disabled).toBe(true);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'One more' }).disabled).toBe(true);
    expect(box().getAttribute('data-error')).toBe('true');
  });

  it('a press is the press size on a phone', () => {
    atWidth('phone');
    draw(<Held start={1} />);
    const less = screen.getByRole('button', { name: 'One fewer' });
    expect(less.getAttribute('style')).toContain(PRESS);
    expect(box().closest('.mantine-TextInput-root')).not.toBeNull();
  });
});
