import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { RemovableChips } from './RemovableChips';

const CHIPS = [
  { key: 'a', text: 'Kitchen', removeLabel: 'Remove Kitchen' },
  { key: 'b', text: 'Driver', removeLabel: 'Remove Driver' },
];

describe('RemovableChips', () => {
  it('draws each chip with its text and a remove button named by the words it is given', () => {
    draw(<RemovableChips chips={CHIPS} onRemove={vi.fn()} />);

    expect(screen.getByText('Kitchen')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Remove Kitchen' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Remove Driver' })).toBeDefined();
  });

  it('a press on a chip’s remove asks the screen with that chip’s key, and nothing is removed here', async () => {
    const remove = vi.fn();
    draw(<RemovableChips chips={CHIPS} onRemove={remove} />);

    await userEvent.click(screen.getByRole('button', { name: 'Remove Driver' }));

    expect(remove).toHaveBeenCalledWith('b');
    expect(screen.getByText('Driver')).toBeDefined();
  });

  it('the remove is reached by the keyboard', async () => {
    const remove = vi.fn();
    draw(<RemovableChips chips={CHIPS} onRemove={remove} />);

    await userEvent.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Remove Kitchen' }));
    await userEvent.keyboard('{Enter}');

    expect(remove).toHaveBeenCalledWith('a');
  });
});
