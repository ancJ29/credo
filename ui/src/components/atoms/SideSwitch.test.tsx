import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { SideSwitch } from './SideSwitch';

const sides = [
  { value: 'to', label: 'Done to' },
  { value: 'by', label: 'Done by' },
];

describe('SideSwitch', () => {
  it('draws each side by its words under the name it is given, the chosen one marked', () => {
    draw(<SideSwitch label="History" value="by" sides={sides} onChange={vi.fn()} />);

    expect(screen.getByRole('radiogroup', { name: 'History' })).toBeDefined();
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Done by' }).checked).toBe(true);
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Done to' }).checked).toBe(false);
  });

  it('tells which side was pressed, and nothing for the side already chosen', async () => {
    const onChange = vi.fn();
    draw(<SideSwitch label="History" value="to" sides={sides} onChange={onChange} />);

    await userEvent.click(screen.getByText('Done to'));
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.click(screen.getByText('Done by'));
    expect(onChange).toHaveBeenCalledExactlyOnceWith('by');
  });
});
