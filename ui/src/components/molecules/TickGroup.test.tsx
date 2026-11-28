import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { TickGroup } from './TickGroup';

const items = (ticked: boolean[]) =>
  ['One', 'Two', 'Three'].slice(0, ticked.length).map((label, at) => ({
    key: label.toLowerCase(),
    label,
    line: at === 0 ? 'A line' : undefined,
    ticked: ticked[at],
  }));

const group = (ticked: boolean[], onChange = vi.fn()) =>
  draw(<TickGroup label="Personal" line="Pick each" items={items(ticked)} onChange={onChange} />);
const parent = () => screen.getByRole<HTMLInputElement>('checkbox', { name: 'Personal' });

describe('TickGroup', () => {
  it('draws the parent ticked when every item is, a dash when some are, and empty when none', () => {
    const { rerender } = group([true, true]);
    expect(parent().checked).toBe(true);
    expect(parent().indeterminate).toBe(false);

    rerender(<TickGroup label="Personal" items={items([true, false])} onChange={vi.fn()} />);
    expect(parent().checked).toBe(false);
    expect(parent().indeterminate).toBe(true);

    rerender(<TickGroup label="Personal" items={items([false, false])} onChange={vi.fn()} />);
    expect(parent().checked).toBe(false);
    expect(parent().indeterminate).toBe(false);
    expect(screen.queryByText('Pick each')).toBeNull();
  });

  it('draws each item with its line, and tells which one changed and to what', async () => {
    const onChange = vi.fn();
    group([false, true], onChange);
    expect(screen.getByText('A line')).toBeDefined();

    await userEvent.click(screen.getByRole('checkbox', { name: /^One/ }));
    expect(onChange).toHaveBeenCalledWith('one', true);
    await userEvent.click(screen.getByRole('checkbox', { name: 'Two' }));
    expect(onChange).toHaveBeenCalledWith('two', false);
  });

  it('ticks every item from the parent when not all are ticked, and clears every one when all are', async () => {
    const some = vi.fn();
    const { unmount } = group([true, false], some);
    await userEvent.click(parent());
    expect(some.mock.calls).toEqual([
      ['one', true],
      ['two', true],
    ]);
    unmount();

    const all = vi.fn();
    group([true, true], all);
    await userEvent.click(parent());
    expect(all.mock.calls).toEqual([
      ['one', false],
      ['two', false],
    ]);
  });

  it('draws a note under its items when it is given one, and none otherwise', () => {
    const { unmount } = draw(
      <TickGroup
        label="Personal"
        items={items([true])}
        note="Only some see these"
        onChange={vi.fn()}
      />,
    );
    expect(screen.getByText('Only some see these')).toBeDefined();
    unmount();
    group([true]);
    expect(screen.queryByText('Only some see these')).toBeNull();
  });
});
