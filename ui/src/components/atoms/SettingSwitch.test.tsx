import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { SettingSwitch } from './SettingSwitch';

describe('SettingSwitch', () => {
  it('draws its word beside the switch, shows the state it is given, and a press says the new state without flipping by itself', async () => {
    const change = vi.fn();
    draw(<SettingSwitch label="Giá bán" checked={false} onChange={change} />);

    const box = screen.getByRole<HTMLInputElement>('switch', { name: 'Giá bán' });
    expect(box.checked).toBe(false);
    expect(screen.getByText('Giá bán')).toBeDefined();
    await userEvent.click(box);
    expect(change).toHaveBeenCalledWith(true);
    expect(box.checked).toBe(false);
  });

  it('given `start` the row holds the word at the start and the switch at the end, the whole width', () => {
    draw(<SettingSwitch start label="Giá bán" checked onChange={vi.fn()} />);

    const box = screen.getByRole<HTMLInputElement>('switch', { name: 'Giá bán' });
    expect(box.checked).toBe(true);
    expect(box.closest('[class*="row"]')).not.toBeNull();
  });

  it('draws as before without `start`: no row class, the word after the switch', () => {
    draw(<SettingSwitch label="Giá bán" checked onChange={vi.fn()} />);

    expect(screen.getByRole('switch').closest('[class*="row"]')).toBeNull();
  });

  it('given `named` it draws the switch alone, named for a reader of the screen', () => {
    draw(<SettingSwitch named label="Giá bán" checked onChange={vi.fn()} />);

    expect(screen.getByRole('switch', { name: 'Giá bán' })).toBeDefined();
    expect(screen.queryByText('Giá bán')).toBeNull();
  });
});
